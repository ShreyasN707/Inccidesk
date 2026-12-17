import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api.js';
import { Async, Empty, SeverityBadge, StatusBadge, ago } from '../components.jsx';

const Card = ({ label, value, note }) => (
  <div className="card"><div className="num">{value}</div><div>{label}</div>{note && <div className="muted">{note}</div>}</div>
);

export default function Dashboard() {
  const q = useQuery({ queryKey: ['dashboard'], queryFn: async () => (await api.get('/dashboard')).data, refetchInterval: 30000 });
  return (
    <>
      <h1>Dashboard</h1>
      <Async query={q}>
        {(d) => (
          <>
            <div className="cards">
              <Card label="Open incidents" value={d.open.total} note={`P1 ${d.open.P1} · P2 ${d.open.P2} · P3 ${d.open.P3}`} />
              <Card label="Unassigned" value={d.unassigned} note="need an owner" />
              <Card label="Avg. time to resolve" value={d.mttrMinutes == null ? '–' : `${d.mttrMinutes}m`} note="last 7 days" />
              <Card label="Alerts" value={d.alerts24h} note="last 24 hours" />
            </div>

            <h2>Active incidents</h2>
            {d.active.length === 0 ? <Empty>Nothing is broken right now.</Empty> : (
              <table>
                <thead><tr><th>Incident</th><th>Service</th><th>Severity</th><th>Status</th><th>Owner</th><th>Alerts</th><th>Last seen</th></tr></thead>
                <tbody>
                  {d.active.map((i) => (
                    <tr key={i._id}>
                      <td><Link to={`/incidents/${i._id}`}>{i.title}</Link></td>
                      <td>{i.service}</td>
                      <td><SeverityBadge value={i.severity} /></td>
                      <td><StatusBadge value={i.status} /></td>
                      <td>{i.assignee?.name || <span className="warn">Unassigned</span>}</td>
                      <td>{i.alertCount}</td>
                      <td>{ago(i.lastSeenAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            <h2>Noisiest services (7 days)</h2>
            {d.noisy.length === 0 ? <Empty>No alerts received yet.</Empty> : (
              <ul className="plain">
                {d.noisy.map((n) => (
                  <li key={n.service}><strong>{n.service}</strong>: {n.alerts} alerts collapsed into {n.incidents} incident{n.incidents === 1 ? '' : 's'}</li>
                ))}
              </ul>
            )}
          </>
        )}
      </Async>
    </>
  );
}
