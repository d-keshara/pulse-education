import { useState } from 'react';
import { Button, Card, Field, Page, useToast } from '@demo/shell';
import { store } from '../../data/store.ts';
import { useModel } from '../model.tsx';
import { stampLabel } from '../format.ts';

export function SettingsPage() {
  const m = useModel();
  const toast = useToast();
  const s = m.doc.settings;
  const [f, setF] = useState({ dueDay: s.dueDay, graceDays: s.graceDays, reminderEveryDays: s.reminderEveryDays });
  const num = (k: keyof typeof f) => (e: { target: { value: string } }) => setF(v => ({ ...v, [k]: Number(e.target.value.replace(/\D/g, '')) || 0 }));

  return (
    <Page title="Settings">
      <div className="set-grid">
        <Card title="Fee rules">
          <Field label="Fees are due on day" hint="Each month's fee is due on this day of that month."><input inputMode="numeric" value={f.dueDay} onChange={num('dueDay')} /></Field>
          <Field label="Grace days for lessons" hint="Recordings stay open this many days after the due date, then lock until paid."><input inputMode="numeric" value={f.graceDays} onChange={num('graceDays')} /></Field>
          <Field label="Remind again after (days)"><input inputMode="numeric" value={f.reminderEveryDays} onChange={num('reminderEveryDays')} /></Field>
          <Button kind="fill" onClick={async () => { await store.updateSettings({ ...f, dueDay: Math.min(28, Math.max(1, f.dueDay)) }); toast('Settings saved'); }}>Save</Button>
        </Card>
        <Card title="Institute">
          <dl className="kv">
            <dt>Name</dt><dd>{s.brand.name}</dd>
            <dt>Address</dt><dd>{s.address}</dd>
            <dt>Hours</dt><dd>{s.hours}</dd>
            <dt>Receipts</dt><dd>{s.receiptPrefix}-YYMM-0001</dd>
            <dt>Index numbers</dt><dd>{s.indexPrefix}-0001</dd>
          </dl>
          <p className="muted small">In a real system the data lives in the institute's own Supabase account, with an encrypted backup to their Google Drive every night.</p>
        </Card>
        <Card title="Activity log" extra={<span>who did what</span>} className="span2">
          {m.doc.audit.length ? (
            <div className="plist">
              {m.doc.audit.slice(0, 20).map((a, i) => <div key={i}><span>{a.action}<small>{a.detail}</small></span><span className="end muted small">{a.actor} · {stampLabel(a.at)}</span></div>)}
            </div>
          ) : <p className="muted small">Payments, voids, admissions and published results are recorded here.</p>}
        </Card>
      </div>
    </Page>
  );
}
