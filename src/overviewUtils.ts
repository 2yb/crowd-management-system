import { DateTime } from 'luxon';

export function sameHourYesterday(
  buckets: { utc: number; avg: number }[], timestamp: number, timeZone: string,
) {
  const target = DateTime.fromMillis(timestamp, { zone: timeZone }).minus({ days: 1 }).toMillis();
  return buckets.find(bucket => bucket.utc <= target && target < bucket.utc + 3_600_000)?.avg;
}

export function formatDwell(minutes: number) {
  const seconds = Math.round(minutes * 60);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}min ${String(seconds % 60).padStart(2, '0')}sec`;
}

export function genderPercentages(male: number, female: number) {
  const total = male + female;
  if (total <= 0) return null;
  const malePercent = Math.round(male / total * 100);
  return { male: malePercent, female: 100 - malePercent };
}
