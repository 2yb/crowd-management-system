import { AlertCircle, LoaderCircle, RotateCw } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

export function StillLoading({ active = true }: { active?: boolean }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!active) { setSlow(false); return; }
    const timer = setTimeout(() => setSlow(true), 5_000);
    return () => clearTimeout(timer);
  }, [active]);
  return slow && active ? <span className="still-loading" role="status">Still loading…</span> : null;
}

export function LoadingState({ label, variant = 'page' }: { label: string; variant?: 'page' | 'stat' | 'chart' | 'table' }) {
  return <div className={`loading-state loading-${variant}`} role="status" aria-label={label}>
    <span className="sr-only">{label}</span>
    <div className="skeleton skeleton-short" aria-hidden="true" />
    <div className="skeleton skeleton-long" aria-hidden="true" />
    {(variant === 'chart' || variant === 'table') && <div className="skeleton skeleton-content" aria-hidden="true" />}
    <StillLoading />
  </div>;
}

export function ErrorState({ title, message, retry, retrying = false, children }: {
  title: string; message: string; retry: () => void; retrying?: boolean; children?: ReactNode;
}) {
  return <div className="error-state" role="alert">
    <AlertCircle size={19} aria-hidden="true" />
    <div className="error-content">
      <strong>{title}</strong>
      <p>{message}</p>
      <div className="error-actions">
        <button type="button" className="retry-button" disabled={retrying} onClick={retry}>
          {retrying ? <LoaderCircle className="spinner" size={15} aria-hidden="true" /> : <RotateCw size={15} aria-hidden="true" />}
          {retrying ? 'Retrying…' : 'Retry'}
        </button>
        {children}
      </div>
      <StillLoading active={retrying} />
    </div>
  </div>;
}
