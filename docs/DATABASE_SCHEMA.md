# CareHub Pro — Database Schema Specification

All tables use `UUID` primary keys (`gen_random_uuid()`), `TIMESTAMPTZ` timestamps (`created_at`, `updated_at`), and explicit `organisation_id` (and `building_id` where building-scoped) foreign keys.

---

## 1. Organisation & Access

| Table | Key Columns | Purpose |
|---|---|---|
| `organisations` | `id`, `name`, `slug`, `settings (jsonb)`, `active` | Top-level tenant boundary (single provider today, SaaS-ready). |
| `buildings` | `id`, `organisation_id`, `name`, `address`, `phone`, `email`, `geo_lat`, `geo_lng`, `geo_radius_m`, `accuracy_tolerance_m`, `barcode_secret`, `active` | Care home sites with geofence & rotating barcode secret. |
| `devices` | `id`, `organisation_id`, `building_id`, `device_code (unique)`, `label`, `kind (company_tablet \| fallback_personal \| manager_laptop)`, `active`, `last_seen_at`, `last_sync_at` | Registered tablets & fallback devices. |
| `fallback_authorisations` | `id`, `organisation_id`, `building_id`, `device_id`, `user_id`, `authorised_by`, `reason`, `valid_from`, `valid_until`, `revoked_at` | Time-limited manager authorisation for personal fallback device. |
| `roles` | `id (text PK)`, `label`, `description`, `hierarchy_level` | 8 standard roles (`support_worker` .. `admin`). |
| `permissions` | `id (text PK)`, `module`, `action`, `description` | Granular permissions (`view`, `create`, `update`, `approve`, `reject`, `review`, `export`, `override`, `manage_config`). |
| `role_permissions` | `role_id`, `permission_id` | Many-to-many mapping of roles to permissions. |
| `profiles` | `id (FK auth.users)`, `organisation_id`, `username (unique)`, `full_name`, `email`, `phone`, `emergency_contact (jsonb)`, `role_id`, `pin_hash`, `badge_code`, `failed_attempts`, `locked_until`, `active` | Staff user profile linked to Supabase Auth (`auth.users`). |
| `user_buildings` | `user_id`, `building_id`, `is_primary` | Assigns staff to one or more buildings. |
| `user_sessions` | `id`, `user_id`, `organisation_id`, `building_id`, `device_id`, `is_fallback`, `started_at`, `last_active_at`, `ended_at` | Tracks active device sessions & last selected building. |
| `form_drafts` | `id`, `user_id`, `building_id`, `form_key`, `payload (jsonb)`, `updated_at` | Server-side draft preservation before 5-min inactivity logout. |

## 2. Care Records

| Table | Key Columns | Purpose |
|---|---|---|
| `service_users` | `id`, `organisation_id`, `building_id`, `full_name`, `preferred_name`, `date_of_birth`, `nhs_number`, `room_number`, `admission_date`, `discharge_date`, `key_worker_id`, `status (active \| hospital \| discharged \| respite)`, `allergies`, `dietary_needs`, `gp_details (jsonb)` | Core service user directory & personal/admission data. |
| `service_user_contacts` | `id`, `service_user_id`, `name`, `relationship`, `phone`, `email`, `is_next_of_kin`, `is_emergency` | Emergency & family contacts. |
| `care_profiles` | `id`, `service_user_id (unique)`, `mobility_needs`, `communication_needs`, `mental_capacity_notes`, `risk_summary`, `support_plan_summary`, `last_reviewed_at`, `reviewed_by` | Structured care needs & review tracking. |
| `activity_types` | `id`, `organisation_id`, `building_id (nullable)`, `name`, `requires_appointment_link`, `active`, `sort_order` | Configurable activity categories (Medication excluded). |
| `activity_templates` | `id`, `organisation_id`, `building_id`, `activity_type_id`, `title`, `suggested_text`, `created_by`, `active` | Quick-select note templates managed by Team Leads+. |
| `daily_notes` | `id`, `organisation_id`, `building_id`, `service_user_id`, `note_date`, `reviewed_by`, `reviewed_at`, `review_comment`, `voided`, `void_reason`, `voided_by`, `voided_at` | One day note per service user per date (auto-created on first entry). |
| `daily_note_entries` | `id`, `day_note_id`, `organisation_id`, `building_id`, `shift_id`, `recorded_by`, `activity_type_id`, `appointment_id (nullable)`, `start_time`, `end_time`, `hours`, `activity_text`, `outcome_text`, `concerns`, `incident_form_completed`, `follow_up`, `manager_notified`, `action_notes`, `overlap_reason`, `is_late_entry`, `recorded_at`, `edited_at`, `edited_by`, `edit_reason`, `voided`, `void_reason`, `voided_by` | Timed care entries with attachments (`documents` link), late/edit/void tracking. |
| `service_user_events` | `id`, `organisation_id`, `building_id`, `service_user_id`, `event_type`, `occurred_at`, `summary`, `related_record_type`, `related_record_id`, `recorded_by` | Unified timeline (admissions, hospital visits, reviews, incidents). |
| `appointments` | `id`, `organisation_id`, `building_id`, `service_user_id`, `title`, `location`, `starts_at`, `ends_at`, `assigned_staff_id`, `status (scheduled \| attended \| missed \| cancelled)`, `outcome_notes`, `reminder_sent` | Service user appointments & reminders. |
| `documents` | `id`, `organisation_id`, `building_id`, `entity_type`, `entity_id`, `file_name`, `mime_type`, `file_size`, `storage_path`, `uploaded_by` | Secure metadata for Supabase Storage files (care docs, receipts, incident photos). |

## 3. Workforce & Shift Lifecycle

| Table | Key Columns | Purpose |
|---|---|---|
| `rota_assignments` | `id`, `organisation_id`, `building_id`, `user_id`, `service_user_id (nullable)`, `starts_at`, `ends_at`, `shift_type`, `notes`, `created_by` | Planned shifts & service-user eligibility. |
| `shifts` | `id`, `organisation_id`, `building_id`, `user_id`, `device_id`, `rota_assignment_id`, `status (active \| checks_pending \| handover_pending \| closed)`, `clocked_in_at`, `clocked_out_at`, `start_lat`, `start_lng`, `end_lat`, `end_lng`, `is_fallback_device`, `override_by`, `override_reason`, `closed_by` | Authoritative shift state machine & GPS capture. |
| `check_templates` | `id`, `organisation_id`, `building_id`, `check_type`, `label`, `requires_numeric_value`, `mandatory`, `sort_order`, `active` | Configurable end-of-shift checks per building. |
| `shift_checks` | `id`, `shift_id`, `template_id`, `check_type`, `expected_value`, `recorded_value`, `passed`, `notes`, `recorded_by`, `recorded_at` | Recorded end-of-shift checks. |
| `handovers` | `id`, `organisation_id`, `building_id`, `shift_id (unique)`, `body`, `summary_data (jsonb)`, `written_by`, `written_at`, `expected_receiver_id` | Structured shift handover auto-addressed via rota. |
| `handover_acknowledgements` | `id`, `handover_id`, `user_id`, `acknowledged_at` | Incoming staff acknowledgement before shift start. |
| `timesheets` | `id`, `organisation_id`, `building_id`, `shift_id (unique)`, `user_id`, `clocked_in_at`, `clocked_out_at`, `worked_minutes`, `rostered_minutes`, `flagged`, `flag_reason`, `approval_status (pending \| approved \| adjusted)`, `approved_by`, `approved_at` | Auto-generated from actual clock times on shift close. |
| `timesheet_adjustments` | `id`, `timesheet_id`, `adjusted_by`, `previous_minutes`, `new_minutes`, `reason`, `created_at` | Immutable adjustment log (never alters original clock times). |
| `staff_events` | `id`, `organisation_id`, `building_id`, `user_id`, `event_type (supervision \| appraisal \| training \| meeting \| dbs \| right_to_work)`, `title`, `event_date`, `expiry_date`, `acknowledged_at`, `document_id`, `recorded_by` | Training, DBS, right-to-work, supervisions, appraisals. |
| `leave_requests` | `id`, `organisation_id`, `building_id`, `user_id`, `leave_type`, `start_date`, `end_date`, `is_half_day`, `notes`, `status (requested \| approved \| declined \| cancelled)`, `decided_by`, `decided_at`, `decision_reason` | Leave workflow with overlap guard. |
| `cash_requests` | `id`, `organisation_id`, `building_id`, `user_id`, `service_user_id`, `amount`, `purpose`, `date_needed`, `status (requested \| approved \| issued \| receipt_pending \| closed \| rejected)`, `approved_by`, `issued_by`, `witness_id`, `receipt_document_id` | Staff cash request & receipt lifecycle. |

## 4. Medication Management

| Table | Key Columns | Purpose |
|---|---|---|
| `medications` | `id`, `organisation_id`, `name`, `generic_name`, `form`, `strength`, `is_controlled_drug`, `active` | Master medication catalogue. |
| `medication_protocols` | `id`, `organisation_id`, `building_id`, `service_user_id`, `medication_id`, `schedule_type (regular \| prn)`, `dose`, `route`, `instructions`, `max_dose_24h`, `min_interval_hours`, `prescriber_name`, `protocol_date`, `active` | Prescriber-authored dosing & PRN limits (never software-invented). |
| `medication_schedules` | `id`, `protocol_id`, `planned_time`, `days_of_week`, `support_required`, `active` | Scheduled administration slots. |
| `medication_tasks` | `id`, `organisation_id`, `building_id`, `service_user_id`, `protocol_id`, `schedule_id`, `due_date`, `planned_time`, `status (due \| given \| refused \| not_given)`, `is_controlled` | Daily generated medication round tasks. |
| `medication_administrations` | `id`, `organisation_id`, `building_id`, `task_id (nullable)`, `protocol_id`, `service_user_id`, `shift_id`, `outcome (given \| refused \| not_given)`, `dose_given`, `reason`, `prn_reason`, `prn_effect`, `administered_by`, `administered_at`, `incident_id` | Immutable eMAR & PRN administration record. |
| `medication_witnesses` | `id`, `administration_id`, `witness_id`, `verified_at`, `verification_method (pin \| badge)` | Independent second-person verification for controlled/refused/not-given doses. |
| `medication_stock` | `id`, `organisation_id`, `building_id`, `medication_id`, `service_user_id (nullable)`, `batch_number`, `quantity`, `unit`, `expiry_date`, `reorder_level`, `status` | Building & resident medication inventory. |
| `medication_stock_movements` | `id`, `stock_id`, `movement_type (receipt \| administration \| disposal \| adjustment)`, `quantity_delta`, `reason`, `performed_by`, `witness_id`, `created_at` | Auditable stock ledger with 2-person receipt/disposal. |

## 5. Finance

| Table | Key Columns | Purpose |
|---|---|---|
| `financial_accounts` | `id`, `organisation_id`, `building_id`, `service_user_id (unique)`, `opening_balance`, `current_balance`, `currency`, `active` | Service-user held money account. |
| `financial_transactions` | `id`, `organisation_id`, `building_id`, `account_id (nullable)`, `source (app \| account)`, `tx_type (cash_issued \| cash_received \| purchase \| deposit \| withdrawal)`, `amount`, `service_user_id`, `sender_name`, `receiver_name`, `description`, `shift_id`, `recorded_by`, `witness_id`, `approval_status (pending \| approved \| rejected)`, `requires_dual_approval`, `posted_at` | Unified posted transaction ledger (cannot be mutated once posted). |
| `financial_approvals` | `id`, `transaction_id`, `approver_id`, `approval_step (1 \| 2)`, `decision (approved \| rejected)`, `reason`, `decided_at` | First & second approver records (self-approval blocked). |
| `financial_reconciliations` | `id`, `organisation_id`, `building_id`, `account_id (nullable)`, `period_month`, `expected_balance`, `counted_balance`, `discrepancy`, `notes`, `reconciled_by`, `reconciled_at` | Monthly reconciliation & cash discrepancy log. |
| `financial_receipts` | `id`, `transaction_id`, `document_id`, `uploaded_by`, `uploaded_at` | Receipt photo attachments. |

## 6. Governance & System

| Table | Key Columns | Purpose |
|---|---|---|
| `incidents` | `id`, `organisation_id`, `building_id`, `service_user_id`, `shift_id`, `incident_type`, `severity (low \| medium \| high \| critical)`, `location_in_building`, `description`, `is_safeguarding`, `safeguarding_ref`, `status (open \| investigating \| resolved \| escalated)`, `reported_by`, `occurred_at`, `resolved_at` | Incident & safeguarding log. |
| `incident_actions` | `id`, `incident_id`, `action_title`, `assigned_to`, `due_date`, `status (open \| in_progress \| completed)`, `completed_by`, `completed_at`, `notes` | Follow-up & open actions tracker. |
| `complaints` | `id`, `organisation_id`, `building_id`, `service_user_id`, `complainant_type`, `complainant_details`, `category`, `description`, `status (open \| investigating \| resolved \| escalated)`, `owner_id`, `received_on`, `due_date`, `received_by` | Non-deletable complaints register. |
| `complaint_updates` | `id`, `complaint_id`, `update_text`, `new_status`, `created_by`, `created_at` | Append-only complaint investigation updates. |
| `temperature_units` | `id`, `organisation_id`, `building_id`, `name`, `unit_type (fridge \| freezer)`, `min_temp_c`, `max_temp_c`, `active` | Configured fridges & freezers per building. |
| `temperature_readings` | `id`, `unit_id`, `organisation_id`, `building_id`, `reading_c`, `out_of_range`, `action_taken`, `recorded_by`, `recorded_at` | Temperature log with out-of-range alert & mandatory action. |
| `audit_logs` | `id (bigserial)`, `organisation_id`, `building_id`, `actor_id`, `action`, `record_type`, `record_id`, `previous_state (jsonb)`, `new_state (jsonb)`, `reason`, `device_id`, `session_id`, `created_at` | Immutable append-only audit trail (`BEFORE UPDATE OR DELETE` trigger raises exception). |
| `notifications` | `id`, `organisation_id`, `building_id`, `user_id`, `category`, `priority (action_required \| today \| info)`, `title`, `body`, `action_url`, `requires_ack`, `acknowledged_at`, `read_at`, `created_at` | Actionable notification centre. |
| `messages` / `message_recipients` | `id`, `organisation_id`, `building_id`, `sender_id`, `body`, `contains_su_flag`, `created_at` / `message_id`, `recipient_id`, `read_at` | Internal staff messaging (with SU-name flag). |
| `management_summaries` | `id`, `organisation_id`, `building_id (nullable)`, `service_user_id (nullable)`, `period_type (daily_brief \| weekly \| monthly \| yearly)`, `period_start`, `period_end`, `is_auto_generated`, `contains_projections`, `content (jsonb)`, `source_links (jsonb)`, `approved_by`, `approved_at` | Persisted auto-generated briefs & summaries. |
| `report_jobs` | `id`, `organisation_id`, `building_id`, `requested_by`, `report_type`, `format (pdf \| docx \| xlsx \| csv)`, `status (queued \| processing \| ready \| failed)`, `storage_path`, `error_message` | Background export jobs. |
| `system_settings` | `id`, `organisation_id`, `key`, `value (jsonb)`, `updated_by`, `updated_at` | Thresholds, retention rules, feature flags (e.g., WebAuthn). |
| `offline_sync_records` | `id`, `device_id`, `user_id`, `idempotency_key (unique)`, `entity_type`, `client_event_time`, `server_received_at`, `status (applied \| conflict \| rejected)` | Deduplication & sync audit for offline tablet queue. |
