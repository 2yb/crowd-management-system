import { lazy, Suspense, useEffect, useState } from 'react';
import { Navigate, NavLink, Route, Routes, useLocation, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bell, CalendarDays, ChevronDown, Home, MapPin, Menu, Power, Scaling, UserRound } from 'lucide-react';
import { api, logout, sitesSchema, token } from './api';
import { useLiveUpdates } from './useLiveUpdates';
import { ErrorState, LoadingState } from './AsyncState';

const Login = lazy(() => import('./Login'));
const Overview = lazy(() => import('./Overview'));
const Entries = lazy(() => import('./Entries'));

function Shell() {
  const [collapsed, setCollapsed] = useState(() => window.matchMedia('(max-width: 700px)').matches);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 700px)');
    const onChange = (event: MediaQueryListEvent) => { if (event.matches) setCollapsed(true); };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  const [params, setParams] = useSearchParams();
  const { data, error, isPending, isFetching, refetch } = useQuery({
    queryKey: ['sites'], queryFn: ({ signal }) => api('/sites', sitesSchema, undefined, signal),
    staleTime: Infinity, gcTime: Infinity, retry: false,
  });
  const site = data?.find(s => s.siteId === params.get('siteId')) ?? data?.[0];
  const liveUpdates = useLiveUpdates(site?.siteId);
  const siteQuery = site ? `?siteId=${encodeURIComponent(site.siteId)}` : '';
  return <div className={`app-shell${collapsed ? ' sidebar-collapsed' : ''}`}>
    <aside className="sidebar">
      <svg className="sidebar-pattern" aria-hidden="true" viewBox="0 0 236 700" preserveAspectRatio="xMidYMax slice">
        <path d="M-70 700 236 360M-20 720 280 390M-80 580 180 700M-40 520 230 650M80 700 300 455" fill="none" stroke="white" strokeOpacity=".09" strokeWidth="1" />
      </svg>
      <div className="sidebar-heading"><strong className="wordmark">Kloudspot</strong>
        <button className="menu-toggle" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}><Menu size={21} /></button>
      </div>
      <nav aria-label="Main navigation">
        <NavLink to={`/${siteQuery}`} aria-label="Overview" end><Home size={20} aria-hidden="true" /><span className="nav-label">Overview</span></NavLink>
        <NavLink to={`/entries${siteQuery}`} aria-label="Crowd Entries"><Scaling size={20} aria-hidden="true" /><span className="nav-label">Crowd Entries</span></NavLink>
      </nav>
      <button className="logout" aria-label="Logout" onClick={logout}><Power size={20} aria-hidden="true" /><span className="nav-label">Logout</span></button>
    </aside>
    <div className="workspace">
      <header className="topbar">
        <strong>Crowd Solutions</strong>
        <span className="topbar-divider" aria-hidden="true" />
        <div className="site-select"><MapPin size={17} aria-hidden="true" />
          <select aria-label="Site" value={site?.siteId ?? ''} disabled={!site} onChange={e => {
            const next = new URLSearchParams(params); next.set('siteId', e.target.value); next.delete('page'); setParams(next);
          }}>
            {!site && <option value="">Select a site</option>}
            {data?.map(s => <option key={s.siteId} value={s.siteId}>{s.name}</option>)}
          </select><ChevronDown size={16} aria-hidden="true" />
        </div>
        <div className="topbar-actions">
          <span className="language" aria-label="Language: English"><b>En</b><span>ع</span></span>
          <div className="alerts-wrapper" onKeyDown={e => { if (e.key === 'Escape' && liveUpdates.panelOpen) liveUpdates.togglePanel(); }}>
            <button className="icon-button alert-button" aria-label={liveUpdates.unread ? 'Live alerts, unread alerts' : 'Live alerts'} aria-expanded={liveUpdates.panelOpen} aria-controls={liveUpdates.panelOpen ? 'alerts-panel' : undefined} onClick={liveUpdates.togglePanel}>
              <Bell size={20} aria-hidden="true" />{liveUpdates.unread && <span className="unread-dot" />}
            </button>
            {liveUpdates.panelOpen && <section id="alerts-panel" className="alerts-panel" aria-label="Live alerts">
              <h2>Live alerts</h2>
              <p className="alert-status" role="status">{liveUpdates.connection}{liveUpdates.invalidEvent ? ' · Some updates had an unexpected format.' : ''}</p>
              {liveUpdates.alerts.length === 0 ? <p className="muted">No alerts yet.</p> :
                <ul>{liveUpdates.alerts.map(alert => <li key={alert.eventId}>
                  <strong>{alert.direction}</strong> · {alert.zoneName}
                  <span>{alert.severity} severity · {site && new Date(alert.ts).toLocaleTimeString([], { timeZone: site.timezone, hour: '2-digit', minute: '2-digit' })}</span>
                </li>)}</ul>}
            </section>}
          </div>
          <span className="profile-avatar" aria-hidden="true"><UserRound size={20} /></span>
        </div>
      </header>
      <main>
      <div className="page-heading"><h1>Overview</h1>
        {site && <details className="today">
          <summary><CalendarDays size={16} aria-hidden="true" /> Today <ChevronDown size={15} aria-hidden="true" /></summary>
          <div className="today-range">{new Intl.DateTimeFormat(undefined, { timeZone: site.timezone, dateStyle: 'medium' }).format(new Date())}, 00:00–now<br /><span>{site.timezone}</span></div>
        </details>}
      </div>
      {error && <div className="panel"><ErrorState title="Couldn’t load sites" message={error.message} retry={() => refetch()} retrying={isFetching} /></div>}
      {isPending && !error ? <div className="panel"><LoadingState label="Loading sites" /></div> : !site ? !error && <div className="panel empty-state">No sites available.</div> :
          <Suspense fallback={<div className="panel"><LoadingState label="Loading page" /></div>}><Routes>
            <Route path="/" element={<Overview key={site.siteId} site={site} live={liveUpdates.live} connection={liveUpdates.connection} />} />
            <Route path="/entries" element={<Entries key={site.siteId} site={site} />} />
            <Route path="*" element={<Navigate to={`/${siteQuery}`} replace />} />
          </Routes></Suspense>}
      </main>
    </div>
  </div>;
}

export default function App() {
  const location = useLocation();
  return <Routes>
    <Route path="/login" element={<Suspense fallback={<div className="login-fallback"><LoadingState label="Loading login" /></div>}><Login /></Suspense>} />
    <Route path="*" element={token() ? <Shell /> : <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />} />
  </Routes>;
}
