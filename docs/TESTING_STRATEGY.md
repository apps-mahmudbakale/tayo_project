# CareHub Pro — Testing Strategy

## 1. Test Pyramid & Tools

| Level | Tool | Scope |
|---|---|---|
| **Unit Tests** | Vitest | Geofence Haversine math & 25m accuracy cap, rotating HMAC barcode windows, daily note validation (no defaults, no medication, ≥10 chars, concern/manager rules, late-entry >2h, overlap detection), shift state machine, timesheet minute calculation, RBAC permission helpers, offline encryption helpers. |
| **Component & Integration** | Vitest + React Testing Library | `AddDailyNoteEntry` form, `EndOfShiftChecks`, `HandoverGate`, `InactivityWarningModal`, `WitnessModal`, `AppShell` role-based navigation. |
| **Database & RLS Tests** | SQL / Vitest against local Supabase | Organisation isolation, building isolation, self-approval block, audit log immutability (`UPDATE`/`DELETE` rejection), dual-approver enforcement. |
| **End-to-End (E2E)** | Playwright | Multi-role & multi-building workflows on tablet (`1024x768`) and desktop (`1440x900`) viewports: Login + Lockout → Handover Gate → Shift Start → Daily Note → eMAR + Witness → Money Approval → Shift Close → Timesheet → Manager Dashboard. |
| **Accessibility** | axe-core / Playwright | WCAG 2.1 AA checks across all routes. |

## 2. Synthetic Test Data Rule
All fixtures and seed data use strictly fictional placeholder names (`Service User A`, `Support Worker One`, `Greenbanks`, `Carrington Road`). No real service-user or staff data is ever permitted in development, staging, or tests.
