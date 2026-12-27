# CareHub Pro — Decisions Log & Open Questions

## 1. Architectural & Product Decisions Made

| ID | Date | Decision | Rationale / Source |
|---|---|---|---|
| **DEC-01** | Dec 2026 | **Supabase replaces Node/Express + SQLite** | Master Prompt §2; provides managed PostgreSQL, Auth, Storage, Realtime, Edge Functions, and RLS. |
| **DEC-02** | Dec 2026 | **Username + PIN / Badge Scan as default sign-in** | Design v2 §4.1 & UK Compliance Guide; ICO treats staff biometric consent as generally not freely given. Fingerprint (WebAuthn) is deferred and gated behind a feature flag + DPIA. |
| **DEC-03** | Dec 2026 | **Medication prohibited in Daily Notes** | Design v2 §10.3.3 & `entryRules.js`; prevents fragmented clinical records and enforces eMAR/witness workflows. |
| **DEC-04** | Dec 2026 | **No default values on Daily Note required dropdowns** | Design v2 §2; prevents accidental submission of inaccurate defaults (`Appointment`, `No concern`). |
| **DEC-05** | Dec 2026 | **Void with reason replaces Delete** | Design v2 §10.2 & CQC Reg 17; preserves contemporaneous care history and audit trail. |
| **DEC-06** | Dec 2026 | **4-state Shift Lifecycle** (`active` → `checks_pending` → `handover_pending` → `closed`) | Master Prompt §5E & Consolidated Build Plan §3; closes gap in local prototype which only had `open`/`closed`. |
| **DEC-07** | Dec 2026 | **Server-authoritative clock times & geofence** | Build Doc §7.3; prevents client clock manipulation and enforces physical presence at shift start/end. |
| **DEC-08** | Dec 2026 | **Multi-organisation schema from day 1** | Master Prompt §3; `organisation_id` on all tenant tables supports future SaaS without compromising single-provider deployment. |
| **DEC-09** | Dec 2026 | **Phone access restricted to Manager+ summaries** | Design v2 §2.4; ordinary care data entry is disabled on phones. |
| **DEC-10** | Dec 2026 | **TypeScript + shadcn/ui + TanStack Query + Zod** | Master Prompt §2; replaces untyped JSX and ad-hoc fetch calls in prototype. |

---

## 2. Open Questions Requiring Stakeholder / Clinical / Legal Sign-Off

These items are configurable in the database (`system_settings`, `activity_types`, `check_templates`, `medication_protocols`) so development can proceed with documented defaults while awaiting formal sign-off:

| ID | Question | Owner | Default Used in Build |
|---|---|---|---|
| **Q-01** | Mandatory end-of-shift checks beyond Cash and Medication Stock? | Operations | Keys & Fire Door Check (configurable per building via `check_templates`). |
| **Q-02** | Escalation timeout for unacknowledged alerts? | Operations | 15 minutes (configurable in `system_settings`). |
| **Q-03** | Exact retention periods for care records, location data, and audit logs? | HR & Legal | 8 years care records / audit; 3 years timesheets / location (configurable retention policy). |
| **Q-04** | Barcode scan method on tablets (built-in camera, USB scanner, or badge)? | Operations & IT | Supports both camera/scanner input and manual code entry fallback in dev. |
| **Q-05** | Specific CQC / regulator export formats required? | Operations | PDF, DOCX, and XLSX/CSV supported. |
| **Q-07** | Final clinical sign-off on `activity_types` list? | Operations & Clinical | `Appointment`, `Community Access`, `Education/Skills`, `Emotional Support`, `Family Contact`, `Other` (Medication excluded). |
| **Q-08** | Final clinical sign-off on Concern levels, Incident form options, and Follow-up options? | Clinical Lead | Concerns: `No concern`, `Low`, `Medium`, `High`, `Safeguarding`; Incident: `Not Applicable`, `Yes`, `No`; Follow-up: `None`, `Yes, handover`, `Yes, manager review`, `Other`. |
| **Q-09** | Should `Manager Notified` be required for all concerns or only High/Safeguarding? | Operations | Required for any concern other than `No concern` (per `entryRules.js` & Design v2). |
| **Q-11** | Financial thresholds requiring receipt photo and dual approver? | Finance | Receipt required > £10.00; Dual approval required > £50.00 (configurable in `system_settings`). |
| **Q-12** | Cross-building visibility of Complaints and Incidents? | HR & Legal | Managers see own building; HR/Head of Ops/CEO see organisation-wide. |
| **D-01** | Final DPIA decision on WebAuthn fingerprint login? | Data Protection Lead | Disabled by default (`enable_biometric_login = false`). |
