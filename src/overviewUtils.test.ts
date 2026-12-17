import { describe, expect, it } from 'vitest';
import { formatDwell, genderPercentages, sameHourYesterday } from './overviewUtils';

describe('overview display values', () => {
  it('finds only the same local hour on the previous day, including half-hour timezones', () => {
    const now = Date.parse('2026-12-17T08:40:00Z');
    const buckets = [
      { utc: Date.parse('2026-12-16T07:00:00Z'), avg: 10 },
      { utc: Date.parse('2026-12-16T08:00:00Z'), avg: 20 },
    ];
    expect(sameHourYesterday(buckets, now, 'Asia/Kolkata')).toBe(20);
    expect(sameHourYesterday(buckets.slice(0, 1), now, 'Asia/Kolkata')).toBeUndefined();
  });
  it('finds the previous local hour across daylight-saving changes', () => {
    expect(sameHourYesterday([{ utc: Date.parse('2026-03-07T20:00:00Z'), avg: 42 }],
      Date.parse('2026-03-08T19:00:00Z'), 'America/Los_Angeles')).toBe(42);
  });
  it('formats fractional minutes and rounds seconds across minute boundaries', () => {
    expect(formatDwell(8.5)).toBe('08min 30sec');
    expect(formatDwell(1.999)).toBe('02min 00sec');
  });
  it('calculates percentages from the available gender counts', () => {
    expect(genderPercentages(61.1, 56.2)).toEqual({ male: 52, female: 48 });
    expect(genderPercentages(0, 0)).toBeNull();
  });
});
