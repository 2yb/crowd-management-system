import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, TrendingDown, TrendingUp, UserRound } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { z } from 'zod';
import {
  ANALYTICS_CACHE_MS, analyticsWindows, api, demographicsSchema, dwellSchema, footfallSchema,
  LiveOccupancy, occupancySchema, Site,
} from './api';
import { formatDwell, genderPercentages, sameHourYesterday } from './overviewUtils';
import { ErrorState, LoadingState, StillLoading } from './AsyncState';

type Window = { fromUtc: number; toUtc: number };

function useAnalytics<T>(name: string, schema: z.ZodType<T>, siteId: string, window: Window, previous = false) {
  return useQuery({
    queryKey: ['analytics', name, siteId, previous ? 'previous' : 'current', window.fromUtc, window.toUtc],
    queryFn: ({ signal }) => api(`/analytics/${name}`, schema, { siteId, ...window }, signal),
    staleTime: previous ? Infinity : ANALYTICS_CACHE_MS,
    gcTime: previous ? Infinity : undefined,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

function Comparison({ current, previous, hourly = false }: { current: number; previous: number; hourly?: boolean }) {
  if (previous === 0) return <p className="comparison muted">No comparison available</p>;
  const increase = current >= previous;
  const percent = Math.abs((current - previous) / previous * 100).toFixed(1);
  const Icon = increase ? TrendingUp : TrendingDown;
  return <p className="comparison"><Icon className={increase ? 'positive' : 'negative'} size={18} aria-hidden="true" />
    <strong className={increase ? 'positive' : 'negative'}>{percent}% {increase ? 'More' : 'Less'}</strong>
    <span>than yesterday{hourly ? ' (hourly average)' : ''}</span>
  </p>;
}

function QueryState({ error, retry, retrying, variant = 'stat' }: {
  error: Error | null; retry: () => void; retrying: boolean; variant?: 'stat' | 'chart';
}) {
  return error
    ? <ErrorState title="Couldn’t load data" message={error.message} retry={retry} retrying={retrying} />
    : <LoadingState label="Loading data" variant={variant} />;
}

export default function Overview({ site, live, connection }: { site: Site; live?: LiveOccupancy; connection: string }) {
  const [windows] = useState(() => analyticsWindows(site.timezone));
  const footfall = useAnalytics('footfall', footfallSchema, site.siteId, windows.current);
  const previousFootfall = useAnalytics('footfall', footfallSchema, site.siteId, windows.previous, true);
  const dwell = useAnalytics('dwell', dwellSchema, site.siteId, windows.current);
  const previousDwell = useAnalytics('dwell', dwellSchema, site.siteId, windows.previous, true);
  const occupancy = useAnalytics('occupancy', occupancySchema, site.siteId, windows.current);
  const previousOccupancy = useAnalytics('occupancy', occupancySchema, site.siteId, windows.previous, true);
  const demographics = useAnalytics('demographics', demographicsSchema, site.siteId, windows.current);
  const formatTime = (value: number) => new Date(value).toLocaleTimeString([], {
    timeZone: site.timezone, hour: '2-digit', minute: '2-digit',
  });
  const formatCount = (value: number) => Math.round(value).toLocaleString();
  const formatTooltipCount = (value: number | string | (number | string)[]) =>
    typeof value === 'number' ? formatCount(value) : value;

  const occupancyRows = [...(occupancy.data?.buckets ?? [])];
  const genderRows = [...(demographics.data?.buckets ?? [])];
  if (live) {
    occupancyRows.push({ utc: live.ts, avg: live.siteOccupancy });
    genderRows.push({ utc: live.ts, ...live.genderCount });
  }
  const lastOccupancyBucket = occupancy.data?.buckets.at(-1);
  const latestOccupancy = live?.siteOccupancy ?? lastOccupancyBucket?.avg;
  const occupancyTime = live?.ts ?? lastOccupancyBucket?.utc;
  const yesterdayOccupancy = occupancyTime == null ? undefined : sameHourYesterday(
    previousOccupancy.data?.buckets ?? [], occupancyTime, site.timezone,
  );
  const latestGender = live?.genderCount ?? demographics.data?.buckets.at(-1);
  const percentages = latestGender && genderPercentages(latestGender.male, latestGender.female);
  const pieData = latestGender ? [{ name: 'Male', value: latestGender.male }, { name: 'Female', value: latestGender.female }] : [];

  return <>
    <h2 className="section-heading occupancy-heading">Occupancy</h2>
    <div className="stats-grid">
      <div className="panel stats-pair">
        <section className="stat"><h2>Live Occupancy</h2>
          {latestOccupancy == null ? <QueryState error={occupancy.error} retry={() => occupancy.refetch()} retrying={occupancy.isFetching} /> : <>
            <p className="stat-value">{Math.round(latestOccupancy).toLocaleString()}</p>
            <p className="stat-source">{live ? connection === 'Connected' ? 'Live' : 'Last live update (reconnecting)' : 'Latest hourly average'}</p>
            {yesterdayOccupancy != null && <Comparison current={latestOccupancy} previous={yesterdayOccupancy} hourly />}
          </>}
          {!previousOccupancy.data && <div hidden={latestOccupancy == null}>
            <QueryState error={previousOccupancy.error} retry={() => previousOccupancy.refetch()} retrying={previousOccupancy.isFetching} />
          </div>}
        </section>
        <section className="stat"><h2>Today’s Footfall</h2>
          {!footfall.data ? <QueryState error={footfall.error} retry={() => footfall.refetch()} retrying={footfall.isFetching} /> : <>
            <p className="stat-value">{footfall.data.footfall.toLocaleString()}</p>
            {footfall.error && <QueryState error={footfall.error} retry={() => footfall.refetch()} retrying={footfall.isFetching} />}
            {previousFootfall.data && <Comparison current={footfall.data.footfall} previous={previousFootfall.data.footfall} />}
          </>}
          {!previousFootfall.data && <div hidden={!footfall.data}>
            <QueryState error={previousFootfall.error} retry={() => previousFootfall.refetch()} retrying={previousFootfall.isFetching} />
          </div>}
        </section>
      </div>
      <section className="panel stat"><h2>Avg Dwell Time</h2>
        {!dwell.data ? <QueryState error={dwell.error} retry={() => dwell.refetch()} retrying={dwell.isFetching} /> : <>
          <p className="stat-value dwell-value">{dwell.data.avgDwellMinutes == null ? '--' : formatDwell(dwell.data.avgDwellMinutes)}</p>
          {dwell.error && <QueryState error={dwell.error} retry={() => dwell.refetch()} retrying={dwell.isFetching} />}
          {previousDwell.data && dwell.data.avgDwellMinutes != null && previousDwell.data.avgDwellMinutes != null &&
            <Comparison current={dwell.data.avgDwellMinutes} previous={previousDwell.data.avgDwellMinutes} />}
        </>}
        {!previousDwell.data && <div hidden={!dwell.data}>
          <QueryState error={previousDwell.error} retry={() => previousDwell.refetch()} retrying={previousDwell.isFetching} />
        </div>}
      </section>
    </div>
    <section className="panel chart-card"><div className="chart-heading"><h2>Overall Occupancy</h2><span className="chart-legend"><i className="legend-dot occupancy-dot" /> Occupancy</span></div>
      <div hidden={!live || !!occupancy.data}><StillLoading active={occupancy.isFetching && !occupancy.data && !occupancy.error} /></div>
      {occupancy.error && (occupancy.data || live) && <QueryState error={occupancy.error} retry={() => occupancy.refetch()} retrying={occupancy.isFetching} />}
      {!occupancy.data && !live ? <QueryState error={occupancy.error} retry={() => occupancy.refetch()} retrying={occupancy.isFetching} variant="chart" /> : !occupancyRows.length ? <p className="empty-state">No data yet today.</p> :
        <div className="chart-frame"><ResponsiveContainer width="100%" height={280}><AreaChart data={occupancyRows} margin={{ top: 20, right: 24, bottom: 20, left: 10 }}>
          <defs><linearGradient id="occupancy-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#7fb1b1" stopOpacity={0.3} /><stop offset="100%" stopColor="#7fb1b1" stopOpacity={0.02} /></linearGradient></defs>
          <CartesianGrid stroke="#e8e8e8" strokeDasharray="4 4" />
          <XAxis dataKey="utc" type="number" domain={['dataMin', 'dataMax']} ticks={occupancy.data?.buckets.map(row => row.utc) ?? (live ? [live.ts] : [])} tickFormatter={formatTime} tickLine={false} axisLine={false} minTickGap={30} label={{ value: 'Time', position: 'insideBottom', offset: -10 }} />
          <YAxis tickLine={false} axisLine={false} allowDecimals={false} tickFormatter={formatCount} width={48} label={{ value: 'Count', angle: -90, position: 'insideLeft' }} />
          <Tooltip labelFormatter={value => formatTime(Number(value))} formatter={formatTooltipCount} />
          <Area name="Occupancy" type="monotone" dataKey="avg" stroke="#7fb1b1" strokeWidth={2} fill="url(#occupancy-fill)" dot={false} />
          {live && connection === 'Connected' && <ReferenceLine x={live.ts} stroke="#b3201c" strokeDasharray="4 4" label={{ value: 'LIVE', fill: '#b3201c', position: 'insideTopLeft', angle: -90, fontSize: 11 }} />}
        </AreaChart></ResponsiveContainer></div>}
    </section>
    <h2 className="section-heading">Demographics</h2>
    <div className="demographics-grid">
      <section className="panel chart-card"><h2>Chart of Demographics</h2>
        <div hidden={!live || !!demographics.data}><StillLoading active={demographics.isFetching && !demographics.data && !demographics.error} /></div>
        {demographics.error && (demographics.data || live) && <QueryState error={demographics.error} retry={() => demographics.refetch()} retrying={demographics.isFetching} />}
        {!demographics.data && !live ? <QueryState error={demographics.error} retry={() => demographics.refetch()} retrying={demographics.isFetching} variant="chart" /> : !percentages ? <p className="empty-state">No data yet today.</p> : <>
          <p className="chart-context">{live ? connection === 'Connected' ? 'Current occupancy' : 'Last live update' : 'Latest hourly average'}</p>
          <ResponsiveContainer width="100%" height={220}><PieChart>
            <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={66} outerRadius={84} paddingAngle={4} cornerRadius={6} stroke="none">
              <Cell fill="#7fb1b1" /><Cell fill="#b3dedf" />
            </Pie><Tooltip formatter={formatTooltipCount} />
            <text x="50%" y="46%" textAnchor="middle" className="donut-label">Total Crowd</text>
            <text x="50%" y="57%" textAnchor="middle" className="donut-total">100%</text>
          </PieChart></ResponsiveContainer>
          <div className="demographics-legend"><span><UserRound size={18} className="male-icon" aria-hidden="true" /><strong>{percentages.male}%</strong> Males</span>
            <span><UserRound size={18} className="female-icon" aria-hidden="true" /><strong>{percentages.female}%</strong> Females</span></div>
        </>}
      </section>
      <section className="panel chart-card"><div className="chart-heading"><h2>Demographics Analysis</h2><span className="chart-legend"><i className="legend-dot occupancy-dot" /> Male <i className="legend-dot female-dot" /> Female</span></div>
        <div hidden={!live || !!demographics.data}><StillLoading active={demographics.isFetching && !demographics.data && !demographics.error} /></div>
        {demographics.error && (demographics.data || live) && <QueryState error={demographics.error} retry={() => demographics.refetch()} retrying={demographics.isFetching} />}
        {!demographics.data && !live ? <QueryState error={demographics.error} retry={() => demographics.refetch()} retrying={demographics.isFetching} variant="chart" /> : !genderRows.length ? <p className="empty-state">No data yet today.</p> :
          <div className="chart-frame"><ResponsiveContainer width="100%" height={280}><AreaChart data={genderRows} margin={{ top: 20, right: 24, bottom: 20, left: 10 }}>
            <defs>
              <linearGradient id="male-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#7fb1b1" stopOpacity={0.24} /><stop offset="100%" stopColor="#7fb1b1" stopOpacity={0.02} /></linearGradient>
              <linearGradient id="female-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#b3dedf" stopOpacity={0.28} /><stop offset="100%" stopColor="#b3dedf" stopOpacity={0.02} /></linearGradient>
            </defs>
            <CartesianGrid stroke="#e8e8e8" strokeDasharray="4 4" />
            <XAxis dataKey="utc" type="number" domain={['dataMin', 'dataMax']} ticks={demographics.data?.buckets.map(row => row.utc) ?? (live ? [live.ts] : [])} tickFormatter={formatTime} tickLine={false} axisLine={false} minTickGap={30} label={{ value: 'Time', position: 'insideBottom', offset: -10 }} />
            <YAxis tickLine={false} axisLine={false} allowDecimals={false} tickFormatter={formatCount} width={48} label={{ value: 'Count', angle: -90, position: 'insideLeft' }} />
            <Tooltip labelFormatter={value => formatTime(Number(value))} formatter={formatTooltipCount} />
            <Area name="Male" type="monotone" dataKey="male" stroke="#7fb1b1" strokeWidth={2} fill="url(#male-fill)" dot={false} />
            <Area name="Female" type="monotone" dataKey="female" stroke="#b3dedf" strokeWidth={2} fill="url(#female-fill)" dot={false} />
          </AreaChart></ResponsiveContainer></div>}
      </section>
    </div>
    {connection !== 'Connected' && <p className="connection-status" role="status"><Activity size={15} aria-hidden="true" /> Live updates: {connection.toLowerCase()}.</p>}
  </>;
}
