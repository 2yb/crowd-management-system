import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { Alert, alertSchema, HOST, LiveOccupancy, liveOccupancySchema, token } from './api';

type SiteUpdates = {
  siteId: string;
  alerts: Alert[];
  live?: LiveOccupancy;
  unread: boolean;
};

export function useLiveUpdates(siteId: string | undefined) {
  const [updates, setUpdates] = useState<SiteUpdates>({ siteId: '', alerts: [], unread: false });
  const [connection, setConnection] = useState('Connecting');
  const [invalidEvent, setInvalidEvent] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const siteRef = useRef(siteId);
  const openRef = useRef(panelOpen);
  siteRef.current = siteId;
  openRef.current = panelOpen;

  useEffect(() => {
    setUpdates({ siteId: siteId ?? '', alerts: [], unread: false });
    setPanelOpen(false);
    openRef.current = false;
  }, [siteId]);

  useEffect(() => {
    const socket = io(HOST, { auth: { token: token() } });
    socket.on('connect', () => setConnection('Connected'));
    socket.on('disconnect', () => setConnection('Reconnecting'));
    socket.on('connect_error', () => setConnection('Reconnecting'));
    socket.on('alert', (event: unknown) => {
      const parsed = alertSchema.safeParse(event);
      if (!parsed.success) { setInvalidEvent(true); return; }
      if (parsed.data.siteId !== siteRef.current) return;
      setUpdates(previous => {
        const sameSite = previous.siteId === parsed.data.siteId;
        return {
          siteId: parsed.data.siteId,
          alerts: [parsed.data, ...(sameSite ? previous.alerts.filter(alert => alert.eventId !== parsed.data.eventId) : [])].slice(0, 20),
          live: sameSite ? previous.live : undefined,
          unread: !openRef.current || (sameSite && previous.unread),
        };
      });
    });
    socket.on('live_occupancy', (event: unknown) => {
      const parsed = liveOccupancySchema.safeParse(event);
      if (!parsed.success) { setInvalidEvent(true); return; }
      if (parsed.data.siteId !== siteRef.current) return;
      setUpdates(previous => previous.siteId === parsed.data.siteId
        ? { ...previous, live: parsed.data }
        : { siteId: parsed.data.siteId, alerts: [], unread: false, live: parsed.data });
    });
    return () => { socket.disconnect(); };
  }, []);

  function togglePanel() {
    const next = !openRef.current;
    openRef.current = next;
    setPanelOpen(next);
    if (next) setUpdates(previous => ({ ...previous, unread: false }));
  }

  const current = updates.siteId === siteId ? updates : undefined;
  return { live: current?.live, alerts: current?.alerts ?? [], unread: current?.unread ?? false, connection, invalidEvent, panelOpen, togglePanel };
}
