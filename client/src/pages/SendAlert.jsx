import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, errMsg } from '../api.js';

// Creates an incident the same way a monitoring tool would. Send a burst of N identical
// alerts to watch them collapse into one incident.
export default function SendAlert() {
  const qc = useQueryClient();
  const [f, setF] = useState({ service: 'payment-api', title: 'High error rate', severity: 'P2', message: '', count: 1 });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const send = useMutation({
    mutationFn: async () => {
      const { count, ...body } = f;
      const results = await Promise.all(Array.from({ length: Number(count) }, () => api.post('/incidents', body)));
      return results[results.length - 1].data;
    },
    onSuccess: () => qc.invalidateQueries(),
  });

  return (
    <>
      <h1>Send alert</h1>
      <p className="muted">Monitoring tools normally call <code>POST /api/v1/alerts</code>. This form does the same thing so you can try it.</p>
      <form className="stack narrow-form" onSubmit={(e) => { e.preventDefault(); send.mutate(); }}>
        <label>Service<input value={f.service} onChange={set('service')} required /></label>
        <label>Alert title<input value={f.title} onChange={set('title')} required /></label>
        <label>Severity<select value={f.severity} onChange={set('severity')}><option>P1</option><option>P2</option><option>P3</option></select></label>
        <label>Message<input value={f.message} onChange={set('message')} /></label>
        <label>Send this alert how many times?<input type="number" min="1" max="50" value={f.count} onChange={set('count')} /></label>
        <button className="primary" disabled={send.isPending}>{send.isPending ? 'Sending…' : 'Send'}</button>
      </form>
      {send.isError && <p className="error">{errMsg(send.error)}</p>}
      {send.isSuccess && (
        <p className="ok">
          Done. <Link to={`/incidents/${send.data.incidentId}`}>View the incident</Link>: it now holds {send.data.alertCount} alert{send.data.alertCount === 1 ? '' : 's'}.
        </p>
      )}
    </>
  );
}
