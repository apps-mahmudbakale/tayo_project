-- 006: RLS Helper Functions, Comprehensive Row-Level Security Policies & Transactional RPCs

-- Helper Functions
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT role_id FROM public.profiles WHERE id = auth.uid() AND active = true;
$$;

CREATE OR REPLACE FUNCTION public.current_org_id()
RETURNS UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT organisation_id FROM public.profiles WHERE id = auth.uid() AND active = true;
$$;

CREATE OR REPLACE FUNCTION public.has_building_access(target_building_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.active = true
      AND (
        p.role_id IN ('hr', 'deputy_hr', 'head_of_operations', 'ceo', 'admin')
        OR EXISTS (
          SELECT 1 FROM public.user_buildings ub
          WHERE ub.user_id = p.id AND ub.building_id = target_building_id
        )
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.has_permission(perm_id TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    JOIN public.role_permissions rp ON rp.role_id = p.role_id
    WHERE p.id = auth.uid() AND p.active = true AND rp.permission_id = perm_id
  );
$$;

-- Central Audit RPC
CREATE OR REPLACE FUNCTION public.rpc_write_audit(
  p_action TEXT,
  p_record_type TEXT,
  p_record_id TEXT,
  p_building_id UUID DEFAULT NULL,
  p_previous_state JSONB DEFAULT NULL,
  p_new_state JSONB DEFAULT NULL,
  p_reason TEXT DEFAULT NULL
) RETURNS BIGINT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_org_id UUID;
  v_audit_id BIGINT;
BEGIN
  SELECT organisation_id INTO v_org_id FROM public.profiles WHERE id = auth.uid();
  INSERT INTO public.audit_logs (
    organisation_id, building_id, actor_id, action, record_type, record_id,
    previous_state, new_state, reason
  ) VALUES (
    v_org_id, p_building_id, auth.uid(), p_action, p_record_type, p_record_id,
    p_previous_state, p_new_state, p_reason
  ) RETURNING id INTO v_audit_id;
  RETURN v_audit_id;
END;
$$;

-- Add Daily Note Entry RPC (auto-creates daily_notes, blocks Medication, flags >2h late entry)
CREATE OR REPLACE FUNCTION public.rpc_add_daily_note_entry(
  p_building_id UUID,
  p_service_user_id UUID,
  p_note_date DATE,
  p_shift_id UUID,
  p_activity_type_id UUID,
  p_appointment_id UUID,
  p_start_time TIME,
  p_end_time TIME,
  p_activity_text TEXT,
  p_outcome_text TEXT,
  p_concerns TEXT,
  p_incident_form_completed TEXT,
  p_follow_up TEXT,
  p_manager_notified TEXT,
  p_action_notes TEXT DEFAULT NULL,
  p_overlap_reason TEXT DEFAULT NULL
) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_org_id UUID;
  v_act_name TEXT;
  v_note_id UUID;
  v_entry_id UUID;
  v_hours NUMERIC(6,2);
  v_end_ts TIMESTAMPTZ;
  v_is_late BOOLEAN;
BEGIN
  IF NOT public.has_building_access(p_building_id) THEN
    RAISE EXCEPTION 'FORBIDDEN_BUILDING';
  END IF;

  SELECT organisation_id INTO v_org_id FROM public.buildings WHERE id = p_building_id;
  SELECT name INTO v_act_name FROM public.activity_types WHERE id = p_activity_type_id;
  IF v_act_name IS NULL OR lower(trim(v_act_name)) = 'medication' THEN
    RAISE EXCEPTION 'MEDICATION_NOT_ALLOWED_IN_NOTES';
  END IF;

  v_hours := round((EXTRACT(EPOCH FROM (p_end_time - p_start_time)) / 3600.0)::numeric, 2);
  IF v_hours <= 0 THEN
    RAISE EXCEPTION 'INVALID_TIME_RANGE';
  END IF;

  INSERT INTO public.daily_notes (organisation_id, building_id, service_user_id, note_date)
  VALUES (v_org_id, p_building_id, p_service_user_id, p_note_date)
  ON CONFLICT (service_user_id, note_date) DO UPDATE SET updated_at = now()
  RETURNING id INTO v_note_id;

  v_end_ts := ((p_note_date::text || ' ' || p_end_time::text)::timestamp AT TIME ZONE 'Europe/London');
  v_is_late := (now() - v_end_ts) > interval '2 hours';

  INSERT INTO public.daily_note_entries (
    day_note_id, organisation_id, building_id, shift_id, recorded_by,
    activity_type_id, appointment_id, start_time, end_time, hours,
    activity_text, outcome_text, concerns, incident_form_completed,
    follow_up, manager_notified, action_notes, overlap_reason, is_late_entry
  ) VALUES (
    v_note_id, v_org_id, p_building_id, p_shift_id, auth.uid(),
    p_activity_type_id, p_appointment_id, p_start_time, p_end_time, v_hours,
    p_activity_text, p_outcome_text, p_concerns, p_incident_form_completed,
    p_follow_up, p_manager_notified, p_action_notes, p_overlap_reason, v_is_late
  ) RETURNING id INTO v_entry_id;

  PERFORM public.rpc_write_audit('daily_note_entry.create', 'daily_note_entry', v_entry_id::text, p_building_id, NULL, jsonb_build_object('hours', v_hours, 'late', v_is_late), NULL);
  RETURN v_entry_id;
END;
$$;

-- Financial Approval RPC (prevents self-approval, supports dual approval, posts account balance atomically)
CREATE OR REPLACE FUNCTION public.rpc_post_financial_approval(
  p_transaction_id UUID,
  p_decision TEXT,
  p_reason TEXT DEFAULT NULL
) RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_tx public.financial_transactions%ROWTYPE;
  v_role TEXT;
  v_step INTEGER;
  v_prev_approvals INTEGER;
BEGIN
  v_role := public.current_user_role();
  IF v_role NOT IN ('manager', 'hr', 'deputy_hr', 'head_of_operations', 'ceo', 'admin') THEN
    RAISE EXCEPTION 'FORBIDDEN_ROLE';
  END IF;

  SELECT * INTO v_tx FROM public.financial_transactions WHERE id = p_transaction_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  IF NOT public.has_building_access(v_tx.building_id) THEN RAISE EXCEPTION 'FORBIDDEN_BUILDING'; END IF;
  IF v_tx.recorded_by = auth.uid() THEN RAISE EXCEPTION 'SELF_APPROVAL_FORBIDDEN'; END IF;
  IF v_tx.approval_status <> 'pending' THEN RAISE EXCEPTION 'ALREADY_DECIDED'; END IF;
  IF p_decision = 'rejected' AND coalesce(trim(p_reason), '') = '' THEN
    RAISE EXCEPTION 'REJECTION_REASON_REQUIRED';
  END IF;

  SELECT count(*) INTO v_prev_approvals FROM public.financial_approvals WHERE transaction_id = p_transaction_id;
  IF EXISTS (SELECT 1 FROM public.financial_approvals WHERE transaction_id = p_transaction_id AND approver_id = auth.uid()) THEN
    RAISE EXCEPTION 'DUPLICATE_APPROVER';
  END IF;

  v_step := v_prev_approvals + 1;
  INSERT INTO public.financial_approvals (transaction_id, approver_id, approval_step, decision, reason)
  VALUES (p_transaction_id, auth.uid(), v_step, p_decision, p_reason);

  IF p_decision = 'rejected' THEN
    UPDATE public.financial_transactions SET approval_status = 'rejected' WHERE id = p_transaction_id;
  ELSIF NOT v_tx.requires_dual_approval OR v_step >= 2 THEN
    UPDATE public.financial_transactions SET approval_status = 'approved', posted_at = now() WHERE id = p_transaction_id;
    IF v_tx.account_id IS NOT NULL THEN
      IF v_tx.tx_type IN ('deposit', 'cash_received') THEN
        UPDATE public.financial_accounts SET current_balance = current_balance + v_tx.amount WHERE id = v_tx.account_id;
      ELSIF v_tx.tx_type IN ('withdrawal', 'cash_issued', 'purchase') THEN
        UPDATE public.financial_accounts SET current_balance = current_balance - v_tx.amount WHERE id = v_tx.account_id;
      END IF;
    END IF;
  END IF;

  PERFORM public.rpc_write_audit('finance.' || p_decision, 'financial_transaction', p_transaction_id::text, v_tx.building_id, NULL, jsonb_build_object('step', v_step), p_reason);
END;
$$;

-- Enable RLS across all tables
ALTER TABLE public.organisations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buildings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_buildings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fallback_authorisations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.form_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_user_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.care_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_note_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_user_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rota_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.check_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shift_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.handovers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.handover_acknowledgements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.timesheets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.timesheet_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medication_protocols ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medication_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medication_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medication_administrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medication_witnesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medication_stock ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medication_stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_reconciliations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incident_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.temperature_units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.temperature_readings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.management_summaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offline_sync_records ENABLE ROW LEVEL SECURITY;

-- Reference tables readable by authenticated users
CREATE POLICY "roles_select" ON public.roles FOR SELECT TO authenticated USING (true);
CREATE POLICY "permissions_select" ON public.permissions FOR SELECT TO authenticated USING (true);
CREATE POLICY "role_permissions_select" ON public.role_permissions FOR SELECT TO authenticated USING (true);

-- Org-scoped read policies
CREATE POLICY "org_select" ON public.organisations FOR SELECT TO authenticated USING (id = public.current_org_id());
CREATE POLICY "buildings_select" ON public.buildings FOR SELECT TO authenticated USING (organisation_id = public.current_org_id() AND public.has_building_access(id));
CREATE POLICY "buildings_admin" ON public.buildings FOR ALL TO authenticated USING (organisation_id = public.current_org_id() AND public.current_user_role() = 'admin');
CREATE POLICY "devices_select" ON public.devices FOR SELECT TO authenticated USING (organisation_id = public.current_org_id() AND public.has_building_access(building_id));
CREATE POLICY "devices_admin" ON public.devices FOR ALL TO authenticated USING (organisation_id = public.current_org_id() AND public.current_user_role() IN ('admin', 'manager', 'head_of_operations'));

CREATE POLICY "profiles_select" ON public.profiles FOR SELECT TO authenticated USING (organisation_id = public.current_org_id());
CREATE POLICY "profiles_self_update" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());
CREATE POLICY "user_buildings_select" ON public.user_buildings FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.current_user_role() IN ('manager', 'hr', 'deputy_hr', 'head_of_operations', 'ceo', 'admin'));
CREATE POLICY "drafts_own" ON public.form_drafts FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "sessions_own" ON public.user_sessions FOR ALL TO authenticated USING (user_id = auth.uid() OR public.current_user_role() IN ('manager', 'head_of_operations', 'admin'));
CREATE POLICY "fallback_select" ON public.fallback_authorisations FOR SELECT TO authenticated USING (organisation_id = public.current_org_id() AND public.has_building_access(building_id));
CREATE POLICY "fallback_manage" ON public.fallback_authorisations FOR INSERT TO authenticated WITH CHECK (organisation_id = public.current_org_id() AND public.current_user_role() IN ('manager', 'head_of_operations', 'admin'));

-- Care records (HR/Deputy HR excluded from clinical notes & medication per data minimisation)
CREATE POLICY "su_select" ON public.service_users FOR SELECT TO authenticated USING (organisation_id = public.current_org_id() AND public.has_building_access(building_id));
CREATE POLICY "su_manage" ON public.service_users FOR ALL TO authenticated USING (organisation_id = public.current_org_id() AND public.has_building_access(building_id) AND public.current_user_role() IN ('manager', 'head_of_operations', 'admin'));
CREATE POLICY "su_contacts_select" ON public.service_user_contacts FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.service_users su WHERE su.id = service_user_id AND su.organisation_id = public.current_org_id() AND public.has_building_access(su.building_id)));
CREATE POLICY "care_profiles_select" ON public.care_profiles FOR SELECT TO authenticated USING (public.current_user_role() NOT IN ('hr', 'deputy_hr') AND EXISTS (SELECT 1 FROM public.service_users su WHERE su.id = service_user_id AND su.organisation_id = public.current_org_id() AND public.has_building_access(su.building_id)));
CREATE POLICY "activity_types_select" ON public.activity_types FOR SELECT TO authenticated USING (organisation_id = public.current_org_id());
CREATE POLICY "activity_templates_select" ON public.activity_templates FOR SELECT TO authenticated USING (organisation_id = public.current_org_id());

CREATE POLICY "daily_notes_care_select" ON public.daily_notes FOR SELECT TO authenticated USING (organisation_id = public.current_org_id() AND public.has_building_access(building_id) AND public.current_user_role() NOT IN ('hr', 'deputy_hr'));
CREATE POLICY "daily_notes_care_update" ON public.daily_notes FOR UPDATE TO authenticated USING (organisation_id = public.current_org_id() AND public.has_building_access(building_id) AND public.current_user_role() IN ('team_lead', 'manager', 'head_of_operations'));
CREATE POLICY "daily_entries_care_select" ON public.daily_note_entries FOR SELECT TO authenticated USING (organisation_id = public.current_org_id() AND public.has_building_access(building_id) AND public.current_user_role() NOT IN ('hr', 'deputy_hr'));
CREATE POLICY "daily_entries_care_update" ON public.daily_note_entries FOR UPDATE TO authenticated USING (organisation_id = public.current_org_id() AND public.has_building_access(building_id) AND (recorded_by = auth.uid() OR public.current_user_role() IN ('manager', 'head_of_operations')));

CREATE POLICY "su_events_select" ON public.service_user_events FOR SELECT TO authenticated USING (organisation_id = public.current_org_id() AND public.has_building_access(building_id) AND public.current_user_role() NOT IN ('hr', 'deputy_hr'));
CREATE POLICY "su_events_insert" ON public.service_user_events FOR INSERT TO authenticated WITH CHECK (organisation_id = public.current_org_id() AND public.has_building_access(building_id) AND public.current_user_role() IN ('support_worker', 'team_lead', 'manager', 'head_of_operations'));
CREATE POLICY "appointments_all" ON public.appointments FOR ALL TO authenticated USING (organisation_id = public.current_org_id() AND public.has_building_access(building_id) AND public.current_user_role() NOT IN ('hr', 'deputy_hr'));
CREATE POLICY "documents_all" ON public.documents FOR ALL TO authenticated USING (organisation_id = public.current_org_id() AND public.has_building_access(building_id));

-- Workforce & Shifts
CREATE POLICY "rota_select" ON public.rota_assignments FOR SELECT TO authenticated USING (organisation_id = public.current_org_id() AND (user_id = auth.uid() OR (public.has_building_access(building_id) AND public.current_user_role() <> 'support_worker')));
CREATE POLICY "rota_manage" ON public.rota_assignments FOR ALL TO authenticated USING (organisation_id = public.current_org_id() AND public.has_building_access(building_id) AND public.current_user_role() IN ('team_lead', 'manager', 'hr', 'deputy_hr', 'head_of_operations', 'admin'));
CREATE POLICY "shifts_select" ON public.shifts FOR SELECT TO authenticated USING (organisation_id = public.current_org_id() AND (user_id = auth.uid() OR (public.has_building_access(building_id) AND public.current_user_role() <> 'support_worker')));
CREATE POLICY "check_templates_select" ON public.check_templates FOR SELECT TO authenticated USING (organisation_id = public.current_org_id() AND public.has_building_access(building_id));
CREATE POLICY "shift_checks_all" ON public.shift_checks FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.shifts s WHERE s.id = shift_id AND s.organisation_id = public.current_org_id() AND public.has_building_access(s.building_id)));
CREATE POLICY "overrides_select" ON public.overrides FOR SELECT TO authenticated USING (organisation_id = public.current_org_id() AND public.has_building_access(building_id));
CREATE POLICY "handovers_all" ON public.handovers FOR ALL TO authenticated USING (organisation_id = public.current_org_id() AND public.has_building_access(building_id));
CREATE POLICY "handover_acks_all" ON public.handover_acknowledgements FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.handovers h WHERE h.id = handover_id AND h.organisation_id = public.current_org_id() AND public.has_building_access(h.building_id)));
CREATE POLICY "timesheets_select" ON public.timesheets FOR SELECT TO authenticated USING (organisation_id = public.current_org_id() AND (user_id = auth.uid() OR (public.has_building_access(building_id) AND public.current_user_role() IN ('manager', 'hr', 'deputy_hr', 'head_of_operations', 'ceo', 'admin'))));
CREATE POLICY "timesheets_approve" ON public.timesheets FOR UPDATE TO authenticated USING (organisation_id = public.current_org_id() AND public.current_user_role() IN ('manager', 'hr', 'deputy_hr', 'head_of_operations'));
CREATE POLICY "timesheet_adj_select" ON public.timesheet_adjustments FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.timesheets t WHERE t.id = timesheet_id AND t.organisation_id = public.current_org_id()));
CREATE POLICY "staff_events_select" ON public.staff_events FOR SELECT TO authenticated USING (organisation_id = public.current_org_id() AND (user_id = auth.uid() OR (public.has_building_access(building_id) AND public.current_user_role() IN ('team_lead', 'manager', 'hr', 'deputy_hr', 'head_of_operations', 'ceo', 'admin'))));
CREATE POLICY "staff_events_insert" ON public.staff_events FOR INSERT TO authenticated WITH CHECK (organisation_id = public.current_org_id() AND public.current_user_role() IN ('team_lead', 'manager', 'hr', 'deputy_hr', 'head_of_operations', 'admin'));
CREATE POLICY "leave_all" ON public.leave_requests FOR ALL TO authenticated USING (organisation_id = public.current_org_id() AND (user_id = auth.uid() OR (public.has_building_access(building_id) AND public.current_user_role() IN ('manager', 'hr', 'deputy_hr', 'head_of_operations', 'ceo'))));
CREATE POLICY "cash_req_all" ON public.cash_requests FOR ALL TO authenticated USING (organisation_id = public.current_org_id() AND (user_id = auth.uid() OR (public.has_building_access(building_id) AND public.current_user_role() IN ('team_lead', 'manager', 'hr', 'deputy_hr', 'head_of_operations', 'ceo'))));

-- Medication (HR excluded)
CREATE POLICY "medications_select" ON public.medications FOR SELECT TO authenticated USING (organisation_id = public.current_org_id() AND public.current_user_role() NOT IN ('hr', 'deputy_hr'));
CREATE POLICY "med_protocols_select" ON public.medication_protocols FOR SELECT TO authenticated USING (organisation_id = public.current_org_id() AND public.has_building_access(building_id) AND public.current_user_role() NOT IN ('hr', 'deputy_hr'));
CREATE POLICY "med_schedules_select" ON public.medication_schedules FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.medication_protocols mp WHERE mp.id = protocol_id AND mp.organisation_id = public.current_org_id() AND public.has_building_access(mp.building_id)));
CREATE POLICY "med_tasks_select" ON public.medication_tasks FOR SELECT TO authenticated USING (organisation_id = public.current_org_id() AND public.has_building_access(building_id) AND public.current_user_role() NOT IN ('hr', 'deputy_hr'));
CREATE POLICY "med_admin_select" ON public.medication_administrations FOR SELECT TO authenticated USING (organisation_id = public.current_org_id() AND public.has_building_access(building_id) AND public.current_user_role() NOT IN ('hr', 'deputy_hr'));
CREATE POLICY "med_witness_select" ON public.medication_witnesses FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.medication_administrations ma WHERE ma.id = administration_id AND ma.organisation_id = public.current_org_id() AND public.has_building_access(ma.building_id)));
CREATE POLICY "med_stock_all" ON public.medication_stock FOR ALL TO authenticated USING (organisation_id = public.current_org_id() AND public.has_building_access(building_id) AND public.current_user_role() IN ('team_lead', 'manager', 'head_of_operations', 'ceo'));
CREATE POLICY "med_stock_mov_all" ON public.medication_stock_movements FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.medication_stock ms WHERE ms.id = stock_id AND ms.organisation_id = public.current_org_id() AND public.has_building_access(ms.building_id)));

-- Finance
CREATE POLICY "fin_acc_select" ON public.financial_accounts FOR SELECT TO authenticated USING (organisation_id = public.current_org_id() AND public.has_building_access(building_id) AND public.current_user_role() IN ('manager', 'hr', 'deputy_hr', 'head_of_operations', 'ceo'));
CREATE POLICY "fin_tx_select" ON public.financial_transactions FOR SELECT TO authenticated USING (organisation_id = public.current_org_id() AND public.has_building_access(building_id) AND (source = 'app' OR public.current_user_role() IN ('manager', 'hr', 'deputy_hr', 'head_of_operations', 'ceo')));
CREATE POLICY "fin_tx_insert" ON public.financial_transactions FOR INSERT TO authenticated WITH CHECK (organisation_id = public.current_org_id() AND public.has_building_access(building_id) AND recorded_by = auth.uid());
CREATE POLICY "fin_approvals_select" ON public.financial_approvals FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.financial_transactions ft WHERE ft.id = transaction_id AND ft.organisation_id = public.current_org_id()));
CREATE POLICY "fin_recon_all" ON public.financial_reconciliations FOR ALL TO authenticated USING (organisation_id = public.current_org_id() AND public.has_building_access(building_id) AND public.current_user_role() IN ('manager', 'hr', 'deputy_hr', 'head_of_operations', 'ceo'));
CREATE POLICY "fin_receipts_all" ON public.financial_receipts FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.financial_transactions ft WHERE ft.id = transaction_id AND ft.organisation_id = public.current_org_id()));

-- Governance & System
CREATE POLICY "incidents_all" ON public.incidents FOR ALL TO authenticated USING (organisation_id = public.current_org_id() AND public.has_building_access(building_id));
CREATE POLICY "incident_actions_all" ON public.incident_actions FOR ALL TO authenticated USING (organisation_id = public.current_org_id() AND public.has_building_access(building_id));
CREATE POLICY "complaints_select" ON public.complaints FOR SELECT TO authenticated USING (organisation_id = public.current_org_id() AND public.has_building_access(building_id));
CREATE POLICY "complaints_insert" ON public.complaints FOR INSERT TO authenticated WITH CHECK (organisation_id = public.current_org_id() AND public.has_building_access(building_id));
CREATE POLICY "complaints_update" ON public.complaints FOR UPDATE TO authenticated USING (organisation_id = public.current_org_id() AND public.has_building_access(building_id) AND public.current_user_role() IN ('team_lead', 'manager', 'hr', 'deputy_hr', 'head_of_operations'));
CREATE POLICY "complaint_updates_all" ON public.complaint_updates FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.complaints c WHERE c.id = complaint_id AND c.organisation_id = public.current_org_id() AND public.has_building_access(c.building_id)));
CREATE POLICY "temp_units_all" ON public.temperature_units FOR ALL TO authenticated USING (organisation_id = public.current_org_id() AND public.has_building_access(building_id));
CREATE POLICY "temp_readings_all" ON public.temperature_readings FOR ALL TO authenticated USING (organisation_id = public.current_org_id() AND public.has_building_access(building_id));
CREATE POLICY "audit_logs_select" ON public.audit_logs FOR SELECT TO authenticated USING (organisation_id = public.current_org_id() AND public.current_user_role() IN ('manager', 'hr', 'deputy_hr', 'head_of_operations', 'ceo', 'admin'));
CREATE POLICY "notifications_own" ON public.notifications FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "messages_select" ON public.messages FOR SELECT TO authenticated USING (organisation_id = public.current_org_id() AND (sender_id = auth.uid() OR EXISTS (SELECT 1 FROM public.message_recipients mr WHERE mr.message_id = id AND mr.recipient_id = auth.uid())));
CREATE POLICY "messages_insert" ON public.messages FOR INSERT TO authenticated WITH CHECK (organisation_id = public.current_org_id() AND sender_id = auth.uid());
CREATE POLICY "msg_recipients_all" ON public.message_recipients FOR ALL TO authenticated USING (recipient_id = auth.uid() OR EXISTS (SELECT 1 FROM public.messages m WHERE m.id = message_id AND m.sender_id = auth.uid()));
CREATE POLICY "mgmt_summaries_select" ON public.management_summaries FOR SELECT TO authenticated USING (organisation_id = public.current_org_id() AND public.current_user_role() IN ('team_lead', 'manager', 'hr', 'deputy_hr', 'head_of_operations', 'ceo', 'admin'));
CREATE POLICY "report_jobs_own" ON public.report_jobs FOR ALL TO authenticated USING (requested_by = auth.uid() OR public.current_user_role() IN ('head_of_operations', 'ceo', 'admin'));
CREATE POLICY "settings_select" ON public.system_settings FOR SELECT TO authenticated USING (organisation_id = public.current_org_id());
CREATE POLICY "settings_admin" ON public.system_settings FOR ALL TO authenticated USING (organisation_id = public.current_org_id() AND public.current_user_role() IN ('admin', 'head_of_operations'));
CREATE POLICY "offline_sync_own" ON public.offline_sync_records FOR ALL TO authenticated USING (user_id = auth.uid() OR public.current_user_role() IN ('manager', 'head_of_operations', 'admin'));
