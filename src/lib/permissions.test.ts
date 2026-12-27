import { describe, expect, it } from 'vitest';
import { canPerform, navForRole } from './permissions';

describe('Role-based navigation and permissions', () => {
  it('hides Medication Store and Money Accounts from support workers', () => {
    const items = navForRole('support_worker').flatMap((g) => g.items.map((i) => i.id));
    expect(items).toContain('service-users');
    expect(items).toContain('med-tasks');
    expect(items).not.toContain('med-store');
    expect(items).not.toContain('money-accounts');
    expect(items).not.toContain('admin-buildings');
  });

  it('hides clinical medication and daily note pages from HR', () => {
    const items = navForRole('hr').flatMap((g) => g.items.map((i) => i.id));
    expect(items).toContain('money-accounts');
    expect(items).toContain('staff-dir');
    expect(items).not.toContain('med-tasks');
    expect(items).not.toContain('emar');
  });

  it('restricts shift overrides and note voiding to managers and above', () => {
    expect(canPerform('support_worker', 'shifts.override')).toBe(false);
    expect(canPerform('manager', 'shifts.override')).toBe(true);
    expect(canPerform('team_lead', 'daily_notes.void')).toBe(false);
    expect(canPerform('manager', 'daily_notes.void')).toBe(true);
  });
});
