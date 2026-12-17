import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api.js';
import { Async, Empty, SeverityBadge, StatusBadge, ago } from '../components.jsx';

export default function Incidents() {
  const [f, setF] = useState({ status: 'active', severity: '', assignee: '', q: '', page: 1 });
  const change = (k) => (e) => setF({ ...f, [k]: e.target.value, page: 1 });
  const params = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== ''));
  const q = useQuery({ queryKey: ['incidents', params], queryFn: async () => (await api.get('/incidents', { params })).data });

  return (
    <>
      <h1>Incidents</h1>
      <div className="filters">
        <select value={f.status} onChange={change('status')}>
          <option value="active">Active</option><option value="open">Open</option><option value="acknowledged">Acknowledged</option>
          <option value="resolved">Resolved</option><option value="all">All</option>
        </select>
        <select value={f.severity} onChange={change('severity')}>
          <option value="">Any severity</option><option>P1</option><option>P2</option><option>P3</option>
        </select>
        <select value={f.assignee} onChange={change('assignee')}>
          <option value="">Anyone</option><option value="me">Assigned to me</option><option value="none">Unassigned</option>
        </select>
        <input placeholder="Search title" value={f.q} onChange={change('q')} />
      </div>
      <Async query={q}>
        {({ items, total, page, limit }) => (items.length === 0 ? <Empty>No incidents match these filters.</Empty> : (
          <>
            <table>
              <thead><tr><th>Incident</th><th>Service</th><th>Severity</th><th>Status</th><th>Owner</th><th>Alerts</th><th>Last seen</th></tr></thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i._id}>
                    <td><Link to={`/incidents/${i._id}`}>{i.title}</Link></td>
                    <td>{i.service}</td>
                    <td><SeverityBadge value={i.severity} /></td>
                    <td><StatusBadge value={i.status} /></td>
                    <td>{i.assignee?.name || '–'}</td>
                    <td>{i.alertCount}</td>
                    <td>{ago(i.lastSeenAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="pager">
              <button disabled={page <= 1} onClick={() => setF({ ...f, page: page - 1 })}>Previous</button>
              Page {page} of {Math.ceil(total / limit)} ({total} total)
              <button disabled={page * limit >= total} onClick={() => setF({ ...f, page: page + 1 })}>Next</button>
            </p>
          </>
        ))}
      </Async>
    </>
  );
}
