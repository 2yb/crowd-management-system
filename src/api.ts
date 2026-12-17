import { DateTime } from 'luxon';
import { z } from 'zod';
import { queryClient } from './queryClient';

export const HOST = import.meta.env.VITE_API_HOST || 'https://hiring-dev.internal.kloudspot.com';

const siteSchema = z.object({
  siteId: z.string(), name: z.string(), timezone: z.string(),
});
export const sitesSchema = z.array(siteSchema);
export type Site = z.infer<typeof siteSchema>;

export const loginSchema = z.object({ token: z.string().min(1) });
export const footfallSchema = z.object({ footfall: z.number() });
export const dwellSchema = z.object({ avgDwellMinutes: z.number().nullable() });
export const occupancySchema = z.object({
  buckets: z.array(z.object({ utc: z.number(), avg: z.number() })),
});
export const demographicsSchema = z.object({
  buckets: z.array(z.object({ utc: z.number(), male: z.number(), female: z.number() })),
});
export const entriesSchema = z.object({
  totalPages: z.number().int().nonnegative(),
  totalRecords: z.number().int().nonnegative(),
  pageNumber: z.number().int().positive(),
  records: z.array(z.object({
    personId: z.string(), personName: z.string(), gender: z.string().nullish(),
    zoneName: z.string(), entryUtc: z.number(), exitUtc: z.number().nullish(),
    dwellMinutes: z.number().nullish(),
  })),
});
export const alertSchema = z.object({
  eventId: z.string(), ts: z.number(), siteId: z.string(), siteName: z.string(),
  zoneName: z.string(), direction: z.string(), severity: z.string(), personName: z.string(),
});
export const liveOccupancySchema = z.object({
  ts: z.number(), siteId: z.string(), siteOccupancy: z.number(),
  genderCount: z.object({ male: z.number(), female: z.number() }),
});
export type Alert = z.infer<typeof alertSchema>;
export type LiveOccupancy = z.infer<typeof liveOccupancySchema>;

export function token() {
  const value = sessionStorage.getItem('token');
  if (!value) return null;
  try {
    const payload: unknown = JSON.parse(atob(value.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    const parsed = z.object({ exp: z.number() }).safeParse(payload);
    if (parsed.success && parsed.data.exp * 1000 > Date.now()) return value;
  } catch {
    // An invalid JWT is not a usable session.
  }
  sessionStorage.removeItem('token');
  return null;
}

export function logout() {
  sessionStorage.removeItem('token');
  queryClient.clear();
  location.assign('/login');
}

export const REQUEST_TIMEOUT_MS = 30_000;
export const ENTRIES_TIMEOUT_MS = 90_000;

export async function api<T>(
  path: string, schema: z.ZodType<T>, body?: object, signal?: AbortSignal, timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<T> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal?.addEventListener('abort', cancel, { once: true });
  if (signal?.aborted) controller.abort();
  const timeout = setTimeout(cancel, timeoutMs);
  try {
    const accessToken = token();
    const res = await fetch(`/api${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    }).catch((error: unknown) => {
      if (error instanceof TypeError) throw new Error('Unable to connect to the server. Check your connection and try again.');
      throw error;
    });
    if (res.status === 401 && path !== '/auth/login') {
      logout();
      throw new Error('Your session has expired. Please log in again.');
    }
    if (!res.ok) throw new Error(res.status === 401 ? 'Incorrect email or password.' : `Request failed (${res.status}).`);
    const result = schema.safeParse(await res.json());
    if (!result.success) throw new Error('The server returned an unexpected response.');
    return result.data;
  } catch (error) {
    if (controller.signal.aborted && !signal?.aborted) throw new Error('The request timed out. Please try again.');
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', cancel);
  }
}

export function dayWindows(timeZone: string, now = Date.now()) {
  const today = DateTime.fromMillis(now, { zone: timeZone });
  if (!today.isValid) throw new Error(`Invalid site timezone: ${timeZone}`);
  const yesterday = today.minus({ days: 1 });
  return {
    current: { fromUtc: today.startOf('day').toMillis(), toUtc: today.toMillis() },
    previous: { fromUtc: yesterday.startOf('day').toMillis(), toUtc: yesterday.toMillis() },
  };
}

export const ANALYTICS_CACHE_MS = 60_000;

export function analyticsWindows(timeZone: string, now = Date.now()) {
  return dayWindows(timeZone, Math.floor(now / ANALYTICS_CACHE_MS) * ANALYTICS_CACHE_MS);
}
