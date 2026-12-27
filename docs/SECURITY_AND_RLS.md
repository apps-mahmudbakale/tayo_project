# CareHub Pro — Security & Row-Level Security (RLS) Architecture

## 1. Core Security Principles

1. **Zero Client Trust**: Navigation hiding is UX only. Every table has RLS enabled (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`) and `FORCE ROW LEVEL SECURITY` where applicable.
2. **No Service-Role Key in Browser**: The frontend only uses the public `anon` key and authenticated user JWTs.
3. **Trusted Server Execution**: Privileged operations (PIN/badge login with lockout, Haversine geofence + HMAC barcode verification, second-person witness PIN check, financial ledger posting, dual-approval, timesheet generation, GDPR exports) run in **Supabase Edge Functions** or `SECURITY DEFINER` PostgreSQL RPCs with strict search paths (`SET search_path = public`).

## 2. Helper Functions for RLS Policies

```sql
-- Returns the current authenticated user's profile role
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT role_id FROM profiles WHERE id = auth.uid() AND active = true;
$$;

-- Returns the current user's organisation_id
CREATE OR REPLACE FUNCTION public.current_org_id()
RETURNS UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT organisation_id FROM profiles WHERE id = auth.uid() AND active = true;
$$;

-- Checks if user has access to a specific building (org-wide roles or user_buildings)
CREATE OR REPLACE FUNCTION public.has_building_access(target_building_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles p
    WHERE p.id = auth.uid() AND p.active = true
      AND (
        p.role_id IN ('hr', 'deputy_hr', 'head_of_operations', 'ceo', 'admin')
        OR EXISTS (
          SELECT 1 FROM user_buildings ub
          WHERE ub.user_id = p.id AND ub.building_id = target_building_id
        )
      )
  );
$$;

-- Checks granular permission from role_permissions
CREATE OR REPLACE FUNCTION public.has_permission(perm_id TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles p
    JOIN role_permissions rp ON rp.role_id = p.role_id
    WHERE p.id = auth.uid() AND p.active = true AND rp.permission_id = perm_id
  );
$$;
```

## 3. Enforcement Rules by Domain

| Protection | Mechanism |
|---|---|
| **Organisation Isolation** | Every `SELECT`/`INSERT`/`UPDATE` policy requires `organisation_id = current_org_id()`. |
| **Building Isolation** | Building-scoped tables require `has_building_access(building_id)`. |
| **Self-Approval Prevention** | `financial_approvals`, `leave_requests`, and `cash_requests` policies/RPCs enforce `approver_id != recorded_by` / `decided_by != user_id`. |
| **Immutable Audit Trail** | `audit_logs` has `BEFORE UPDATE OR DELETE` trigger raising an exception (`audit_log is append-only`), plus RLS `INSERT` only via `SECURITY DEFINER` audit function and `SELECT` restricted to Manager+ / Admin. |
| **No Silent Complaint / Note Deletion** | `DELETE` policies are omitted (default deny) on `daily_notes`, `daily_note_entries`, `complaints`, `incidents`, `medication_administrations`, `financial_transactions`, `timesheets`. |
| **Data Minimisation** | `hr` and `deputy_hr` are denied `SELECT` on clinical care tables (`daily_notes`, `medication_administrations`, `care_profiles`). |
| **Storage Bucket Policies** | Private Supabase Storage buckets (`care-documents`, `receipts`, `incident-photos`, `exports`) use signed URLs and folder prefixes `<organisation_id>/<building_id>/...` validated by storage RLS. |
