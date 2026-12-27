-- 004: Medication Management (Catalog, Protocols, Schedules, Tasks, eMAR/PRN Administrations, Witnesses, Stock)

CREATE TABLE public.medications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  generic_name TEXT,
  form TEXT NOT NULL,
  strength TEXT NOT NULL,
  is_controlled_drug BOOLEAN NOT NULL DEFAULT false,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.medication_protocols (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  building_id UUID NOT NULL REFERENCES public.buildings(id) ON DELETE RESTRICT,
  service_user_id UUID NOT NULL REFERENCES public.service_users(id) ON DELETE RESTRICT,
  medication_id UUID NOT NULL REFERENCES public.medications(id) ON DELETE RESTRICT,
  schedule_type TEXT NOT NULL CHECK (schedule_type IN ('regular', 'prn')),
  dose TEXT NOT NULL,
  route TEXT NOT NULL DEFAULT 'Oral',
  instructions TEXT,
  max_dose_24h NUMERIC(10,2),
  min_interval_hours NUMERIC(5,2),
  prescriber_name TEXT NOT NULL,
  protocol_date DATE NOT NULL DEFAULT CURRENT_DATE,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.medication_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  protocol_id UUID NOT NULL REFERENCES public.medication_protocols(id) ON DELETE CASCADE,
  planned_time TIME NOT NULL,
  days_of_week INTEGER[] NOT NULL DEFAULT '{0,1,2,3,4,5,6}',
  support_required TEXT NOT NULL DEFAULT 'One staff member',
  active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE public.medication_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  building_id UUID NOT NULL REFERENCES public.buildings(id) ON DELETE RESTRICT,
  service_user_id UUID NOT NULL REFERENCES public.service_users(id) ON DELETE RESTRICT,
  protocol_id UUID NOT NULL REFERENCES public.medication_protocols(id) ON DELETE RESTRICT,
  schedule_id UUID REFERENCES public.medication_schedules(id) ON DELETE SET NULL,
  due_date DATE NOT NULL,
  planned_time TIME NOT NULL,
  status TEXT NOT NULL DEFAULT 'due' CHECK (status IN ('due', 'given', 'refused', 'not_given')),
  is_controlled BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (schedule_id, due_date, planned_time)
);

CREATE TABLE public.medication_administrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  building_id UUID NOT NULL REFERENCES public.buildings(id) ON DELETE RESTRICT,
  task_id UUID REFERENCES public.medication_tasks(id) ON DELETE RESTRICT,
  protocol_id UUID NOT NULL REFERENCES public.medication_protocols(id) ON DELETE RESTRICT,
  service_user_id UUID NOT NULL REFERENCES public.service_users(id) ON DELETE RESTRICT,
  shift_id UUID NOT NULL REFERENCES public.shifts(id) ON DELETE RESTRICT,
  outcome TEXT NOT NULL CHECK (outcome IN ('given', 'refused', 'not_given')),
  dose_given TEXT NOT NULL,
  reason TEXT,
  prn_reason TEXT,
  prn_effect TEXT,
  administered_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  administered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  incident_id UUID
);

CREATE TABLE public.medication_witnesses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  administration_id UUID NOT NULL UNIQUE REFERENCES public.medication_administrations(id) ON DELETE RESTRICT,
  witness_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  verification_method TEXT NOT NULL DEFAULT 'pin' CHECK (verification_method IN ('pin', 'badge'))
);

CREATE TABLE public.medication_stock (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  building_id UUID NOT NULL REFERENCES public.buildings(id) ON DELETE RESTRICT,
  medication_id UUID NOT NULL REFERENCES public.medications(id) ON DELETE RESTRICT,
  service_user_id UUID REFERENCES public.service_users(id) ON DELETE SET NULL,
  batch_number TEXT,
  quantity NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  unit TEXT NOT NULL DEFAULT 'tablets',
  expiry_date DATE NOT NULL,
  reorder_level NUMERIC(10,2) NOT NULL DEFAULT 10 CHECK (reorder_level >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.medication_stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stock_id UUID NOT NULL REFERENCES public.medication_stock(id) ON DELETE RESTRICT,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('receipt', 'administration', 'disposal', 'adjustment')),
  quantity_delta NUMERIC(10,2) NOT NULL,
  reason TEXT,
  performed_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  witness_id UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_med_tasks_building_date ON public.medication_tasks(building_id, due_date, status);
CREATE INDEX idx_med_admin_su ON public.medication_administrations(service_user_id, administered_at DESC);
CREATE INDEX idx_med_stock_building ON public.medication_stock(building_id, expiry_date);
