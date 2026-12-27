# CareHub Pro — System Architecture

## 1. High-Level Architecture

CareHub Pro uses a **two-tier serverless architecture** powered by **React + TypeScript** on the client and **Supabase** on the backend. There is no separate Express server; all business logic requiring elevated privileges, cryptographic verification, or transactional integrity runs inside **PostgreSQL Functions (RPCs)** and **Supabase Edge Functions**.

```
┌───────────────────────────────────────────────────────────────────────────┐
│                         CLIENT APPLICATIONS                               │
│                                                                           │
│  ┌─────────────────────────────────┐  ┌────────────────────────────────┐  │
│  │  Company Tablet (PWA / Browser) │  │  Manager / Exec Desktop / Web  │  │
│  │  - React 18 + TypeScript + Vite │  │  - React 18 + TypeScript       │  │
│  │  - Tailwind + shadcn/ui         │  │  - Recharts + Control Room     │  │
│  │  - Encrypted Offline Queue      │  │  - PDF / DOCX / XLSX Exports   │  │
│  │  - Inactivity Timer (5m/4m)     │  │  - Multi-building / Org Views  │  │
│  └───────────────┬─────────────────┘  └───────────────┬────────────────┘  │
└──────────────────┼────────────────────────────────────┼───────────────────┘
                   │ HTTPS / WSS (TLS 1.2+)             │
                   ▼                                    ▼
┌───────────────────────────────────────────────────────────────────────────┐
│                            SUPABASE PLATFORM                              │
│                                                                           │
│  ┌──────────────────┐  ┌──────────────────────┐  ┌─────────────────────┐  │
│  │  Supabase Auth   │  │  Supabase Realtime   │  │  Supabase Storage   │  │
│  │  - JWT Claims    │  │  - Scoped channels   │  │  - Receipts         │  │
│  │  - Custom Hooks  │  │  - eMAR / Handover   │  │  - Incident photos  │  │
│  │  - Lockout RPC   │  │  - Alerts / Shifts   │  │  - Care documents   │  │
│  └────────┬─────────┘  └──────────┬───────────┘  └──────────┬──────────┘  │
│           │                       │                         │             │
│  ┌────────▼───────────────────────▼─────────────────────────▼──────────┐  │
│  │                    Supabase Edge Functions (Deno)                   │  │
│  │  - auth-login (PIN/badge + device + 5-attempt lockout)              │  │
│  │  - shift-start / shift-close (geofence, HMAC barcode, timesheet)    │  │
│  │  - medication-witness (second-person PIN verification)              │  │
│  │  - report-generator (Daily Brief, PDF/DOCX/XLSX background jobs)    │  │
│  │  - gdpr-export (Subject Access Request export & redaction)          │  │
│  └────────────────────────────────┬────────────────────────────────────┘  │
│                                   │                                       │
│  ┌────────────────────────────────▼────────────────────────────────────┐  │
│  │                  PostgreSQL + Row-Level Security                    │  │
│  │  - Multi-org & building-scoped tables (UUID PKs)                    │  │
│  │  - Transactional RPCs (approvals, money ledger, shift state)        │  │
│  │  - Immutable append-only audit_logs (BEFORE UPDATE/DELETE trigger)  │  │
│  │  - pg_cron / scheduled jobs for daily briefs & retention archiving  │  │
│  └─────────────────────────────────────────────────────────────────────┘  │
└───────────────────────────────────────────────────────────────────────────┘
```

## 2. Frontend Architecture

### 2.1 Directory Structure
```
src/
├── main.tsx                 # App entry, QueryClientProvider, AuthProvider
├── App.tsx                  # Lazy-loaded routes & Role/Device/Building guards
├── lib/
│   ├── supabase.ts          # Typed Supabase client (anon key only)
│   ├── offlineStore.ts      # Web Crypto AES-GCM encrypted IndexedDB draft/sync queue
│   ├── permissions.ts       # Client-side permission helpers (mirrors DB RBAC)
│   ├── deviceDetect.ts      # Tablet vs Desktop vs Phone enforcement
│   └── formatters.ts        # UK dates (Europe/London), currency (£), durations
├── hooks/
│   ├── useAuth.ts           # Session, user profile, role, buildings, device token
│   ├── useInactivityLogout.ts # 5m idle / 4m warning / form-edit pause
│   ├── useDraft.ts          # 10s server + encrypted local draft autosave
│   ├── useRealtime.ts       # Scoped Supabase Realtime subscriptions
│   └── useOfflineSync.ts    # Network detection, queue replay, conflict UI
├── components/
│   ├── ui/                  # shadcn/ui primitives (48px+ touch targets)
│   ├── layout/              # AppShell, SideMenu, TopBar, LeftRail, NotificationBell
│   ├── shift/               # ShiftClockPanel, BarcodeScanner, EndOfShiftChecks, HandoverGate
│   └── shared/              # DataTable, StatusBadge, WitnessModal, FileUpload, VoiceInput
├── features/                # Domain-grouped pages & hooks
│   ├── auth/                # SignIn, BuildingSelector, DeviceRegistration
│   ├── dashboard/           # Role-based dashboards (SW, TL, Mgr, HR, Ops, CEO)
│   ├── service-users/       # Directory, Profile Tabs, Events, Appointments
│   ├── daily-notes/         # List, DayView, AddEntryModal, Templates
│   ├── medication/          # Tasks, Live eMAR, PRN, Store, History, Alerts
│   ├── handover/            # Handover list, detail, acknowledgement
│   ├── money/               # Money App, Money Accounts, Reconciliation
│   ├── governance/          # Incidents (+Patterns), Complaints, Temperatures, Safeguarding, Audit
│   ├── workforce/           # Staff Directory, MyDetails, Rotas, Shifts, Leave, Cash, Timesheets
│   ├── intelligence/        # Daily Brief, Weekly/Monthly/Yearly Summaries, Exports
│   ├── messages/            # Internal Messaging with SU-name warning
│   └── admin/               # Buildings, Devices, Roles/Permissions, Fallback Auth, Settings
└── types/
    └── database.types.ts    # Generated Supabase TypeScript types
```

### 2.2 State Management & Data Fetching
- **TanStack Query**: Server state caching, optimistic UI where safe (never for medication/approvals), automatic invalidation on Supabase Realtime events.
- **React Hook Form + Zod**: Schema-validated forms with explicit no-default rules and accessible inline error messages.
- **Device Mode Enforcement**:
  - Viewport/User-Agent detection + registered `device_id` token.
  - Phone viewports (`< 768px` without tablet registration) restrict care data entry and display read-only management summaries for Manager+ roles only.

## 3. Backend & Security Boundaries

1. **Zero Service-Role Exposure**: The browser only ever holds the Supabase `anon` key and the user's short-lived JWT.
2. **Server-Authoritative Rules**:
   - **Geofence & Barcode**: Validated inside Edge Functions (`shift-start`, `shift-close`) using server time (`Europe/London`) and Haversine formula with 25m max accuracy allowance.
   - **Witness Verification**: `medication-witness` Edge Function verifies the second staff member's PIN/badge against `auth` / `profiles` without exposing their credentials or switching the active session.
   - **Financial Ledger**: Account balances and dual-authorisation rules are enforced via PostgreSQL `SECURITY DEFINER` RPCs inside serializable transactions.
   - **Audit Trail**: Populated via database triggers on critical tables and explicit RPC calls for sensitive reads/exports. `audit_logs` blocks all `UPDATE` and `DELETE` operations at the database trigger level.

## 4. Real-Time & Offline Strategy

- **Supabase Realtime**: Channels are scoped by `organisation_id` and `building_id`. Users only receive events for buildings they are authorised to access, and payloads exclude sensitive clinical free-text (carrying IDs/counts so clients refetch through RLS-protected queries).
- **Offline Capability (Authorised Tablets Only)**:
  - Unsent drafts and queued daily-note/temperature entries are encrypted in IndexedDB using a session-derived Web Crypto AES-GCM key.
  - Cleared immediately upon server confirmation or logout (except server-side drafts).
  - Medication administration, financial approvals, and shift closures **cannot** be completed offline and require live server validation.
