import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errMsg } from '../api.js';
import { Async, Empty, ago } from '../components.jsx';

export default function ApiKeys() {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [created, setCreated] = useState(null);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState('');

  const q = useQuery({ queryKey: ['api-keys'], queryFn: async () => (await api.get('/api-keys')).data });

  const create = useMutation({
    mutationFn: () => api.post('/api-keys', { name }),
    onSuccess: (res) => {
      setErr('');
      setName('');
      setCopied(false);
      setCreated(res.data);
      qc.invalidateQueries({ queryKey: ['api-keys'] });
    },
    onError: (e) => setErr(errMsg(e)),
  });

  const revoke = useMutation({
    mutationFn: (id) => api.delete(`/api-keys/${id}`),
    onSuccess: () => {
      setErr('');
      qc.invalidateQueries({ queryKey: ['api-keys'] });
    },
    onError: (e) => setErr(errMsg(e)),
  });

  const copy = () => {
    if (!created) return;
    navigator.clipboard?.writeText(created.key).then(() => setCopied(true), () => {});
  };

  return (
    <>
      <h1>API keys</h1>
      <form className="inline" onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
        <input placeholder="Key name (e.g. Prometheus)" value={name} onChange={(e) => setName(e.target.value)} required />
        <button className="primary" disabled={create.isPending}>Create key</button>
      </form>

      {created && (
        <div className="card">
          <p><strong>API key created for {created.name}</strong></p>
          <p className="warn">Copy this now, it will not be shown again.</p>
          <div className="actions">
            <code>{created.key}</code>
            <button type="button" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
            <button type="button" onClick={() => setCreated(null)}>Dismiss</button>
          </div>
        </div>
      )}

      {err && <p className="error">{err}</p>}

      <Async query={q}>
        {(items) => (items.length === 0 ? <Empty>No API keys yet</Empty> : (
          <table>
            <thead><tr><th>Name</th><th>Key</th><th>Created</th><th>Last used</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {items.map((k) => (
                <tr key={k._id}>
                  <td>{k.name}</td>
                  <td><code>{k.prefix}…</code></td>
                  <td>{ago(k.createdAt)}</td>
                  <td>{k.lastUsedAt ? ago(k.lastUsedAt) : <span className="muted">never</span>}</td>
                  <td>{k.revokedAt ? <span className="badge">revoked</span> : <span className="badge s-resolved">active</span>}</td>
                  <td>
                    {!k.revokedAt && (
                      <button
                        disabled={revoke.isPending}
                        onClick={() => window.confirm(`Revoke API key "${k.name}"?`) && revoke.mutate(k._id)}
                      >
                        Revoke
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </Async>
    </>
  );
}
