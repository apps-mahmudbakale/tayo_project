# CareHub Pro — Database Relationships

## 1. Entity-Relationship Overview

```mermaid
erDiagram
    ORGANISATIONS ||--o{ BUILDINGS : has
    ORGANISATIONS ||--o{ PROFILES : employs
    BUILDINGS ||--o{ DEVICES : registers
    BUILDINGS ||--o{ SERVICE_USERS : houses
    BUILDINGS ||--o{ SHIFTS : hosts
    BUILDINGS ||--o{ ROTA_ASSIGNMENTS : schedules

    ROLES ||--o{ PROFILES : assigned_to
    ROLES ||--o{ ROLE_PERMISSIONS : grants
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : included_in

    PROFILES ||--o{ USER_BUILDINGS : assigned
    BUILDINGS ||--o{ USER_BUILDINGS : accessible_by

    PROFILES ||--o{ SHIFTS : works
    DEVICES ||--o{ SHIFTS : recorded_on
    SHIFTS ||--o{ SHIFT_CHECKS : requires
    SHIFTS ||--|| HANDOVERS : produces
    HANDOVERS ||--o{ HANDOVER_ACKNOWLEDGEMENTS : acknowledged_by
    SHIFTS ||--|| TIMESHEETS : generates
    TIMESHEETS ||--o{ TIMESHEET_ADJUSTMENTS : adjusted_by

    SERVICE_USERS ||--|| CARE_PROFILES : has
    SERVICE_USERS ||--o{ SERVICE_USER_CONTACTS : has
    SERVICE_USERS ||--o{ DAILY_NOTES : has
    DAILY_NOTES ||--o{ DAILY_NOTE_ENTRIES : contains
    SHIFTS ||--o{ DAILY_NOTE_ENTRIES : logged_during

    SERVICE_USERS ||--o{ MEDICATION_PROTOCOLS : prescribed
    MEDICATION_PROTOCOLS ||--o{ MEDICATION_TASKS : generates
    MEDICATION_TASKS ||--o| MEDICATION_ADMINISTRATIONS : recorded_as
    MEDICATION_ADMINISTRATIONS ||--o| MEDICATION_WITNESSES : verified_by
    BUILDINGS ||--o{ MEDICATION_STOCK : stores

    SERVICE_USERS ||--o| FINANCIAL_ACCOUNTS : owns
    FINANCIAL_ACCOUNTS ||--o{ FINANCIAL_TRANSACTIONS : ledger
    FINANCIAL_TRANSACTIONS ||--o{ FINANCIAL_APPROVALS : approved_by

    BUILDINGS ||--o{ INCIDENTS : logs
    INCIDENTS ||--o{ INCIDENT_ACTIONS : tracks
    BUILDINGS ||--o{ COMPLAINTS : logs
    COMPLAINTS ||--o{ COMPLAINT_UPDATES : appends
    BUILDINGS ||--o{ TEMPERATURE_UNITS : monitors
    TEMPERATURE_UNITS ||--o{ TEMPERATURE_READINGS : records
```

## 2. Critical Integrity & Cascade Rules

1. **No Hard Deletes on Care / Financial / Audit Records**:
   - `daily_notes`, `daily_note_entries`, `medication_administrations`, `financial_transactions`, `incidents`, `complaints`, `shifts`, `timesheets`, and `audit_logs` use `ON DELETE RESTRICT` on foreign keys so parent records (such as `buildings`, `service_users`, or `profiles`) cannot be hard-deleted if historical care records exist.
   - Deactivation uses `active = false`, `status = 'discharged'`, or `voided = true` with a mandatory reason.
2. **One Day Note per Service User per Date**:
   - `UNIQUE (service_user_id, note_date)` on `daily_notes` ensures all entries for a resident on a given date aggregate under a single daily note, auto-created by a `BEFORE/AFTER` RPC or transaction when the first entry is submitted.
3. **One Handover & One Timesheet per Shift**:
   - `shift_id` is `UNIQUE` on `handovers` and `timesheets`.
4. **Immutable Ledger & Audit**:
   - `audit_logs`, `complaint_updates`, `timesheet_adjustments`, and `medication_stock_movements` are append-only.
