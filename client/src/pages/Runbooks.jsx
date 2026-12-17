import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Markdown from 'react-markdown';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errMsg } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Async, Empty } from '../components.jsx';

export function Runbooks() {
  const { user } = useAuth();
  const q = useQuery({ queryKey: ['runbooks'], queryFn: async () => (await api.get('/runbooks')).data });
  return (
    <>
      <h1>Runbooks</h1>
      {user.role === 'admin' && <p><Link to="/runbooks/new">New runbook</Link></p>}
      <Async query={q}>
        {(items) => (items.length === 0 ? <Empty>No runbooks yet.</Empty> : (
          <table>
            <thead><tr><th>Title</th><th>Service</th><th>Applies to</th></tr></thead>
            <tbody>
              {items.map((r) => (
                <tr key={r._id}>
                  <td><Link to={`/runbooks/${r._id}`}>{r.title}</Link></td>
                  <td>{r.service}</td>
                  <td>{r.alertKey || <span className="muted">every alert on this service</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </Async>
    </>
  );
}

export function RunbookForm() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { user } = useAuth();
  const isNew = id === 'new';
  const canEdit = user.role === 'admin';
  const [f, setF] = useState({ title: '', service: sp.get('service') || '', alertTitle: sp.get('title') || '', steps: '' });
  const [error, setError] = useState('');

  const q = useQuery({ queryKey: ['runbook', id], queryFn: async () => (await api.get(`/runbooks/${id}`)).data, enabled: !isNew });
  useEffect(() => {
    if (q.data) setF({ title: q.data.title, service: q.data.service, alertTitle: q.data.alertKey || '', steps: q.data.steps });
  }, [q.data]);

  const done = () => { qc.invalidateQueries({ queryKey: ['runbooks'] }); qc.invalidateQueries({ queryKey: ['incident'] }); nav('/runbooks'); };
  const fail = (e) => {
    const d = e.response?.data?.error?.details;
    setError(d ? d.map((x) => `${x.field}: ${x.message}`).join(', ') : errMsg(e));
  };
  const save = useMutation({ mutationFn: () => (isNew ? api.post('/runbooks', f) : api.put(`/runbooks/${id}`, f)), onSuccess: done, onError: fail });
  const remove = useMutation({ mutationFn: () => api.delete(`/runbooks/${id}`), onSuccess: done, onError: fail });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const body = (
    <>
      <h1>{isNew ? 'New runbook' : f.title || 'Runbook'}</h1>
      {!canEdit ? (
        <>
          <p className="muted">{f.service}{f.alertTitle ? ` · ${f.alertTitle}` : ' · all alerts'}</p>
          <Markdown>{f.steps}</Markdown>
        </>
      ) : (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); setError(''); save.mutate(); }}>
          <label>Title<input value={f.title} onChange={set('title')} required /></label>
          <label>Service<input value={f.service} onChange={set('service')} required /></label>
          <label>Alert title (leave empty to cover every alert on the service)<input value={f.alertTitle} onChange={set('alertTitle')} /></label>
          <label>Steps (markdown)<textarea rows={10} value={f.steps} onChange={set('steps')} required /></label>
          {f.steps && <div className="preview"><span className="muted">Preview</span><Markdown>{f.steps}</Markdown></div>}
          {error && <p className="error">{error}</p>}
          <div className="actions">
            <button className="primary" disabled={save.isPending}>Save runbook</button>
            {!isNew && <button type="button" disabled={remove.isPending} onClick={() => window.confirm('Delete this runbook?') && remove.mutate()}>Delete</button>}
          </div>
        </form>
      )}
    </>
  );
  return isNew ? body : <Async query={q}>{() => body}</Async>;
}
