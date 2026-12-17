// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useNavigate, type NavigateFunction } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import Entries from './Entries';

vi.mock('./api', async () => ({
  ...await vi.importActual<typeof import('./api')>('./api'),
  api: vi.fn(),
}));

describe('entries pagination feedback', () => {
  afterEach(() => vi.resetAllMocks());

  it('keeps the previous page visible while loading and offers a way back after failure', async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    const container = document.createElement('div');
    const root = createRoot(container);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const firstPage = {
      totalPages: 2, totalRecords: 21, pageNumber: 1,
      records: [{ personId: '1', personName: 'Test Visitor', gender: 'female', zoneName: 'Zone', entryUtc: Date.parse('2026-12-17T22:41:00Z') }],
    };
    let rejectNext: ((reason: Error) => void) | undefined;
    vi.mocked(api).mockResolvedValue(firstPage).mockImplementationOnce(async () => firstPage)
      .mockImplementationOnce(() => new Promise<never>((_, reject) => { rejectNext = reject; }));

    await act(async () => {
      root.render(<QueryClientProvider client={client}><MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }} initialEntries={['/entries?siteId=site']}>
        <Entries site={{ siteId: 'site', name: 'Site', timezone: 'Asia/Dubai' }} />
      </MemoryRouter></QueryClientProvider>);
    });
    const waitForText = async (text: string) => vi.waitFor(async () => {
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 5)); });
      expect(container.textContent).toContain(text);
    });
    await waitForText('Test Visitor');
    expect(container.textContent).toContain('Female');
    expect(container.textContent).toContain('02:41 AM');
    const next = container.querySelector<HTMLButtonElement>('[aria-label="Next page"]');
    expect(next).not.toBeNull();
    await act(async () => { next?.click(); });
    await waitForText('Loading page 2');
    expect(container.textContent).toContain('Test Visitor');
    expect(container.querySelector('[aria-current="page"]')?.textContent).toBe('2');
    expect(container.querySelector<HTMLButtonElement>('[aria-label="Next page"]')?.disabled).toBe(true);

    await act(async () => { rejectNext?.(new Error('Network unavailable')); });
    await waitForText('Couldn’t load entries');
    expect(container.textContent).toContain('Network unavailable');
    const back = Array.from(container.querySelectorAll('button')).find(button => button.textContent === 'Previous page');
    expect(back).toBeDefined();
    await act(async () => { back?.click(); });
    await waitForText('Test Visitor');
    await act(async () => root.unmount());
    client.clear();
  });

  it('cancels the old site request and never displays its data for the new site', async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    const container = document.createElement('div');
    const root = createRoot(container);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    let oldSignal: AbortSignal | undefined;
    let resolveOld: ((value: object) => void) | undefined;
    vi.mocked(api).mockImplementation((_path, _schema, body, signal) => {
      if (body && 'siteId' in body && body.siteId === 'old') {
        oldSignal = signal;
        return new Promise(resolve => { resolveOld = resolve; });
      }
      return Promise.resolve({
        totalPages: 1, totalRecords: 1, pageNumber: 1,
        records: [{ personId: '2', personName: 'New Visitor', zoneName: 'Zone', entryUtc: 1 }],
      });
    });
    const render = async (id: string) => {
      await act(async () => root.render(<QueryClientProvider client={client}><MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Entries key={id} site={{ siteId: id, name: id, timezone: 'UTC' }} />
      </MemoryRouter></QueryClientProvider>));
    };
    await render('old');
    expect(oldSignal?.aborted).toBe(false);
    await render('new');
    expect(oldSignal?.aborted).toBe(true);
    await vi.waitFor(() => expect(container.textContent).toContain('New Visitor'));
    await act(async () => resolveOld?.({
      totalPages: 1, totalRecords: 1, pageNumber: 1,
      records: [{ personId: '1', personName: 'Old Visitor', zoneName: 'Zone', entryUtc: 1 }],
    }));
    expect(container.textContent).not.toContain('Old Visitor');
    await act(async () => root.unmount());
    client.clear();
  });

  it('cancels an in-flight request when the page changes again', async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    const root = createRoot(document.createElement('div'));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    let navigate: NavigateFunction | undefined;
    let secondPageSignal: AbortSignal | undefined;
    function Navigation() { navigate = useNavigate(); return null; }
    vi.mocked(api).mockImplementation((_path, _schema, body, signal) => {
      if (body && 'pageNumber' in body && body.pageNumber === 2) {
        secondPageSignal = signal;
        return new Promise(() => {});
      }
      const page = body && 'pageNumber' in body ? body.pageNumber : 1;
      return Promise.resolve({ totalPages: 3, totalRecords: 3, pageNumber: page, records: [] });
    });
    await act(async () => root.render(<QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/entries?page=1']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Navigation /><Entries site={{ siteId: 'site', name: 'Site', timezone: 'UTC' }} />
      </MemoryRouter>
    </QueryClientProvider>));
    await act(async () => navigate?.('/entries?page=2'));
    await vi.waitFor(() => expect(secondPageSignal).toBeDefined());
    await act(async () => navigate?.('/entries?page=3'));
    expect(secondPageSignal?.aborted).toBe(true);
    await act(async () => root.unmount());
    client.clear();
  });
});
