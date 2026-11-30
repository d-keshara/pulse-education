// Dialogs used from several pages: take a payment, send reminders.

import { useMemo, useState } from 'react';
import { Button, Field, Modal, Segmented, WaBubble, useToast } from '@demo/shell';
import { colomboNow, rupees, type PayMethod } from '@demo/engine-membership';
import { templates } from '@demo/notify';
import { store } from '../../data/store.ts';
import { useModel } from '../model.tsx';
import { lkr, month, methodLabel, timeLabel } from '../format.ts';

/**
 * "Mark paid": settles the chosen fees in full, or (Custom amount) spreads a
 * cash amount over the oldest open months, the way the office actually works.
 */
export function PayDialog({ studentId, feeIds, onClose, onDone }: {
  studentId: string; feeIds?: string[]; onClose: () => void; onDone?: (paymentId: string) => void;
}) {
  const m = useModel();
  const toast = useToast();
  const student = m.studentById.get(studentId)!;
  const open = m.feesOf(studentId).filter(b => b.balance > 0);
  const [chosen, setChosen] = useState<Set<string>>(new Set(feeIds ?? open.map(b => b.fee.id)));
  const [mode, setMode] = useState<'fees' | 'amount'>('fees');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PayMethod>('cash');
  const [busy, setBusy] = useState(false);
  const total = open.filter(b => chosen.has(b.fee.id)).reduce((t, b) => t + b.balance, 0);
  const owed = open.reduce((t, b) => t + b.balance, 0);
  const custom = rupees(Number(amount) || 0);

  async function save() {
    setBusy(true);
    try {
      const p = await store.recordPayment(mode === 'fees'
        ? { studentId, method, receivedBy: 'Office', feeIds: [...chosen] }
        : { studentId, method, receivedBy: 'Office', amount: custom });
      toast(<>Receipt <b>{p.receiptNo}</b> · {lkr(p.amount)} · WhatsApp receipt sent</>);
      onDone?.(p.id);
      onClose();
    } catch (e) {
      toast((e as Error).message, 'err');
      setBusy(false);
    }
  }

  return (
    <Modal title={`Take payment · ${student.name}`} onClose={onClose}
      foot={<>
        <Button kind="ghost" onClick={onClose}>Cancel</Button>
        <Button kind="fill" icon="check" disabled={busy || (mode === 'fees' ? total === 0 : custom <= 0 || custom > owed)} onClick={save}>
          Record {lkr(mode === 'fees' ? total : custom)}
        </Button>
      </>}>
      <p className="muted">{student.indexNo} · owes {lkr(owed)} in total</p>
      <Segmented value={mode} onChange={setMode} options={[{ value: 'fees', label: 'Pick months' }, { value: 'amount', label: 'Custom amount' }]} />
      {mode === 'fees' ? (
        <div className="pick">
          {open.map(b => {
            const k = m.classById.get(b.fee.classId)!;
            const on = chosen.has(b.fee.id);
            return (
              <button key={b.fee.id} className={on ? 'on' : ''} onClick={() => setChosen(s => { const n = new Set(s); on ? n.delete(b.fee.id) : n.add(b.fee.id); return n; })}>
                <span className={`cb${on ? ' on' : ''}`}>{on && '✓'}</span>
                <span>{k.title}<small>{month(b.fee.period, 'long')} {b.fee.period.slice(0, 4)}{b.paid ? ` · part paid ${lkr(b.paid)}` : ''}</small></span>
                <b>{lkr(b.balance)}</b>
              </button>
            );
          })}
          {!open.length && <p className="muted">Nothing owed. All fees are paid.</p>}
        </div>
      ) : (
        <Field label="Amount received (LKR)" hint="Clears the oldest months first. A part payment leaves the rest due.">
          <input inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value.replace(/[^\d.]/g, ''))} placeholder="e.g. 3000" />
        </Field>
      )}
      <Field label="Paid by">
        <Segmented value={method} onChange={setMethod}
          options={(['cash', 'card', 'lankaqr', 'bank'] as PayMethod[]).map(v => ({ value: v, label: methodLabel[v] }))} />
      </Field>
    </Modal>
  );
}

export function ReminderDialog({ studentIds, onClose }: { studentIds: string[]; onClose: () => void }) {
  const m = useModel();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const targets = useMemo(() => studentIds
    .map(id => ({ s: m.studentById.get(id)!, open: m.feesOf(id).filter(b => b.balance > 0 && m.today > b.fee.dueOn) }))
    .filter(t => t.s && t.open.length), [studentIds, m]);
  const first = targets[0];
  const preview = first && templates.fee_reminder(m.doc.settings.brand, {
    name: first.s.name, indexNo: first.s.indexNo,
    lines: [...first.open.reduce((map, b) => {
      const k = m.classById.get(b.fee.classId)!;
      const line = map.get(k.id) ?? { subject: k.title, periods: [] as string[], amount: 0 };
      line.periods.push(b.fee.period);
      line.amount += b.balance;
      return map.set(k.id, line);
    }, new Map<string, { subject: string; periods: string[]; amount: number }>()).values()],
  });
  const total = targets.reduce((t, x) => t + x.open.reduce((a, b) => a + b.balance, 0), 0);

  return (
    <Modal title="Send fee reminders" onClose={onClose} foot={<>
      <Button kind="ghost" onClick={onClose}>Cancel</Button>
      <Button kind="wa" icon="whatsapp" disabled={busy || !targets.length} onClick={async () => {
        setBusy(true);
        const sent = await store.sendReminders(targets.map(t => t.s.id));
        toast(`${sent.length} WhatsApp reminders sent (demo preview)`);
        onClose();
      }}>Send {targets.length} on WhatsApp</Button>
    </>}>
      {targets.length ? <>
        <p className="muted">{targets.length} students owe {lkr(total)} past the due date. Each gets one message listing their own months.</p>
        {preview && <WaBubble from={m.doc.settings.brand.name} to={first.s.phone} body={preview} time={timeLabel(colomboNow().time)} />}
        <p className="muted small">Real system: sent as a WhatsApp utility message (about LKR 0.70 each), SMS if the number has no WhatsApp.</p>
      </> : <p className="muted">None of the selected students has an overdue fee.</p>}
    </Modal>
  );
}
