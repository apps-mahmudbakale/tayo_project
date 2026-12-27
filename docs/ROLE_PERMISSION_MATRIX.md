# CareHub Pro — Role & Permission Matrix

## 1. Roles

1. `support_worker` — Support Worker
2. `team_lead` — Team Lead
3. `manager` — Building Manager
4. `hr` — HR
5. `deputy_hr` — Deputy HR
6. `head_of_operations` — Head of Operations
7. `ceo` — CEO
8. `admin` — System Administrator

## 2. Permission Actions

Every module enforces permissions across 9 standard actions at both **UI** and **PostgreSQL RLS / Edge Function** layers:
`view` · `create` · `update` · `approve` · `reject` · `review` · `export` · `override` · `manage_config`

## 3. Module-by-Role Matrix

Legend: **All** = Org-wide, **Bld** = Assigned Building(s), **Own** = Own records only, **—** = Denied.

| Module | Support Worker | Team Lead | Manager | HR / Deputy HR | Head of Ops | CEO | System Admin |
|---|---|---|---|---|---|---|---|
| **Service Users (Directory & Profile)** | Bld (View) | Bld (View/Update) | Bld (Full) | All (View basic) | All (View) | All (Summary) | Config |
| **Service User Events** | Bld (View/Create) | Bld (Full) | Bld (Full) | — | All (View) | All (View) | — |
| **Daily Notes & Entries** | Bld (Create, Edit own in shift) | Bld (View/Create/Review) | Bld (Full, Edit w/ reason, Void, Export) | — | All (View/Export) | All (Summary) | — |
| **Shifts (Start / Close / View)** | Own (Start/Close) | Bld (View) + Own | Bld (View, Override, Close unclosed) | All (View) | All (View/Override) | All (Summary) | Config |
| **Handover** | Bld (Create at close, Accept own) | Bld (Full) | Bld (View all) | All (View) | All (View) | All (Summary) | — |
| **Medication Tasks & eMAR & PRN** | Bld (View/Record if rostered, Witness) | Bld (Full, Witness) | Bld (View/Review/Export) | — | All (View/Export) | All (Summary) | — |
| **Medication Store** | — | Bld (Full, Witness) | Bld (Full) | — | All (View) | All (Summary) | — |
| **Money – App** | Bld (View/Create, Witness) | Bld (View/Create, Witness) | Bld (Approve/Reject, Export) | — | All (View/Approve) | All (Summary) | — |
| **Money – Accounts** | — | — | Bld (Full, Approve, Reconcile, Export) | All (View/Approve/Export) | All (Full) | All (Summary/Export) | — |
| **Incidents & Safeguarding** | Bld (View/Create) | Bld (Create/Update status) | Bld (Full, Investigate, Export) | All (View/Review) | All (Full, Patterns) | All (Summary) | — |
| **Complaints Log** | Bld (View/Create) | Bld (Create/Update) | Bld (Full, Export) | All (View/Update) | All (Full) | All (Summary) | — |
| **Fridge / Freezer Temps** | Bld (View/Create) | Bld (Full) | Bld (Full, Config) | — | All (View) | All (Summary) | Config |
| **Rotas** | Own (View) | Bld (Full) | Bld (Full) | All (View) | All (View) | All (Summary) | — |
| **Staff Directory & Events** | Own (View/Ack) | Bld (View/Create events) | Bld (Full) | All (Full) | All (View) | All (Summary) | Config |
| **Leave Requests** | Own (Create/Cancel) | Own (Create) | Bld (Approve/Reject) | All (Approve/Reject) | All (Approve/Reject) | All (Summary) | — |
| **Cash Requests** | Own (Create) | Own + Bld (Receipt check) | Bld (Approve/Issue/Reject) | All (View) | All (Approve) | All (Summary) | — |
| **Timesheets** | Own (View) | Own (View) | Bld (Review/Approve/Adjust/Export) | All (Full/Export) | All (View/Export) | All (Summary) | — |
| **Daily Brief & Intelligence** | — | Bld (Daily Brief) | Bld (Full, Export) | All (HR Reports) | All (Full, Export) | All (Full, Export) | — |
| **Devices & Fallback Auth** | — | — | Bld (Authorise fallback, Unlock staff) | — | All (Monitor) | All (Monitor) | All (Full Config) |
| **Audit Logs** | — | — | Bld (View) | All (HR/Timesheet audit) | All (View/Export) | All (View) | All (View/Export) |
