import { errMsg } from './api.js';

export const SeverityBadge = ({ value }) => <span className={`badge ${value}`}>{value}</span>;
export const StatusBadge = ({ value }) => <span className={`badge s-${value}`}>{value}</span>;

export const ago = (date) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(date)) / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  return m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`;
};

// One place for loading / error states so every page handles them the same way.
export function Async({ query, children }) {
  if (query.isLoading) return <p className="muted">Loading…</p>;
  if (query.isError) {
    return (
      <div className="error">
        <p>{errMsg(query.error)}</p>
        <button onClick={() => query.refetch()}>Try again</button>
      </div>
    );
  }
  return children(query.data);
}

export const Empty = ({ children }) => <p className="empty">{children}</p>;
