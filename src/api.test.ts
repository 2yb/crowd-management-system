import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, dayWindows, demographicsSchema, entriesSchema, footfallSchema, liveOccupancySchema, logout, occupancySchema, sitesSchema } from './api';
import { queryClient } from './queryClient';

afterEach(() => { queryClient.clear(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('API errors', () => {
  it('explains connection failures without hiding them', async () => {
    vi.stubGlobal('sessionStorage', { getItem: () => null });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(api('/sites', sitesSchema)).rejects.toThrow('Unable to connect to the server.');
  });
  it('allows slow analytics responses to finish after 15 seconds', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('sessionStorage', { getItem: () => null });
    vi.stubGlobal('fetch', vi.fn().mockImplementation((_url, options: RequestInit) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => resolve(new Response(JSON.stringify({ footfall: 10 }))), 16_000);
      options.signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')); });
    })));
    const result = api('/analytics/footfall', footfallSchema, { siteId: 'site' });
    await vi.advanceTimersByTimeAsync(16_000);
    await expect(result).resolves.toEqual({ footfall: 10 });
  });
  it('reports a timeout if a request exceeds 30 seconds', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('sessionStorage', { getItem: () => null });
    vi.stubGlobal('fetch', vi.fn().mockImplementation((_url, options: RequestInit) => new Promise((_resolve, reject) => {
      options.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    })));
    const result = expect(api('/analytics/entry-exit', entriesSchema, { siteId: 'site' }))
      .rejects.toThrow('The request timed out.');
    await vi.advanceTimersByTimeAsync(30_000);
    await result;
  });
  it('preserves caller cancellation instead of reporting a timeout', async () => {
    vi.stubGlobal('sessionStorage', { getItem: () => null });
    vi.stubGlobal('fetch', vi.fn().mockImplementation((_url, options: RequestInit) => new Promise((_resolve, reject) => {
      options.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    })));
    const controller = new AbortController();
    const result = expect(api('/sites', sitesSchema, undefined, controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
    controller.abort();
    await result;
  });
  it('clears cached data when logging out', () => {
    const removeItem = vi.fn();
    const assign = vi.fn();
    vi.stubGlobal('sessionStorage', { removeItem });
    vi.stubGlobal('location', { assign });
    queryClient.setQueryData(['sites'], [{ siteId: 'site' }]);
    logout();
    expect(removeItem).toHaveBeenCalledWith('token');
    expect(queryClient.getQueryData(['sites'])).toBeUndefined();
    expect(assign).toHaveBeenCalledWith('/login');
  });
});

describe('site-local day windows', () => {
  it('uses the correct midnight and previous local time across DST', () => {
    const result = dayWindows('America/Los_Angeles', Date.parse('2026-03-08T19:00:00Z'));
    expect(result.current.fromUtc).toBe(Date.parse('2026-03-08T08:00:00Z'));
    expect(result.previous.fromUtc).toBe(Date.parse('2026-03-07T08:00:00Z'));
    expect(result.previous.toUtc).toBe(Date.parse('2026-03-07T20:00:00Z'));
  });
  it('rejects invalid timezones', () => {
    expect(() => dayWindows('Invalid/Timezone')).toThrow('Invalid site timezone');
  });
});

describe('confirmed response shapes', () => {
  it('rejects unrecognized analytics bucket shapes', () => {
    expect(occupancySchema.safeParse({ buckets: [{ utc: 1, count: 2 }] }).success).toBe(false);
    expect(demographicsSchema.safeParse({ buckets: [{ utc: 1, male: 2 }] }).success).toBe(false);
  });
  it('accepts entries without optional gender or exit details', () => {
    expect(entriesSchema.safeParse({ totalPages: 1, totalRecords: 1, pageNumber: 1, records: [
      { personId: '1', personName: 'Visitor', zoneName: 'Zone', entryUtc: 1 },
    ] }).success).toBe(true);
  });
  it('rejects malformed live updates', () => {
    expect(liveOccupancySchema.safeParse({ siteId: 'site', siteOccupancy: '10' }).success).toBe(false);
  });
});
