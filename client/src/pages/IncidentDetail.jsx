import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Markdown from 'react-markdown';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errMsg } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Async, SeverityBadge, StatusBadge, ago } from '../components.jsx';

const describe = (t) => {
  const d = t.data || {};
  switch (t.type) {
    case 'created': return `Incident created (${d.source})`;
    case 'status': return `Status changed to ${d.to}${d.note ? `: ${d.note}` : ''}`;
    case 'assigned': return d.to ? `Assigned to ${d.name}` : 'Unassigned';
    case 'severity': return `Severity ${d.auto ? 'escalated automatically' : 'changed'} to ${d.to}`;
    case 'comment': return d.text;
    default: return t.type;
  }
};

export default function IncidentDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const qc = useQueryClient();
  const isAdmin = user.role === 'admin';
  const [msg, setMsg] = useState('');
  const [note, setNote] = useState('');
  const [text, setText] = useState('');

  const q = useQuery({ queryKey: ['incident', id], queryFn: async () => (await api.get(`/incidents/${id}`)).data });
  const users = useQuery({ queryKey: ['users'], queryFn: async () => (await api.get('/users')).data, enabled: isAdmin });

  const refresh = () => ['incident', 'incidents', 'dashboard'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  const act = useMutation({
    mutationFn: ({ method = 'patch', path, body }) => api[method](`/incidents/${id}/${path}`, body),
    onSuccess: () => { setMsg(''); refresh(); },
    onError: (e) => { setMsg(errMsg(e)); refresh(); }, // e.g. 409: someone else changed it, so reload
  });
  const run = (path, body, method) => act.mutate({ path, body, method });

  return (
    <Async query={q}>
      {(inc) => {
        return (
          <>
            <p><Link to="/incidents">← All incidents</Link></p>
            <h1>{inc.title}</h1>
            <p>
              <SeverityBadge value={inc.severity} /> <StatusBadge value={inc.status} /> · {inc.service} ·{' '}
              {inc.alertCount} alert{inc.alertCount === 1 ? '' : 's'} · last seen {ago(inc.lastSeenAt)} ·{' '}
              owner: {inc.assignee?.name || <span className="warn">unassigned</span>}
              {inc.previousIncidentId && <> · <Link to={`/incidents/${inc.previousIncidentId}`}>previous occurrence</Link></>}
            </p>
            {inc.resolutionNote && <p className="ok">Resolved: {inc.resolutionNote}</p>}
            {msg && <p className="error">{msg}</p>}

            <div className="actions">
              {inc.status === 'open' && <button disabled={act.isPending} onClick={() => run('status', { to: 'acknowledged' })}>Acknowledge</button>}
              {inc.isActive && !inc.assignee && <button disabled={act.isPending} onClick={() => run('assign', { assigneeId: user.id })}>Take it</button>}
              {inc.isActive && isAdmin && (
                <>
                  <select value={inc.assignee?._id || ''} disabled={act.isPending} onChange={(e) => run('assign', { assigneeId: e.target.value || null })}>
                    <option value="">Unassigned</option>
                    {(users.data || []).map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
                  </select>
                  <select value={inc.severity} disabled={act.isPending} onChange={(e) => run('severity', { severity: e.target.value })}>
                    <option>P1</option><option>P2</option><option>P3</option>
                  </select>
                </>
              )}
              {inc.status === 'resolved' && isAdmin && <button disabled={act.isPending} onClick={() => run('status', { to: 'open' })}>Reopen</button>}
            </div>
            {inc.isActive && (
              <form className="inline" onSubmit={(e) => { e.preventDefault(); run('status', { to: 'resolved', note }); setNote(''); }}>
                <input placeholder="What fixed it? (required)" value={note} onChange={(e) => setNote(e.target.value)} required />
                <button className="primary" disabled={act.isPending}>Resolve</button>
              </form>
            )}

            <div className="two-col">
              <section>
                <h2>Timeline</h2>
                <form className="inline" onSubmit={(e) => { e.preventDefault(); run('comments', { text }, 'post'); setText(''); }}>
                  <input placeholder="Add a comment" value={text} onChange={(e) => setText(e.target.value)} required />
                  <button disabled={act.isPending}>Comment</button>
                </form>
                <ul className="timeline">
                  {[...inc.timeline].reverse().map((t, i) => (
                    <li key={i}>
                      <span className="muted">{ago(t.at)} · {t.by?.name || 'system'}</span>
                      <div>{describe(t)}</div>
                    </li>
                  ))}
                </ul>
              </section>
              <section>
                <h2>Runbook</h2>
                {inc.runbook ? (
                  <>
                    <h3>{inc.runbook.title}</h3>
                    <Markdown>{inc.runbook.steps}</Markdown>
                  </>
                ) : (
                  <p className="empty">
                    No runbook for this service yet.{' '}
                    {isAdmin && <Link to={`/runbooks/new?service=${encodeURIComponent(inc.service)}&title=${encodeURIComponent(inc.title)}`}>Write one</Link>}
                  </p>
                )}
              </section>
            </div>
          </>
        );
      }}
    </Async>
  );
}
