import { useState } from 'react';
import { Card, Chips, Empty, Page, Pill, WaBubble } from '@demo/shell';
import { smsParts } from '@demo/notify';
import { useModel } from '../model.tsx';
import { stampLabel, timeLabel } from '../format.ts';

const labels: Record<string, string> = {
  fee_reminder: 'Fee reminder', receipt: 'Receipt', welcome: 'Welcome', application_received: 'Application', results: 'Results', class_notice: 'Notice',
};

export function Messages() {
  const m = useModel();
  const [kind, setKind] = useState('all');
  const list = m.doc.messages.filter(x => kind === 'all' || x.template === kind);
  const [sel, setSel] = useState<string | null>(null);
  const current = list.find(x => x.id === sel) ?? list[0];
  const thisMonth = m.doc.messages.filter(x => x.at.startsWith(m.period));
  const utility = thisMonth.length;

  return (
    <Page title="Messages" sub={<span className="muted">Outbox · WhatsApp first, SMS fallback</span>}>
      <div className="stats">
        <div className="stat"><span>Sent this month</span><b>{thisMonth.length}</b></div>
        <div className="stat g"><span>WhatsApp cost (real system)</span><b>≈ LKR {(utility * 0.7).toFixed(0)}</b><small>utility messages ≈ LKR 0.70 each</small></div>
        <div className="stat"><span>Same as SMS</span><b>≈ LKR {thisMonth.reduce((t, x) => t + smsParts(x.body) * 0.6, 0).toFixed(0)}</b><small>{thisMonth.reduce((t, x) => t + smsParts(x.body), 0)} SMS parts</small></div>
      </div>
      <Chips value={kind} onChange={setKind} options={[{ value: 'all', label: 'All' }, ...Object.entries(labels).map(([value, label]) => ({ value, label }))]} />
      {list.length ? (
        <div className="split">
          <div className="tbl"><div className="tbl-scroll">
            {list.map(x => {
              const s = x.studentId ? m.studentById.get(x.studentId) : undefined;
              return (
                <div key={x.id} className={`tr msg-row click${current?.id === x.id ? ' sel' : ''}`} onClick={() => setSel(x.id)}>
                  <span>{s?.name ?? x.to}<small>{x.body.slice(0, 70)}…</small></span>
                  <span className="end"><Pill tone="mute">{labels[x.template]}</Pill><small>{stampLabel(x.at)}</small></span>
                </div>
              );
            })}
          </div></div>
          {current && (
            <Card title={labels[current.template]} extra={<span>{stampLabel(current.at)}</span>}>
              <WaBubble from={m.doc.settings.brand.name} to={current.to} body={current.body} time={timeLabel(current.at.slice(11, 16))} />
              <p className="muted small">{current.body.length} characters · {smsParts(current.body)} SMS part{smsParts(current.body) > 1 ? 's' : ''} if sent as SMS. Demo: shown here only, nothing was sent.</p>
            </Card>
          )}
        </div>
      ) : <Card><Empty icon="messages">No messages yet. Take a payment, send reminders or approve an application.</Empty></Card>}
    </Page>
  );
}
