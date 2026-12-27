-- 005: Finance, Governance, Audit Trail & System Tables

-- FINANCE
CREATE TABLE public.financial_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  building_id UUID NOT NULL REFERENCES public.buildings(id) ON DELETE RESTRICT,
  service_user_id UUID NOT NULL UNIQUE REFERENCES public.service_users(id) ON DELETE RESTRICT,
  opening_balance NUMERIC(12,2) NOT NULL DEFAULT 0,
  current_balance NUMERIC(12,2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'GBP',
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.financial_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  building_id UUID NOT NULL REFERENCES public.buildings(id) ON DELETE RESTRICT,
  account_id UUID REFERENCES public.financial_accounts(id) ON DELETE RESTRICT,
  source TEXT NOT NULL CHECK (source IN ('app', 'account')),
  tx_type TEXT NOT NULL CHECK (tx_type IN ('cash_issued', 'cash_received', 'purchase', 'deposit', 'withdrawal')),
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  service_user_id UUID REFERENCES public.service_users(id) ON DELETE RESTRICT,
  sender_name TEXT,
  receiver_name TEXT,
  description TEXT,
  shift_id UUID REFERENCES public.shifts(id) ON DELETE RESTRICT,
  recorded_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  witness_id UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
  approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  requires_dual_approval BOOLEAN NOT NULL DEFAULT false,
  posted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.financial_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES public.financial_transactions(id) ON DELETE RESTRICT,
  approver_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  approval_step INTEGER NOT NULL DEFAULT 1 CHECK (approval_step IN (1, 2)),
  decision TEXT NOT NULL CHECK (decision IN ('approved', 'rejected')),
  reason TEXT,
  decided_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (transaction_id, approval_step)
);

CREATE TABLE public.financial_reconciliations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  building_id UUID NOT NULL REFERENCES public.buildings(id) ON DELETE RESTRICT,
  account_id UUID REFERENCES public.financial_accounts(id) ON DELETE RESTRICT,
  period_month TEXT NOT NULL,
  expected_balance NUMERIC(12,2) NOT NULL,
  counted_balance NUMERIC(12,2) NOT NULL,
  discrepancy NUMERIC(12,2) GENERATED ALWAYS AS (counted_balance - expected_balance) STORED,
  notes TEXT,
  reconciled_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  reconciled_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.financial_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES public.financial_transactions(id) ON DELETE RESTRICT,
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE RESTRICT,
  uploaded_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- GOVERNANCE
CREATE TABLE public.incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  building_id UUID NOT NULL REFERENCES public.buildings(id) ON DELETE RESTRICT,
  service_user_id UUID REFERENCES public.service_users(id) ON DELETE RESTRICT,
  shift_id UUID REFERENCES public.shifts(id) ON DELETE RESTRICT,
  incident_type TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  location_in_building TEXT NOT NULL,
  description TEXT NOT NULL,
  is_safeguarding BOOLEAN NOT NULL DEFAULT false,
  safeguarding_ref TEXT,
  investigation_notes TEXT,
  resolution_notes TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved', 'escalated')),
  reported_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.incident_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES public.incidents(id) ON DELETE RESTRICT,
  organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  building_id UUID NOT NULL REFERENCES public.buildings(id) ON DELETE RESTRICT,
  action_title TEXT NOT NULL,
  assigned_to UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  due_date DATE,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'completed')),
  completed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  completed_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.complaints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  building_id UUID NOT NULL REFERENCES public.buildings(id) ON DELETE RESTRICT,
  service_user_id UUID REFERENCES public.service_users(id) ON DELETE RESTRICT,
  complainant_type TEXT NOT NULL CHECK (complainant_type IN ('service_user', 'relative', 'staff', 'visitor', 'other')),
  complainant_details TEXT,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved', 'escalated')),
  owner_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  received_on DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date DATE,
  received_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.complaint_updates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id UUID NOT NULL REFERENCES public.complaints(id) ON DELETE RESTRICT,
  update_text TEXT NOT NULL CHECK (length(trim(update_text)) > 0),
  new_status TEXT,
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.temperature_units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  building_id UUID NOT NULL REFERENCES public.buildings(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  unit_type TEXT NOT NULL CHECK (unit_type IN ('fridge', 'freezer')),
  min_temp_c NUMERIC(5,2) NOT NULL,
  max_temp_c NUMERIC(5,2) NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true,
  CHECK (max_temp_c > min_temp_c)
);

CREATE TABLE public.temperature_readings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id UUID NOT NULL REFERENCES public.temperature_units(id) ON DELETE RESTRICT,
  organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  building_id UUID NOT NULL REFERENCES public.buildings(id) ON DELETE RESTRICT,
  reading_c NUMERIC(5,2) NOT NULL,
  out_of_range BOOLEAN NOT NULL DEFAULT false,
  action_taken TEXT,
  recorded_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- IMMUTABLE AUDIT LOG
CREATE TABLE public.audit_logs (
  id BIGSERIAL PRIMARY KEY,
  organisation_id UUID REFERENCES public.organisations(id) ON DELETE RESTRICT,
  building_id UUID REFERENCES public.buildings(id) ON DELETE RESTRICT,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
  action TEXT NOT NULL,
  record_type TEXT NOT NULL,
  record_id TEXT,
  previous_state JSONB,
  new_state JSONB,
  reason TEXT,
  device_id UUID REFERENCES public.devices(id) ON DELETE SET NULL,
  session_id UUID REFERENCES public.user_sessions(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.forbid_audit_mutation()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only and immutable';
END;
$$;

CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.forbid_audit_mutation();

-- SYSTEM, NOTIFICATIONS, MESSAGING, INTELLIGENCE & OFFLINE SYNC
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  building_id UUID REFERENCES public.buildings(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'info' CHECK (priority IN ('action_required', 'today', 'info')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  action_url TEXT,
  requires_ack BOOLEAN NOT NULL DEFAULT false,
  acknowledged_at TIMESTAMPTZ,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  building_id UUID NOT NULL REFERENCES public.buildings(id) ON DELETE RESTRICT,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  body TEXT NOT NULL CHECK (length(trim(body)) > 0),
  contains_su_flag BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.message_recipients (
  message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  read_at TIMESTAMPTZ,
  PRIMARY KEY (message_id, recipient_id)
);

CREATE TABLE public.management_summaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  building_id UUID REFERENCES public.buildings(id) ON DELETE RESTRICT,
  service_user_id UUID REFERENCES public.service_users(id) ON DELETE RESTRICT,
  period_type TEXT NOT NULL CHECK (period_type IN ('daily_brief', 'weekly', 'monthly', 'yearly')),
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  is_auto_generated BOOLEAN NOT NULL DEFAULT true,
  contains_projections BOOLEAN NOT NULL DEFAULT false,
  content JSONB NOT NULL DEFAULT '{}'::jsonb,
  source_links JSONB NOT NULL DEFAULT '[]'::jsonb,
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.report_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  building_id UUID REFERENCES public.buildings(id) ON DELETE SET NULL,
  requested_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  report_type TEXT NOT NULL,
  format TEXT NOT NULL CHECK (format IN ('pdf', 'docx', 'xlsx', 'csv')),
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'ready', 'failed')),
  storage_path TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);

CREATE TABLE public.system_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  key TEXT NOT NULL,
  value JSONB NOT NULL,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (organisation_id, key)
);

CREATE TABLE public.offline_sync_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id UUID NOT NULL REFERENCES public.devices(id) ON DELETE RESTRICT,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  idempotency_key TEXT NOT NULL UNIQUE,
  entity_type TEXT NOT NULL,
  client_event_time TIMESTAMPTZ NOT NULL,
  server_received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  status TEXT NOT NULL DEFAULT 'applied' CHECK (status IN ('applied', 'conflict', 'rejected'))
);

CREATE INDEX idx_fin_tx_building ON public.financial_transactions(building_id, approval_status, created_at DESC);
CREATE INDEX idx_incidents_building_time ON public.incidents(building_id, occurred_at DESC);
CREATE INDEX idx_audit_org_time ON public.audit_logs(organisation_id, created_at DESC);
CREATE INDEX idx_audit_record ON public.audit_logs(record_type, record_id);
CREATE INDEX idx_notifications_user ON public.notifications(user_id, read_at, created_at DESC);
