// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { analyticsWindows, api } from './api';
import Entries from './Entries';
import Overview from './Overview';

vi.mock('./api', async () => ({
  ...await vi.importActual<typeof import('./api')>('./api'),
  api: vi.fn(),
}));

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.resetAllMocks(); });

describe('analytics caching', () => {
  it('reuses results on navigation within a minute and fetches again in a later minute', async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    const now = Date.parse('2026-12-17T10:00:10Z');
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    vi.mocked(api).mockImplementation(async path => {
      if (path === '/analytics/entry-exit') return { totalPages: 0, totalRecords: 0, pageNumber: 1, records: [] };
      if (path === '/analytics/footfall') return { footfall: 5 };
      if (path === '/analytics/dwell') return { avgDwellMinutes: 5 };
      return { buckets: [] };
    });
    const root = createRoot(document.createElement('div'));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const site = { siteId: 'site', name: 'Site', timezone: 'UTC' };
    const render = async (page: 'overview' | 'entries', selectedSite = site) => {
      await act(async () => root.render(<QueryClientProvider client={client}><MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        {page === 'overview' ? <Overview key={selectedSite.siteId} site={selectedSite} connection="Connecting" /> :
          <Entries key={selectedSite.siteId} site={selectedSite} />}
      </MemoryRouter></QueryClientProvider>));
    };

    await render('overview');
    await vi.waitFor(() => expect(api).toHaveBeenCalledTimes(7));
    await render('entries');
    await vi.waitFor(() => expect(api).toHaveBeenCalledTimes(8));
    await render('overview');
    expect(api).toHaveBeenCalledTimes(8);
    await render('entries');
    expect(api).toHaveBeenCalledTimes(8);

    clock.mockReturnValue(now + 60_000);
    await render('overview');
    await vi.waitFor(() => expect(api).toHaveBeenCalledTimes(15));
    await render('entries');
    await vi.waitFor(() => expect(api).toHaveBeenCalledTimes(16));
    const otherSite = { ...site, siteId: 'other' };
    await render('overview', otherSite);
    await vi.waitFor(() => expect(api).toHaveBeenCalledTimes(23));
    await render('entries', otherSite);
    await vi.waitFor(() => expect(api).toHaveBeenCalledTimes(24));
    await act(async () => root.unmount());
    client.clear();
  });

  it('shows today’s footfall before its comparison arrives', async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    const now = Date.parse('2026-12-17T10:00:10Z');
    vi.spyOn(Date, 'now').mockReturnValue(now);
    const previousEnd = analyticsWindows('UTC', now).previous.toUtc;
    let resolvePrevious: ((value: { footfall: number }) => void) | undefined;
    vi.mocked(api).mockImplementation((path, _schema, body) => {
      if (path === '/analytics/footfall') {
        if (body && 'toUtc' in body && body.toUtc === previousEnd) {
          return new Promise(resolve => { resolvePrevious = resolve; });
        }
        return Promise.resolve({ footfall: 123 });
      }
      if (path === '/analytics/dwell') return Promise.resolve({ avgDwellMinutes: 5 });
      return Promise.resolve({ buckets: [] });
    });
    const container = document.createElement('div');
    const root = createRoot(container);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await act(async () => root.render(<QueryClientProvider client={client}>
      <Overview site={{ siteId: 'site', name: 'Site', timezone: 'UTC' }} connection="Connecting" />
    </QueryClientProvider>));
    await vi.waitFor(() => expect(container.textContent).toContain('123'));
    expect(container.textContent).not.toContain('23.0% More');
    await act(async () => resolvePrevious?.({ footfall: 100 }));
    await vi.waitFor(() => expect(container.textContent).toContain('23.0% More'));
    await act(async () => root.unmount());
    client.clear();
  });

  it('retains the previous window in the session cache after other analytics expire', async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    vi.useFakeTimers();
    const now = Date.parse('2026-12-17T10:00:10Z');
    vi.setSystemTime(now);
    vi.mocked(api).mockImplementation(async path => {
      if (path === '/analytics/footfall') return { footfall: 5 };
      if (path === '/analytics/dwell') return { avgDwellMinutes: 5 };
      return { buckets: [] };
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const root = createRoot(document.createElement('div'));
    await act(async () => {
      root.render(<QueryClientProvider client={client}>
        <Overview site={{ siteId: 'site', name: 'Site', timezone: 'UTC' }} connection="Connecting" />
      </QueryClientProvider>);
      await Promise.resolve();
    });
    const windows = analyticsWindows('UTC', now);
    const currentKey = ['analytics', 'footfall', 'site', 'current', windows.current.fromUtc, windows.current.toUtc];
    const previousKey = ['analytics', 'footfall', 'site', 'previous', windows.previous.fromUtc, windows.previous.toUtc];
    expect(client.getQueryData(previousKey)).toEqual({ footfall: 5 });
    await act(async () => root.unmount());
    await act(async () => vi.advanceTimersByTimeAsync(300_001));
    expect(client.getQueryData(currentKey)).toBeUndefined();
    expect(client.getQueryData(previousKey)).toEqual({ footfall: 5 });
    client.clear();
  });
});
