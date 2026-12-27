# CareHub Pro — Module Implementation Plan (8 Phases)

## Phase 1 — Foundation
- Initialize Vite + React + TypeScript + Tailwind CSS + shadcn/ui + Lucide + React Router + TanStack Query + React Hook Form + Zod + Recharts.
- Initialize Supabase project (`supabase/config.toml`, versioned SQL migrations).
- Implement full PostgreSQL schema (Organisations, Buildings, Devices, Roles, Permissions, Profiles, Care, Workforce, Medication, Finance, Governance, Audit, System).
- Implement RLS helper functions and table policies across all tables.
- Implement `auth-login` Edge Function (username/PIN/badge + device validation + 5-attempt 15-min lockout + manager unlock) and Supabase Auth integration.
- Build `AppShell` (top bar, building selector, shift clock pill, notification bell, left rail, role-filtered side menu), `useInactivityLogout` (5-min/4-min warning/pause-on-edit), `useDraft`, and Building & Device Administration pages (including Fallback Device authorisation).

## Phase 2 — Core Care Operations
- Build Service Users Directory & multi-tab Service User Profile (Overview, Care Profile, Daily Notes, Medication, Events, Appointments, Documents, Review History).
- Build Daily Notes List & Day View + `AddDailyNoteEntry` modal (no defaults, Medication excluded, auto-hours, Quick Templates, voice-to-text, overlap detection, late entry flag, edit-in-shift vs manager-edit-with-reason, void-with-reason, manager review, document upload).
- Build Shift Lifecycle (`active` → `checks_pending` → `handover_pending` → `closed`) via `shift-start` & `shift-close` Edge Functions (Haversine geofence, 30s rotating HMAC barcode, rota check, mandatory checks, emergency override, auto-timesheet).
- Build Handover Workflow (auto-addressed via rota, `Awaiting acceptance` gate before shift start, Received/Sent/All-building tabs).

## Phase 3 — Medication Management
- Build Medication Tasks (due/due soon/overdue persistence across shifts, rota eligibility check).
- Build `medication-witness` Edge Function for second-person PIN/badge verification on controlled drugs and refused/not-given doses.
- Build Live eMAR Chart (grid with Supabase Realtime cell updates + desktop print view).
- Build PRN Medication (prescriber protocol 24h max-dose guard, post-dose effect tracking).
- Build Medication Store (stock levels, 30-day expiry warning, expired block, two-person receipt & disposal, shift-end reconciliation) & Medication History/Alerts.

## Phase 4 — Financial Management
- Build Money Management – App (cash issued/received/purchases, receipt photo upload, second-person confirmation, manager approve/reject with self-approval blocked).
- Build Money Management – Accounts (service-user accounts, opening/current balance, immutable ledger, dual authorisation above threshold, monthly reconciliation with discrepancy flagging, Excel export).

## Phase 5 — Governance & Audit
- Build Incident Log (with safeguarding flag, immediate High/Critical escalation, investigation/resolution, open actions, and Recharts pattern analysis by building, type, time-of-day, and repeat-resident flags).
- Build Complaints Log (non-deletable, append-only `complaint_updates`).
- Build Fridge / Freezer Temperature Logs (7-day chart, out-of-range alert + mandatory action).
- Build Safeguarding Records, Open Actions tracker, and Immutable Audit History viewer.

## Phase 6 — Workforce Management
- Build Staff Directory & `My Details` (editable contact/emergency info, training/DBS/right-to-work certificates).
- Build Rotas (Week & Day calendar views, shift swaps/additions with notifications).
- Build Staff Events (supervisions, appraisals, training with acknowledgement).
- Build Leave Requests (balance, overlap guard, rota impact preview) & Cash Requests (issue witness, overdue receipt tracking).
- Build Timesheets (actual vs rostered comparison, flagged exceptions, manager/HR approval, audited adjustments, payroll CSV/XLSX export).

## Phase 7 — Management Intelligence & Dashboards
- Build dedicated live Role Dashboards: Support Worker, Team Lead, Building Manager, HR/Deputy HR, Head of Operations (Control Room with dark mode), CEO.
- Build Daily Brief & Management Intelligence engine (daily building/org briefs, weekly/monthly/yearly summaries, service-user summaries, projection labelling, source record links, PDF/DOCX/XLSX export).

## Phase 8 — Finalisation, Offline, Realtime & QA
- Wire Supabase Realtime scoped subscriptions across Handovers, eMAR, Shifts, Alerts, and Dashboards.
- Build Actionable Notification Centre & Internal Messaging (with service-user-name flagging).
- Implement Encrypted Offline Queue (`Web Crypto AES-GCM` + IndexedDB) for authorised tablets with sync status & conflict resolution.
- Complete Vitest + React Testing Library + Playwright E2E test suites across all roles and multiple buildings, WCAG 2.1 AA audit, and production deployment docs.
