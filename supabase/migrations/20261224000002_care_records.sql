-- 002: Care Records (Service Users, Care Profiles, Daily Notes, Events, Appointments, Documents)

CREATE TABLE public.service_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  building_id UUID NOT NULL REFERENCES public.buildings(id) ON DELETE RESTRICT,
  full_name TEXT NOT NULL,
  preferred_name TEXT,
  date_of_birth DATE,
  nhs_number TEXT,
  room_number TEXT,
  admission_date DATE NOT NULL DEFAULT CURRENT_DATE,
  discharge_date DATE,
  key_worker_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'hospital', 'discharged', 'respite')),
  allergies TEXT,
  dietary_needs TEXT,
  gp_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_service_users_updated_at
  BEFORE UPDATE ON public.service_users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.service_user_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_user_id UUID NOT NULL REFERENCES public.service_users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  relationship TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  is_next_of_kin BOOLEAN NOT NULL DEFAULT false,
  is_emergency BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.care_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_user_id UUID NOT NULL UNIQUE REFERENCES public.service_users(id) ON DELETE CASCADE,
  mobility_needs TEXT,
  communication_needs TEXT,
  mental_capacity_notes TEXT,
  risk_summary TEXT,
  support_plan_summary TEXT,
  last_reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.activity_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  building_id UUID REFERENCES public.buildings(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  requires_appointment_link BOOLEAN NOT NULL DEFAULT false,
  active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (lower(trim(name)) <> 'medication')
);

CREATE TABLE public.activity_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  building_id UUID REFERENCES public.buildings(id) ON DELETE CASCADE,
  activity_type_id UUID REFERENCES public.activity_types(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  suggested_text TEXT NOT NULL,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.daily_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  building_id UUID NOT NULL REFERENCES public.buildings(id) ON DELETE RESTRICT,
  service_user_id UUID NOT NULL REFERENCES public.service_users(id) ON DELETE RESTRICT,
  note_date DATE NOT NULL,
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  review_comment TEXT,
  voided BOOLEAN NOT NULL DEFAULT false,
  void_reason TEXT,
  voided_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  voided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (service_user_id, note_date)
);

CREATE TRIGGER trg_daily_notes_updated_at
  BEFORE UPDATE ON public.daily_notes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  building_id UUID NOT NULL REFERENCES public.buildings(id) ON DELETE RESTRICT,
  service_user_id UUID NOT NULL REFERENCES public.service_users(id) ON DELETE RESTRICT,
  title TEXT NOT NULL,
  location TEXT,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ,
  assigned_staff_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'attended', 'missed', 'cancelled')),
  outcome_notes TEXT,
  reminder_sent BOOLEAN NOT NULL DEFAULT false,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_appointments_updated_at
  BEFORE UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.daily_note_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  day_note_id UUID NOT NULL REFERENCES public.daily_notes(id) ON DELETE RESTRICT,
  organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  building_id UUID NOT NULL REFERENCES public.buildings(id) ON DELETE RESTRICT,
  shift_id UUID NOT NULL,
  recorded_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  activity_type_id UUID NOT NULL REFERENCES public.activity_types(id) ON DELETE RESTRICT,
  appointment_id UUID REFERENCES public.appointments(id) ON DELETE SET NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  hours NUMERIC(6,2) NOT NULL CHECK (hours > 0),
  activity_text TEXT NOT NULL CHECK (length(trim(activity_text)) >= 10),
  outcome_text TEXT NOT NULL CHECK (length(trim(outcome_text)) >= 10),
  concerns TEXT NOT NULL,
  incident_form_completed TEXT NOT NULL,
  follow_up TEXT NOT NULL,
  manager_notified TEXT NOT NULL,
  action_notes TEXT,
  overlap_reason TEXT,
  is_late_entry BOOLEAN NOT NULL DEFAULT false,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  edited_at TIMESTAMPTZ,
  edited_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  edit_reason TEXT,
  voided BOOLEAN NOT NULL DEFAULT false,
  void_reason TEXT,
  voided_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  voided_at TIMESTAMPTZ,
  CHECK (end_time > start_time)
);

CREATE TABLE public.service_user_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  building_id UUID NOT NULL REFERENCES public.buildings(id) ON DELETE RESTRICT,
  service_user_id UUID NOT NULL REFERENCES public.service_users(id) ON DELETE RESTRICT,
  event_type TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  summary TEXT NOT NULL,
  related_record_type TEXT,
  related_record_id UUID,
  recorded_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  building_id UUID NOT NULL REFERENCES public.buildings(id) ON DELETE RESTRICT,
  entity_type TEXT NOT NULL,
  entity_id UUID NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size BIGINT NOT NULL CHECK (file_size > 0),
  storage_path TEXT NOT NULL,
  uploaded_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_service_users_building ON public.service_users(building_id, status);
CREATE INDEX idx_daily_notes_building_date ON public.daily_notes(building_id, note_date);
CREATE INDEX idx_daily_note_entries_note ON public.daily_note_entries(day_note_id, start_time);
CREATE INDEX idx_appointments_building_time ON public.appointments(building_id, starts_at);
CREATE INDEX idx_documents_entity ON public.documents(entity_type, entity_id);
