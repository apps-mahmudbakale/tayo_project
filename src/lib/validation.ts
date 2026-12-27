// Core domain validation rules (mirrored on the server)

const EARTH_RADIUS_M = 6371000;

export function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function distanceMetres(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(a));
}

export function checkGeofence(
  building: { geo_lat: number; geo_lng: number; geo_radius_m: number; accuracy_tolerance_m?: number },
  reading: { lat: number; lng: number; accuracyM?: number },
): { inside: boolean; distanceM: number } {
  const distanceM = distanceMetres(building.geo_lat, building.geo_lng, reading.lat, reading.lng);
  const cap = building.accuracy_tolerance_m ?? 25;
  const allowance = Math.min(Math.max(reading.accuracyM || 0, 0), cap);
  return {
    inside: distanceM <= building.geo_radius_m + allowance,
    distanceM,
  };
}

export function hoursBetween(startTime: string, endTime: string): number | null {
  if (!startTime || !endTime) return null;
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  const minutes = eh * 60 + em - (sh * 60 + sm);
  if (Number.isNaN(minutes) || minutes <= 0) return null;
  return Math.round((minutes / 60) * 100) / 100;
}

export const CONCERN_OPTIONS = [
  'No concern',
  'Low concern',
  'Medium concern',
  'High concern',
  'Safeguarding concern',
] as const;

export const INCIDENT_FORM_OPTIONS = ['Not Applicable', 'Yes', 'No'] as const;

export const FOLLOW_UP_OPTIONS = [
  'None',
  'Yes, at handover',
  'Yes, manager to review',
  'Other',
] as const;

export const MANAGER_NOTIFIED_OPTIONS = [
  'Not Applicable',
  'Yes, notified',
  'No, see Action/Notes',
] as const;

export interface DailyEntryInput {
  activityTypeId: string;
  activityTypeName?: string;
  startTime: string;
  endTime: string;
  activityText: string;
  outcomeText: string;
  concerns: string;
  incidentFormCompleted: string;
  followUp: string;
  managerNotified: string;
  actionNotes?: string;
}

export function validateDailyEntry(entry: DailyEntryInput): string[] {
  const problems: string[] = [];

  if (!entry.activityTypeId) {
    problems.push("Choose an activity type. Entries without one can't be reported on.");
  }
  if (entry.activityTypeName?.trim().toLowerCase() === 'medication') {
    problems.push('Medication cannot be recorded in Daily Notes. Use Medication Tasks or Live eMAR.');
  }
  if (hoursBetween(entry.startTime, entry.endTime) === null) {
    problems.push("End time must be after start time. Hours can't be calculated otherwise.");
  }
  if ((entry.activityText || '').trim().length < 10) {
    problems.push('Describe what happened in at least 10 characters.');
  }
  if ((entry.outcomeText || '').trim().length < 10) {
    problems.push('Describe the outcome or response in at least 10 characters.');
  }
  if (!entry.concerns) {
    problems.push('Select a concern level.');
  } else if (entry.concerns !== 'No concern') {
    if (!entry.incidentFormCompleted || entry.incidentFormCompleted === 'No') {
      problems.push('Complete an incident form before saving a concern.');
    }
    if (!entry.managerNotified || entry.managerNotified === 'Not Applicable') {
      problems.push('Tell the manager, or explain why not in Action/Notes.');
    }
    if (!(entry.actionNotes || '').trim()) {
      problems.push('Add Action/Notes when a concern is recorded.');
    }
  }
  if (!entry.followUp) {
    problems.push('Select whether follow-up is required.');
  }
  if (entry.followUp && entry.followUp !== 'None' && !(entry.actionNotes || '').trim()) {
    problems.push('Add Action/Notes when follow-up is required.');
  }

  return problems;
}

export function hasTimeOverlap(
  startTime: string,
  endTime: string,
  existing: Array<{ start_time: string; end_time: string; voided?: boolean }>,
): boolean {
  return existing
    .filter((e) => !e.voided)
    .some((e) => startTime < e.end_time.slice(0, 5) && endTime > e.start_time.slice(0, 5));
}
