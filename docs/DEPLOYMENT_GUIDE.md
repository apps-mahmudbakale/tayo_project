# CareHub Pro — Deployment & Operations Guide

## 1. Environments
- **Development**: Local Supabase (`supabase start`) + Vite dev server, with `VITE_DEV_BYPASS_GEOFENCE` / `DEV_BYPASS_BARCODE` strictly scoped to local dev only.
- **Staging**: UK-region Supabase project with synthetic/anonymised data only.
- **Production**: UK-region Supabase project (`eu-west-2` London), TLS 1.2+ enforced, `DEV_BYPASS_*` disabled.

## 2. Recovery & Backup Targets
- **RTO (Recovery Time Objective)**: 4 hours.
- **RPO (Recovery Point Objective)**: 24 hours.
- Daily encrypted PostgreSQL backups retained for at least 35 days; quarterly restore drills documented.

## 3. Pre-Go-Live Technical Checklist
1. Apply all versioned migrations via `supabase db push` (never edit production tables manually).
2. Deploy Edge Functions (`supabase functions deploy`) with production secrets (`SUPABASE_SERVICE_ROLE_KEY` server-side only).
3. Configure real building GPS coordinates, geofence radii, and rotate `barcode_secret` per building.
4. Register physical company tablets (`devices` table) and remove all demo/seed accounts.
5. Configure `Europe/London` timezone for all server-side date/late-entry/timesheet calculations.
6. Verify WCAG 2.1 AA, pen-test findings, and offline paper-record contingency procedures.
