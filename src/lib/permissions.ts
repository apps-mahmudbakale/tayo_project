import type { RoleId } from '@/types/domain';

export const ALL_ROLES: RoleId[] = [
  'support_worker',
  'team_lead',
  'manager',
  'hr',
  'deputy_hr',
  'head_of_operations',
  'ceo',
  'admin',
];

export const CARE_ROLES: RoleId[] = [
  'support_worker',
  'team_lead',
  'manager',
  'head_of_operations',
  'ceo',
];

export const TEAM_ROLES: RoleId[] = ['team_lead', 'manager', 'head_of_operations', 'ceo'];
export const MANAGER_ROLES: RoleId[] = ['manager', 'head_of_operations', 'ceo', 'admin'];
export const MANAGER_HR_ROLES: RoleId[] = [
  'manager',
  'hr',
  'deputy_hr',
  'head_of_operations',
  'ceo',
];
export const ORG_WIDE_ROLES: RoleId[] = ['hr', 'deputy_hr', 'head_of_operations', 'ceo', 'admin'];

export interface NavItem {
  id: string;
  label: string;
  path: string;
  roles: RoleId[];
}

export interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'service-users',
    label: 'Service Users',
    items: [
      { id: 'service-users', label: 'Service Users', path: '/service-users', roles: ALL_ROLES },
      {
        id: 'su-events',
        label: 'Service User Events',
        path: '/service-users/events',
        roles: CARE_ROLES,
      },
      { id: 'med-tasks', label: 'Medication Tasks', path: '/medication/tasks', roles: CARE_ROLES },
      { id: 'prn', label: 'PRN Medication', path: '/medication/prn', roles: CARE_ROLES },
      { id: 'emar', label: 'Live eMAR Chart', path: '/medication/emar', roles: CARE_ROLES },
    ],
  },
  {
    id: 'shared',
    label: 'Shared',
    items: [
      { id: 'handover', label: 'Handover', path: '/handover', roles: ALL_ROLES },
      {
        id: 'money-app',
        label: 'Money Management – App',
        path: '/money/app',
        roles: CARE_ROLES,
      },
      {
        id: 'money-accounts',
        label: 'Money Management – Accounts',
        path: '/money/accounts',
        roles: MANAGER_HR_ROLES,
      },
      { id: 'med-store', label: 'Medication Store', path: '/medication/store', roles: TEAM_ROLES },
    ],
  },
  {
    id: 'general-logs',
    label: 'General Logs',
    items: [
      { id: 'complaints', label: 'Complaints Log', path: '/logs/complaints', roles: ALL_ROLES },
      { id: 'incidents', label: 'Incident Log', path: '/logs/incidents', roles: ALL_ROLES },
      {
        id: 'temperatures',
        label: 'Fridge / Freezer Temperature Logs',
        path: '/logs/temperatures',
        roles: CARE_ROLES,
      },
      {
        id: 'audit',
        label: 'Audit History',
        path: '/logs/audit',
        roles: ['manager', 'hr', 'deputy_hr', 'head_of_operations', 'ceo', 'admin'],
      },
    ],
  },
  {
    id: 'staff-profile',
    label: 'Staff Profile',
    items: [
      { id: 'me', label: 'My Details', path: '/me', roles: ALL_ROLES },
      { id: 'staff-dir', label: 'Staff Directory', path: '/staff/directory', roles: MANAGER_HR_ROLES },
      { id: 'rotas', label: 'Rotas', path: '/rotas', roles: ALL_ROLES },
      { id: 'staff-events', label: 'Staff Events', path: '/staff/events', roles: ALL_ROLES },
      { id: 'leave', label: 'Leave Requests', path: '/staff/leave', roles: ALL_ROLES },
      { id: 'cash', label: 'Cash Requests', path: '/staff/cash', roles: ALL_ROLES },
      { id: 'timesheets', label: 'Timesheets', path: '/staff/timesheets', roles: ALL_ROLES },
    ],
  },
  {
    id: 'management',
    label: 'Management & Admin',
    items: [
      {
        id: 'intelligence',
        label: 'Daily Brief & Reports',
        path: '/intelligence',
        roles: TEAM_ROLES,
      },
      {
        id: 'admin-buildings',
        label: 'Buildings & Devices',
        path: '/admin/buildings',
        roles: ['manager', 'head_of_operations', 'admin'],
      },
    ],
  },
];

export function navForRole(role: RoleId): NavGroup[] {
  return NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => item.roles.includes(role)),
  })).filter((group) => group.items.length > 0);
}

export function canPerform(role: RoleId, action: string): boolean {
  const matrix: Record<string, RoleId[]> = {
    'daily_notes.review': ['team_lead', 'manager', 'head_of_operations'],
    'daily_notes.void': ['manager', 'head_of_operations'],
    'shifts.override': ['manager', 'head_of_operations', 'admin'],
    'finance.approve': MANAGER_HR_ROLES,
    'service_users.create': ['manager', 'head_of_operations', 'admin'],
    'admin.config': ['manager', 'head_of_operations', 'admin'],
    'intelligence.view': [...TEAM_ROLES, 'hr', 'deputy_hr'],
  };
  return (matrix[action] || []).includes(role);
}
