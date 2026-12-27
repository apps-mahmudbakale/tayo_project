-- Development Seed Data (Strictly synthetic placeholder data — NO real care data)

INSERT INTO public.roles (id, label, description, hierarchy_level) VALUES
  ('support_worker', 'Support Worker', 'Frontline care recording, medication, incidents, handovers', 1),
  ('team_lead', 'Team Lead', 'Shift oversight, rotas, medication store, witness checks', 2),
  ('manager', 'Building Manager', 'Building operations, approvals, overrides, note review & voiding', 3),
  ('hr', 'HR', 'Cross-building staff records, leave, timesheets, accounts', 4),
  ('deputy_hr', 'Deputy HR', 'Operational HR support, leave, timesheet review', 4),
  ('head_of_operations', 'Head of Operations', 'All-building operational control room and compliance', 5),
  ('ceo', 'CEO', 'Organisation-wide executive summaries and performance', 6),
  ('admin', 'System Administrator', 'System configuration, buildings, devices, roles, security', 7)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.permissions (id, module, action, description) VALUES
  ('service_users.view', 'service_users', 'view', 'View service user directory and profiles'),
  ('service_users.create', 'service_users', 'create', 'Admit new service users'),
  ('service_users.update', 'service_users', 'update', 'Update service user profiles'),
  ('daily_notes.view', 'daily_notes', 'view', 'View daily notes and entries'),
  ('daily_notes.create', 'daily_notes', 'create', 'Add daily note entries during active shift'),
  ('daily_notes.update', 'daily_notes', 'update', 'Edit daily note entries'),
  ('daily_notes.review', 'daily_notes', 'review', 'Mark daily notes as reviewed'),
  ('daily_notes.export', 'daily_notes', 'export', 'Export daily notes'),
  ('shifts.override', 'shifts', 'override', 'Emergency override of end-of-shift checks'),
  ('medication.view', 'medication', 'view', 'View medication tasks, eMAR and PRN'),
  ('medication.create', 'medication', 'create', 'Record medication administration'),
  ('medication.manage_config', 'medication', 'manage_config', 'Manage medication store and protocols'),
  ('finance.view', 'finance', 'view', 'View financial transactions and accounts'),
  ('finance.create', 'finance', 'create', 'Create money app transactions'),
  ('finance.approve', 'finance', 'approve', 'Approve financial transactions'),
  ('finance.reject', 'finance', 'reject', 'Reject financial transactions'),
  ('finance.export', 'finance', 'export', 'Export financial ledgers'),
  ('governance.view', 'governance', 'view', 'View incidents, complaints and temperature logs'),
  ('governance.create', 'governance', 'create', 'Log incidents, complaints and temperatures'),
  ('governance.update', 'governance', 'update', 'Investigate and update incidents/complaints'),
  ('workforce.approve', 'workforce', 'approve', 'Approve leave, cash requests and timesheets'),
  ('admin.manage_config', 'admin', 'manage_config', 'Manage buildings, devices and system settings')
ON CONFLICT (id) DO NOTHING;

-- Grant baseline permissions
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT 'admin', id FROM public.permissions
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT 'manager', id FROM public.permissions WHERE id <> 'admin.manage_config'
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id) VALUES
  ('support_worker', 'service_users.view'),
  ('support_worker', 'daily_notes.view'),
  ('support_worker', 'daily_notes.create'),
  ('support_worker', 'medication.view'),
  ('support_worker', 'medication.create'),
  ('support_worker', 'finance.view'),
  ('support_worker', 'finance.create'),
  ('support_worker', 'governance.view'),
  ('support_worker', 'governance.create'),
  ('team_lead', 'service_users.view'),
  ('team_lead', 'service_users.update'),
  ('team_lead', 'daily_notes.view'),
  ('team_lead', 'daily_notes.create'),
  ('team_lead', 'daily_notes.review'),
  ('team_lead', 'medication.view'),
  ('team_lead', 'medication.create'),
  ('team_lead', 'medication.manage_config'),
  ('team_lead', 'finance.view'),
  ('team_lead', 'finance.create'),
  ('team_lead', 'governance.view'),
  ('team_lead', 'governance.create'),
  ('team_lead', 'governance.update')
ON CONFLICT DO NOTHING;

-- Demo Organisation & Buildings
DO $$
DECLARE
  v_org_id UUID := '11111111-1111-1111-1111-111111111111';
  v_gb_id  UUID := '22222222-2222-2222-2222-222222222222';
  v_cr_id  UUID := '33333333-3333-3333-3333-333333333333';
BEGIN
  INSERT INTO public.organisations (id, name, slug, settings)
  VALUES (v_org_id, 'CareHub Demo Care Group', 'carehub-demo', '{"receipt_required_over_gbp": 10, "dual_approval_over_gbp": 50, "inactivity_logout_minutes": 5}'::jsonb)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.buildings (id, organisation_id, name, address, phone, geo_lat, geo_lng, geo_radius_m, barcode_secret)
  VALUES
    (v_gb_id, v_org_id, 'Greenbanks', '12 Greenbanks Way, London (Demo)', '020 7946 0101', 51.5074, -0.1278, 60, encode(gen_random_bytes(32), 'hex')),
    (v_cr_id, v_org_id, 'Carrington Road', '44 Carrington Road, London (Demo)', '020 7946 0202', 51.5200, -0.1000, 60, encode(gen_random_bytes(32), 'hex'))
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.devices (organisation_id, building_id, device_code, label, kind)
  VALUES
    (v_org_id, v_gb_id, 'TABLET-GB-01', 'Greenbanks Main Tablet', 'company_tablet'),
    (v_org_id, v_cr_id, 'TABLET-CR-01', 'Carrington Road Main Tablet', 'company_tablet')
  ON CONFLICT (device_code) DO NOTHING;

  -- Activity types (Medication intentionally excluded)
  INSERT INTO public.activity_types (organisation_id, name, requires_appointment_link, sort_order)
  VALUES
    (v_org_id, 'Appointment', true, 1),
    (v_org_id, 'Community Access', false, 2),
    (v_org_id, 'Education/Skills', false, 3),
    (v_org_id, 'Emotional Support', false, 4),
    (v_org_id, 'Family Contact', false, 5),
    (v_org_id, 'Personal Care', false, 6),
    (v_org_id, 'Other', false, 7)
  ON CONFLICT DO NOTHING;

  -- Check templates
  INSERT INTO public.check_templates (organisation_id, building_id, check_type, label, requires_numeric_value, mandatory, sort_order)
  VALUES
    (v_org_id, v_gb_id, 'cash', 'Petty Cash Count (£)', true, true, 1),
    (v_org_id, v_gb_id, 'medication_stock', 'Medication Stock Count', true, true, 2),
    (v_org_id, v_gb_id, 'keys_fire', 'Keys & Fire Door Check', false, true, 3),
    (v_org_id, v_cr_id, 'cash', 'Petty Cash Count (£)', true, true, 1),
    (v_org_id, v_cr_id, 'medication_stock', 'Medication Stock Count', true, true, 2),
    (v_org_id, v_cr_id, 'keys_fire', 'Keys & Fire Door Check', false, true, 3)
  ON CONFLICT DO NOTHING;

  -- Temperature units
  INSERT INTO public.temperature_units (organisation_id, building_id, name, unit_type, min_temp_c, max_temp_c)
  VALUES
    (v_org_id, v_gb_id, 'Medication Fridge 1', 'fridge', 2.0, 8.0),
    (v_org_id, v_gb_id, 'Kitchen Freezer 1', 'freezer', -30.0, -18.0),
    (v_org_id, v_cr_id, 'Medication Fridge 1', 'fridge', 2.0, 8.0)
  ON CONFLICT DO NOTHING;

  -- Demo Staff Users (auth.users + profiles + user_buildings)
  -- staff1 / PIN: 1111 (Support Worker at Greenbanks)
  -- manager1 / PIN: 1234 (Manager at Greenbanks & Carrington Road)
  INSERT INTO auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  VALUES
    (
      '44444444-4444-4444-4444-444444444441',
      '00000000-0000-0000-0000-000000000000',
      'authenticated', 'authenticated',
      'staff1@carehub.internal',
      crypt('1111', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()
    ),
    (
      '44444444-4444-4444-4444-444444444442',
      '00000000-0000-0000-0000-000000000000',
      'authenticated', 'authenticated',
      'manager1@carehub.internal',
      crypt('1234', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()
    )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.profiles (id, organisation_id, username, full_name, email, role_id, pin_hash, badge_code)
  VALUES
    ('44444444-4444-4444-4444-444444444441', v_org_id, 'staff1', 'Support Worker One', 'staff1@carehub.internal', 'support_worker', crypt('1111', gen_salt('bf')), 'BADGE-SW-01'),
    ('44444444-4444-4444-4444-444444444442', v_org_id, 'manager1', 'Manager One', 'manager1@carehub.internal', 'manager', crypt('1234', gen_salt('bf')), 'BADGE-MGR-01')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_buildings (user_id, building_id, is_primary)
  VALUES
    ('44444444-4444-4444-4444-444444444441', v_gb_id, true),
    ('44444444-4444-4444-4444-444444444442', v_gb_id, true),
    ('44444444-4444-4444-4444-444444444442', v_cr_id, false)
  ON CONFLICT DO NOTHING;

  -- Demo Service Users
  INSERT INTO public.service_users (id, organisation_id, building_id, full_name, room_number, key_worker_id, status)
  VALUES
    ('55555555-5555-5555-5555-555555555551', v_org_id, v_gb_id, 'Service User A', 'Room 1', '44444444-4444-4444-4444-444444444441', 'active'),
    ('55555555-5555-5555-5555-555555555552', v_org_id, v_gb_id, 'Service User B', 'Room 2', '44444444-4444-4444-4444-444444444441', 'active')
  ON CONFLICT (id) DO NOTHING;
END $$;
