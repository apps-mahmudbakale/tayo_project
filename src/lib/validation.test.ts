import { describe, expect, it } from 'vitest';
import { checkGeofence, hasTimeOverlap, hoursBetween, validateDailyEntry } from './validation';

describe('hoursBetween', () => {
  it('calculates hours to two decimal places', () => {
    expect(hoursBetween('08:00', '08:30')).toBe(0.5);
    expect(hoursBetween('09:15', '10:30')).toBe(1.25);
    expect(hoursBetween('10:00', '09:00')).toBeNull();
  });
});

describe('validateDailyEntry', () => {
  const validBase = {
    activityTypeId: 'act-1',
    activityTypeName: 'Community Access',
    startTime: '09:00',
    endTime: '10:00',
    activityText: 'Supported resident to local park and cafe.',
    outcomeText: 'Resident enjoyed the walk and was relaxed.',
    concerns: 'No concern',
    incidentFormCompleted: 'Not Applicable',
    followUp: 'None',
    managerNotified: 'Not Applicable',
    actionNotes: '',
  };

  it('passes a complete non-medication entry', () => {
    expect(validateDailyEntry(validBase)).toEqual([]);
  });

  it('rejects medication activity type in daily notes', () => {
    const errors = validateDailyEntry({ ...validBase, activityTypeName: 'Medication' });
    expect(errors.some((e) => e.includes('Medication cannot be recorded'))).toBe(true);
  });

  it('rejects missing defaults and requires manager notification + action notes on concerns', () => {
    const errors = validateDailyEntry({
      ...validBase,
      concerns: 'High concern',
      incidentFormCompleted: 'No',
      managerNotified: 'Not Applicable',
      actionNotes: '',
    });
    expect(errors.length).toBeGreaterThanOrEqual(3);
  });
});

describe('hasTimeOverlap', () => {
  it('detects overlapping non-voided entries', () => {
    const existing = [
      { start_time: '09:00:00', end_time: '10:00:00', voided: false },
      { start_time: '11:00:00', end_time: '12:00:00', voided: true },
    ];
    expect(hasTimeOverlap('09:30', '10:30', existing)).toBe(true);
    expect(hasTimeOverlap('11:15', '11:45', existing)).toBe(false);
  });
});

describe('checkGeofence', () => {
  const building = { geo_lat: 51.5074, geo_lng: -0.1278, geo_radius_m: 60, accuracy_tolerance_m: 25 };

  it('accepts a point inside the radius and rejects one outside', () => {
    expect(checkGeofence(building, { lat: 51.5074, lng: -0.1278, accuracyM: 10 }).inside).toBe(true);
    expect(checkGeofence(building, { lat: 51.52, lng: -0.1, accuracyM: 10 }).inside).toBe(false);
  });
});
