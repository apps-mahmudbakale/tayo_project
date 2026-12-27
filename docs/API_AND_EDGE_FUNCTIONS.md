# CareHub Pro — API, RPCs & Supabase Edge Functions

## 1. Standard Data Access (PostgREST + RLS)
Standard CRUD queries (reading service users, daily notes, incidents, complaints, rotas, dashboards) use the typed `@supabase/supabase-js` client directly against PostgreSQL views and tables protected by RLS.

## 2. Supabase Edge Functions (`supabase/functions/`)

| Function | Auth | Purpose |
|---|---|---|
| `auth-login` | Public (Device Code + Username + PIN/Badge) | Validates registered device (or active `fallback_authorisation`), verifies PIN hash, enforces 5-attempt / 15-min lockout, logs audit event, and issues/returns Supabase Auth session + accessible buildings. |
| `shift-start` | Authenticated Staff | Validates rotating 30s HMAC barcode (≤60s window), verifies server-side Haversine geofence (≤25m accuracy cap), checks unacknowledged incoming handovers, verifies rota, creates `active` shift with server `clocked_in_at`, writes audit log. |
| `shift-close` | Authenticated Staff / Manager | Transitions shift through checks/handover validation (or manager emergency override with reason), captures end GPS, sets `closed` + server `clocked_out_at`, auto-generates `timesheets` row in a transaction, writes audit log. |
| `medication-witness` | Authenticated Staff | Verifies second staff member's PIN/badge in-place without switching the primary user's session; records `medication_witnesses` + `medication_administrations` atomically. |
| `report-generator` | Authenticated Manager+ | Generates Daily Briefs, Weekly/Monthly/Yearly summaries, and PDF/DOCX/XLSX exports in background (`report_jobs`), uploads to private `exports` bucket, and notifies user. |
| `gdpr-export` | Authenticated Admin / DPO | Compiles Subject Access Request (SAR) bundle with redaction options and logs export audit event. |

## 3. PostgreSQL `SECURITY DEFINER` RPCs
- `rpc_unlock_staff_account(target_user_id, reason)`: Manager/Admin unlocks a locked staff account + audits.
- `rpc_post_financial_approval(tx_id, decision, reason)`: Enforces non-self-approval, 2-step dual authorisation above threshold, updates `financial_accounts.current_balance` atomically, and audits.
- `rpc_add_daily_note_entry(...)`: Auto-creates `daily_notes` for `(service_user_id, note_date)` if absent, calculates hours, detects >2h late entry, rejects Medication activity type, and audits.
- `rpc_adjust_timesheet(timesheet_id, new_minutes, reason)`: Appends to `timesheet_adjustments` without mutating original `clocked_in_at` / `clocked_out_at`.
- `rpc_generate_daily_brief(org_id, building_id, brief_date)`: Aggregates notes, handovers, medication events, incidents, appointments, attendance, and cash variances into `management_summaries`.
