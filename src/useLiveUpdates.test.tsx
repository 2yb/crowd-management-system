// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLiveUpdates } from './useLiveUpdates';

const socket = vi.hoisted(() => {
  const handlers: Record<string, (event: unknown) => void> = {};
  return {
    handlers,
    connect: vi.fn(),
    disconnect: vi.fn(),
    on: vi.fn((name: string, handler: (event: unknown) => void) => { handlers[name] = handler; }),
  };
});

vi.mock('socket.io-client', () => ({
  io: () => {
    socket.connect();
    return { on: socket.on, disconnect: socket.disconnect };
  },
}));

let root: Root;
let result: ReturnType<typeof useLiveUpdates> | undefined;

function Harness({ site }: { site: string }) {
  result = useLiveUpdates(site);
  return null;
}

function current() {
  if (!result) throw new Error('Hook has not rendered');
  return result;
}

const alert = (siteId: string, eventId: string) => ({
  eventId, siteId, ts: 1, siteName: 'Site', zoneName: 'Zone',
  direction: 'entry', severity: 'high', personName: 'Visitor',
});

describe('shared live updates', () => {
  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    vi.clearAllMocks();
    result = undefined;
    root = createRoot(document.createElement('div'));
    act(() => root.render(<Harness site="one" />));
  });

  afterEach(() => {
    act(() => root.unmount());
  });

  it('filters alerts, tracks unread state, and keeps one connection on site changes', () => {
    act(() => socket.handlers.alert(alert('other', 'ignored')));
    expect(current().unread).toBe(false);
    act(() => socket.handlers.alert(alert('one', 'first')));
    expect(current().unread).toBe(true);
    act(() => current().togglePanel());
    expect(current().unread).toBe(false);
    act(() => socket.handlers.alert(alert('one', 'second')));
    expect(current().unread).toBe(false);
    expect(current().alerts.map(item => item.eventId)).toEqual(['second', 'first']);
    act(() => current().togglePanel());
    act(() => socket.handlers.alert(alert('one', 'third')));
    expect(current().unread).toBe(true);
    act(() => root.render(<Harness site="other" />));
    expect(current().alerts).toEqual([]);
    expect(current().unread).toBe(false);
    expect(socket.connect).toHaveBeenCalledTimes(1);
  });

  it('accepts only valid live occupancy for the selected site', () => {
    const live = { siteId: 'one', ts: 1, siteOccupancy: 12, genderCount: { male: 7, female: 5 } };
    act(() => socket.handlers.live_occupancy({ ...live, siteId: 'other' }));
    expect(current().live).toBeUndefined();
    act(() => socket.handlers.live_occupancy(live));
    expect(current().live?.siteOccupancy).toBe(12);
    act(() => socket.handlers.live_occupancy({ ...live, siteOccupancy: 'bad' }));
    expect(current().invalidEvent).toBe(true);
    expect(current().live?.siteOccupancy).toBe(12);
    act(() => root.render(<Harness site="other" />));
    expect(current().live).toBeUndefined();
  });
});
