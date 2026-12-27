export type RoleId =
  | 'support_worker'
  | 'team_lead'
  | 'manager'
  | 'hr'
  | 'deputy_hr'
  | 'head_of_operations'
  | 'ceo'
  | 'admin';

export type PermissionAction =
  | 'view'
  | 'create'
  | 'update'
  | 'approve'
  | 'reject'
  | 'review'
  | 'export'
  | 'override'
  | 'manage_config';

export type ShiftStatus = 'active' | 'checks_pending' | 'handover_pending' | 'closed';

export interface UserProfile {
  id: string;
  organisation_id: string;
  username: string;
  full_name: string;
  email?: string | null;
  phone?: string | null;
  emergency_contact?: Record<string, string>;
  role_id: RoleId;
  active: boolean;
}

export interface Building {
  id: string;
  organisation_id: string;
  name: string;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  geo_lat: number;
  geo_lng: number;
  geo_radius_m: number;
  accuracy_tolerance_m: number;
  active: boolean;
}

export interface RegisteredDevice {
  id: string;
  organisation_id: string;
  building_id: string;
  device_code: string;
  label: string;
  kind: 'company_tablet' | 'fallback_personal' | 'manager_laptop';
  active: boolean;
  last_seen_at?: string | null;
  last_sync_at?: string | null;
}

export interface Shift {
  id: string;
  organisation_id: string;
  building_id: string;
  user_id: string;
  device_id?: string | null;
  status: ShiftStatus;
  clocked_in_at: string;
  clocked_out_at?: string | null;
  is_fallback_device: boolean;
  override_by?: string | null;
  override_reason?: string | null;
  profiles?: { full_name: string };
}

export interface ServiceUser {
  id: string;
  organisation_id: string;
  building_id: string;
  full_name: string;
  preferred_name?: string | null;
  date_of_birth?: string | null;
  nhs_number?: string | null;
  room_number?: string | null;
  admission_date: string;
  discharge_date?: string | null;
  key_worker_id?: string | null;
  status: 'active' | 'hospital' | 'discharged' | 'respite';
  allergies?: string | null;
  dietary_needs?: string | null;
  profiles?: { full_name: string } | null;
}

export interface DailyNoteEntry {
  id: string;
  day_note_id: string;
  shift_id: string;
  recorded_by: string;
  activity_type_id: string;
  appointment_id?: string | null;
  start_time: string;
  end_time: string;
  hours: number;
  activity_text: string;
  outcome_text: string;
  concerns: string;
  incident_form_completed: string;
  follow_up: string;
  manager_notified: string;
  action_notes?: string | null;
  overlap_reason?: string | null;
  is_late_entry: boolean;
  recorded_at: string;
  edited_at?: string | null;
  edited_by?: string | null;
  edit_reason?: string | null;
  voided: boolean;
  void_reason?: string | null;
  profiles?: { full_name: string };
  activity_types?: { name: string };
}
