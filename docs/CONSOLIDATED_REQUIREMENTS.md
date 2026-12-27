# CareHub Pro — Consolidated Requirements Specification

This document consolidates all requirements from the supplied archive (`Consolidated Build Plan`, `CareHub_Pro_Build_Documentation.docx`, `CareHub_Pro_Page_Design.docx` v1, `CareHub_Pro_Page_Design_v2.docx`, `carehub_pro_flowcharts.docx`, `UK_Compliance_Pre-Deployment_Guide.docx`, and the existing prototype) and resolves conflicts in favour of **Page Design Specification v2** and the **Master Prompt**.

---

## 1. Conflict & Duplicate Resolution Summary

| Topic | Earlier / Conflicting Source | Authoritative Resolution |
|---|---|---|
| **Backend Stack** | Build Doc v1 specified Node/Express + Socket.IO; local prototype used Express + SQLite. | **Supabase** (PostgreSQL, Auth, Storage, Realtime, Edge Functions, PL/pgSQL triggers). No separate Express server. |
| **Biometric / Fingerprint Login** | Consolidated Build Plan & Design v1 made fingerprint primary on tablets. | **Username + PIN / Badge scan** is default (Design v2, UK Compliance Guide). Fingerprint (device WebAuthn) is deferred, disabled by default, and DPIA-dependent. Fingerprints are never stored. |
| **Medication in Daily Notes** | Design v1 listed `Medication` as a Daily Note activity type. | **Prohibited** in Daily Notes (Design v2, `entryRules.js`). All medication must be recorded via Medication Tasks, eMAR, or PRN. |
| **Daily Note Form Defaults** | Design v1 / screenshots showed defaults (`Appointment`, `Other`). | **No defaults** on Activity Type, Concerns, Incident Form Completed, or Follow-up Required (Design v2). Explicit choice required. |
| **Deleting Daily Notes / Entries** | Screenshots showed a Delete button. | **Void with reason** only (Design v2, NFR-05). Original records remain visible (greyed out) and in the immutable audit trail. |
| **Building Selection** | Design v1 showed modal at every sign-in. | **Remembered** per user/tablet; modal shown only if user has no saved building or today's rota specifies a different building (Design v2 §4.2). |
| **Handover Recipient** | Local prototype let writer manually pick any colleague. | **Auto-determined from rota** for the incoming shift, with manual fallback only if rota is unallocated (Design v2, Build Doc FR-HO-02). |
| **Shift Statuses** | Local prototype used only `open` and `closed`. | Full 4-state lifecycle: `active` → `checks_pending` → `handover_pending` → `closed`. |
| **Phone Access** | Unclear in v1. | Ordinary care data entry is **disabled on phones**. Managers/executives may view summaries on phones (Design v2 §2.4). |

---

## 2. Functional Requirements by Module

### A. Authentication, Sessions & Device Management
- **FR-AU-01**: Staff sign in with username + PIN (and optional badge code scan on company tablets) backed by Supabase Auth.
- **FR-AU-02**: Device registration: Every company tablet is registered to one building (`devices` table). Unregistered devices cannot access care records (`DEVICE_UNREGISTERED`).
- **FR-AU-03**: Lockout: 5 consecutive failed login attempts lock the account for 15 minutes, log an audit event, and notify the building manager. Managers/Admins can unlock accounts.
- **FR-AU-04**: Inactivity logout: 5-minute inactivity timer with a warning modal at 4 minutes (60 seconds remaining). Timer pauses while a form is actively being edited.
- **FR-AU-05**: Draft preservation: Active form drafts auto-save every 10 seconds to the server (and encrypted local draft store on authorised tablets) and restore on next sign-in.
- **FR-AU-06**: Fallback personal device: Only a Manager/Admin can grant a time-limited, single-device `fallback_authorisation` with a mandatory reason. Every record created on a fallback device is flagged, management is alerted, and no care data is retained locally after session end.
- **FR-AU-07**: Fingerprint (WebAuthn) is disabled by default and gated behind a feature flag requiring DPIA sign-off; no biometric templates are ever stored.

### B. Building & Location Management
- **FR-BL-01**: Multi-organisation ready (`organisations` table) with multi-building support (`buildings` table: name, address, contact details, `geo_lat`, `geo_lng`, `geo_radius_m`, `accuracy_tolerance_m`, `barcode_secret`).
- **FR-BL-02**: Building-specific configurations: checklists (`check_templates`), activity types (`activity_types`), temperature units (`temperature_units`), and medication stock (`medication_stock`).
- **FR-BL-03**: Location capture & server-side geofence validation: Captured only at authorised shift-start and shift-end events (and validated server-side using Haversine distance with capped accuracy tolerance of 25m).

### C. Service User Management
- **FR-SU-01**: Complete service-user directory searchable and filterable by building, status, and key worker.
- **FR-SU-02**: Dedicated Service User Profile with tabs: Overview (personal & admission info, room, key worker, status, emergency contacts), Care Profile, Daily Notes, Medication, Events, Appointments, Incidents, Documents, and Review History.
- **FR-SU-03**: Manager-only creation/admission and discharge/status changes, all audited.

### D. Daily Notes & Care Activities
- **FR-DN-01**: One `daily_notes` record per service user per date per building, auto-created on first entry submission.
- **FR-DN-02**: Timed `daily_note_entries` with: Staff (auto-filled), Activity Type (configured, no default, no Medication), Start/End Time, Auto-calculated Hours (2 d.p.), Quick Templates, Activity/Support Provided (≥10 chars, voice-to-text), Outcome/Response (≥10 chars), Concerns (no default), Incident Form Completed, Follow-up Required, Manager Notified, Action/Notes (required if concern or follow-up), and multi-file Document attachments (PDF/JPG/PNG/DOCX ≤10MB).
- **FR-DN-03**: Overlap detection: Warn and require reason if two entries for the same service user overlap in time.
- **FR-DN-04**: Late entry flagging: Entries recorded >2 hours after activity end time are automatically flagged as Late Entry.
- **FR-DN-05**: Editing & Voiding: Author may edit during the same active shift; after shift close, only a Manager may edit with a mandatory reason (preserving original in audit log). Deletion is prohibited; Managers may **Void** an entry or day note with a mandatory reason.
- **FR-DN-06**: Manager review with comment, and background Excel export with notification.

### E. Shift Management
- **FR-SH-01**: 4-state lifecycle: `active` → `checks_pending` → `handover_pending` → `closed`.
- **FR-SH-02**: Shift start validates: authenticated staff, active registered device, building access, server-side geofence, rotating 30s tablet barcode (≤60s window), previous handover acknowledged, and rota eligibility (or logged variance). Records authoritative server `clocked_in_at`.
- **FR-SH-03**: Shift closure flow: Transitions to `checks_pending` (cash count, medication stock count, configurable building checks; failed checks require comment), then `handover_pending` (structured handover), then `closed` (captures end GPS, server `clocked_out_at`, and auto-generates `timesheets` record).
- **FR-SH-04**: Emergency Manager Override: Managers can override incomplete checks with a mandatory reason; creates an immutable `overrides` record and flags the shift and timesheet.
- **FR-SH-05**: Unclosed Shifts tracking: Managers can close forgotten shifts with a mandatory reason and audit entry.

### F. Handover Management
- **FR-HO-01**: Handovers are created during shift closure (`handover_pending`) and include structured summaries of notes, incidents, medication events, checks, appointments, and risks.
- **FR-HO-02**: Expected recipient is auto-determined from the building rota.
- **FR-HO-03**: Incoming staff must acknowledge pending handovers before starting care activities.
- **FR-HO-04**: Tabs: Awaiting Acceptance (default), Received, Sent, plus Manager/All-building visibility.

### G. Medication Management
- **FR-MD-01**: **Medication Tasks**: Due soon (amber), Due (teal), Overdue (red, persists across shifts until recorded), Given (green), Refused (grey), Not Given (red, prompts incident). Enforces rota eligibility.
- **FR-MD-02**: **Second-Person Witness Verification**: Controlled medications, and any Refused or Not Given dose, require an independent second staff member's PIN/badge verification (`medication_witnesses`).
- **FR-MD-03**: **Live eMAR Chart**: Service-user grid (medications × scheduled times) with Supabase Realtime updates and desktop print view.
- **FR-MD-04**: **PRN Medication**: Tracks reason, dose, time, and post-dose effect. Enforces 24-hour maximum dose from prescriber `medication_protocols` (never invents clinical rules).
- **FR-MD-05**: **Medication Store & History**: Stock levels, expiry monitoring (30-day warning, expired blocked), reorder thresholds, receipt & disposal with two-person confirmation, and reconciliation at shift end.

### H. Money Management
- **FR-FN-01**: **Money Management – App**: Cash issued, cash received, purchases with receipt photos (required above threshold), second-person cash confirmation, manager approval/rejection with reason, self-approval strictly blocked. Links to shift-end cash check.
- **FR-FN-02**: **Money Management – Accounts**: Service-user accounts with opening balance, deposits, withdrawals, current balance, immutable ledger, dual authorisation above configurable threshold, monthly reconciliation with discrepancy flagging, and Excel export.

### I. General Logs & Governance
- **FR-GV-01**: **Incident Log**: Type, severity (Low/Medium/High/Critical), service user, building, location in building, description, photos, safeguarding flag, escalation, investigation, resolution, follow-up actions. High/Critical auto-notify Manager & Head of Ops. Pattern analysis by building, type, time-of-day, and repeat-resident flags.
- **FR-GV-02**: **Complaints Log**: Complainant type, service user, category, description, owner, due date, status (`open`, `investigating`, `resolved`, `escalated`). Never deleted; corrections added as `complaint_updates`.
- **FR-GV-03**: **Fridge/Freezer Temperature Logs**: Configured units with safe min/max ranges, 7-day chart, out-of-range red alert + mandatory action record.
- **FR-GV-04**: **Safeguarding Records, Open Actions & Audit History**: Dedicated tracking and immutable audit viewer for authorised roles.

### J. Staff Management (Workforce)
- **FR-WF-01**: Staff directory & profiles (contact, emergency contacts, role/building assignments, training certificates/DBS/right-to-work expiry — no health data on `My Details`).
- **FR-WF-02**: **Rotas**: Week (default) & Day views; Team Leads+ manage building rotas and notify affected staff.
- **FR-WF-03**: **Staff Events**: Supervisions, appraisals, training, meetings with acknowledgement.
- **FR-WF-04**: **Leave Requests**: Balance display, overlap prevention, rota impact preview for approvers.
- **FR-WF-05**: **Cash Requests**: Lifecycle (`requested` → `approved` → `issued` → `receipt_pending` → `closed`), two-person issue check, overdue receipt alerts.
- **FR-WF-06**: **Timesheets**: Auto-generated from actual clock times, flagged exceptions, manager/HR review & approval, audited adjustments (`timesheet_adjustments`), payroll CSV/Excel export.

### K. Communication & Notifications
- **FR-CM-01**: Internal messaging (`/messages`) with automatic flagging if service-user names are detected (reminding staff to use official care records).
- **FR-CM-02**: Actionable Notification Centre grouped by `Needs action now`, `Today`, `Earlier`, powered by Supabase Realtime.

### L. Dashboards & Management Intelligence
- **FR-MI-01**: Role-specific dashboards for Support Worker, Team Lead, Building Manager, HR/Deputy HR, Head of Operations (Control Room with dark mode option), and CEO—all backed by live database queries.
- **FR-MI-02**: Automated **Daily Brief** (per building & organisation), plus Weekly, Monthly (with clearly labelled projections), and Yearly summaries per service user and per building. Source records are always linked and never overwritten. Exportable to PDF, Word (DOCX), and Excel (XLSX).

---

## 3. Non-Functional Requirements
- **NFR-01 Performance**: Dashboard pages load <2s on standard tablets over care home Wi-Fi.
- **NFR-02 Security**: TLS 1.2+, Supabase Auth JWT, RLS on all tables, no service-role key in browser, immutable append-only `audit_logs`.
- **NFR-03 Accessibility**: WCAG 2.1 AA, minimum 48px touch targets, 16px+ base font, 200% zoom support, colour + icon + text for all statuses.
- **NFR-04 Offline**: Encrypted local draft/queue on authorised tablets with sync status indicator, idempotency keys to prevent duplicates, and explicit conflict resolution. Critical ops (medication, approvals) require server confirmation.
- **NFR-05 Recovery**: RTO 4 hours, RPO 24 hours, daily encrypted backups retained 35+ days.
