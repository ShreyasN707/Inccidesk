import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errMsg } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Async, Empty } from '../components.jsx';

export default function Users() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [err, setErr] = useState('');

  const q = useQuery({ queryKey: ['users'], queryFn: async () => (await api.get('/users')).data });

  const patch = useMutation({
    mutationFn: ({ id, body }) => api.patch(`/users/${id}`, body),
    onSuccess: () => {
      setErr('');
      qc.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (e) => {
      setErr(errMsg(e));
      if ([400, 409].includes(e.response?.status)) qc.invalidateQueries({ queryKey: ['users'] });
    },
  });

  return (
    <>
      <h1>Users</h1>
      <p className="muted">Deactivated users are hidden here. Reactivation is not supported yet.</p>
      {err && <p className="error">{err}</p>}

      <Async query={q}>
        {(items) => (items.length === 0 ? <Empty>No active users.</Empty> : (
          <table>
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th></th></tr></thead>
            <tbody>
              {items.map((u) => {
                const isSelf = u._id === user.id;
                return (
                  <tr key={u._id}>
                    <td>{u.name} {isSelf && <span className="muted">You</span>}</td>
                    <td>{u.email}</td>
                    <td>
                      <select
                        value={u.role}
                        disabled={isSelf || patch.isPending}
                        onChange={(e) => patch.mutate({ id: u._id, body: { role: e.target.value } })}
                      >
                        <option value="engineer">engineer</option>
                        <option value="admin">admin</option>
                      </select>
                    </td>
                    <td>
                      <button
                        disabled={isSelf || patch.isPending}
                        onClick={() => window.confirm('They will be signed out and can no longer log in') && patch.mutate({ id: u._id, body: { isActive: false } })}
                      >
                        Deactivate
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ))}
      </Async>
    </>
  );
}
