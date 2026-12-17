import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ANALYTICS_CACHE_MS, analyticsWindows, api, ENTRIES_TIMEOUT_MS, entriesSchema, Site } from './api';
import { ErrorState, LoadingState, StillLoading } from './AsyncState';

const PAGE_SIZE = 10;

export default function Entries({ site }: { site: Site }) {
  const [params, setParams] = useSearchParams();
  const parsedPage = Number(params.get('page'));
  const page = Number.isSafeInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const [window] = useState(() => analyticsWindows(site.timezone).current);
  const { data, error, isFetching, isPlaceholderData, refetch } = useQuery({
    queryKey: ['entries', site.siteId, window, page], placeholderData: keepPreviousData,
    queryFn: ({ signal }) => api('/analytics/entry-exit', entriesSchema, { siteId: site.siteId, ...window, pageNumber: page, pageSize: PAGE_SIZE }, signal, ENTRIES_TIMEOUT_MS),
    staleTime: ANALYTICS_CACHE_MS, refetchOnWindowFocus: false,
    // The backend is often slow on a cold first call and faster on the next, so retry a timeout once.
    retry: (failures, err) => failures < 1 && err.message.includes('timed out'), retryDelay: 500,
  });
  const setPage = (nextPage: number) => {
    const next = new URLSearchParams(params); next.set('siteId', site.siteId); next.set('page', String(nextPage)); setParams(next);
  };
  const at = (v: number | null | undefined) => v == null ? '--' : new Intl.DateTimeFormat('en-US', {
    timeZone: site.timezone, hour: '2-digit', minute: '2-digit', hour12: true,
  }).format(new Date(v));
  const gender = (value: string | null | undefined) => {
    const normalized = value?.trim().toLowerCase();
    return normalized === 'male' ? 'Male' : normalized === 'female' ? 'Female' : value || '--';
  };
  const dwell = (minutes: number | null | undefined) => {
    if (minutes == null) return '--';
    const total = Math.round(minutes);
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  };
  const pageNumbers = [...new Set([1, page - 1, page, page + 1, data?.totalPages ?? 1])]
    .filter(n => n > 0 && n <= (data?.totalPages ?? 1)).sort((a, b) => a - b);
  if (!data) return <section className="panel">{error
    ? <ErrorState title="Couldn’t load entries" message={error.message} retry={() => refetch()} retrying={isFetching}>
      {page > 1 && <button type="button" className="secondary-button" onClick={() => setPage(page - 1)}>Previous page</button>}
    </ErrorState>
    : <LoadingState label="Loading entries" variant="table" />}</section>;
  return <section className="entries-section">
    <h2 className="sr-only">Today’s entries ({data.totalRecords.toLocaleString()})</h2>
    {error && <div className="panel"><ErrorState title="Couldn’t load page" message={error.message} retry={() => refetch()} retrying={isFetching} /></div>}
    <div className="table-region">
    {isPlaceholderData && <div className="table-loading" role="status">Loading page {page}… <StillLoading key={page} /></div>}
    <div className="table-shell" aria-busy={isPlaceholderData}>
    <div className="scroll"><table>
      <thead><tr>{['Name', 'Sex', 'Entry', 'Exit', 'Dwell Time'].map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
      <tbody>{data.records.map(r => <tr key={r.personId + r.entryUtc}>
        <td><span className="visitor"><span className="avatar" aria-hidden="true">{r.personName.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()}</span>{r.personName}</span></td>
        <td>{gender(r.gender)}</td><td>{at(r.entryUtc)}</td><td>{at(r.exitUtc)}</td><td>{dwell(r.dwellMinutes)}</td>
      </tr>)}</tbody>
    </table></div>
    {!data.records.length && <p className="empty-state">No visitors found for this page.</p>}
    </div>
    </div>
    <nav className="pagination" aria-label="Entries pages">
      <button aria-label="Previous page" disabled={isPlaceholderData || page <= 1} onClick={() => setPage(page - 1)}>‹</button>
      {pageNumbers.map((n, index) => <span key={n}>
        {index > 0 && n > pageNumbers[index - 1] + 1 && <span aria-hidden="true">…</span>}
        <button className={n === page ? 'selected' : ''} aria-current={n === page ? 'page' : undefined} disabled={isPlaceholderData} onClick={() => setPage(n)}>{n}</button>
      </span>)}
      <button aria-label="Next page" disabled={isPlaceholderData || page >= data.totalPages} onClick={() => setPage(page + 1)}>›</button>
    </nav>
  </section>;
}
