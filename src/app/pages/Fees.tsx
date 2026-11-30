import { useMemo, useState } from 'react';
import {
  Avatar, Button, Card, Chips, HBars, Meter, Page, Pill, Search, Segmented, Stat, WaBubble, initialsOf, useSelection,
} from '@demo/shell';
import { addMonths, collection, collectionByClass, dailyIncome, type FeeBalance } from '@demo/engine-membership';
import { avatarColor, colorFor } from '../../config.ts';
import { useModel } from '../model.tsx';
import { lkr, lkrShort, month, stampLabel, timeLabel } from '../format.ts';
import { PayDialog, ReminderDialog } from '../parts/dialogs.tsx';

type Row = {
  studentId: string;
  name: string;
  indexNo: string;
  phone: string;
  classes: string[];
  free: boolean;
  half: boolean;
  fees: FeeBalance[]; // this period, filtered class
  history: ('p' | 'u' | 'part' | 'f' | 'n')[];
  balance: number;
  overdue: boolean;
  receipt?: string;
};

export function Fees({ openStudent }: { openStudent: (id: string) => void }) {
  const m = useModel();
  const [period, setPeriod] = useState(m.period);
  const [klass, setKlass] = useState('all');
  const [onlyUnpaid, setOnlyUnpaid] = useState(false);
  const [q, setQ] = useState('');
  const [paying, setPaying] = useState<{ studentId: string; feeIds?: string[] } | null>(null);
  const [remind, setRemind] = useState<string[] | null>(null);
  const sel = useSelection<string>();

  const periods = [-3, -2, -1, 0].map(n => addMonths(m.period, n));
  const hist = [-2, -1, 0].map(n => addMonths(period, n));

  const rows = useMemo<Row[]>(() => {
    const out = new Map<string, Row>();
    for (const e of m.doc.enrollments) {
      if (klass !== 'all' && e.classId !== klass) continue;
      if (e.fromPeriod > period || (e.toPeriod && period > e.toPeriod)) continue;
      const s = m.studentById.get(e.studentId);
      if (!s) continue;
      let r = out.get(s.id);
      if (!r) {
        r = { studentId: s.id, name: s.name, indexNo: s.indexNo, phone: s.phone, classes: [], free: false, half: false, fees: [], history: [], balance: 0, overdue: false };
        out.set(s.id, r);
      }
      r.classes.push(m.classById.get(e.classId)?.title ?? '');
      if (e.concession === 'free') r.free = true;
      if (e.concession === 'half') r.half = true;
    }
    for (const r of out.values()) {
      const mine = m.feesOf(r.studentId).filter(b => klass === 'all' || b.fee.classId === klass);
      r.fees = mine.filter(b => b.fee.period === period);
      r.balance = r.fees.reduce((t, b) => t + b.balance, 0);
      r.overdue = r.fees.some(b => b.status === 'overdue' || (b.status === 'part' && m.today > b.fee.dueOn));
      r.history = hist.map(p => {
        const f = mine.filter(b => b.fee.period === p);
        if (!f.length) return r.free ? 'f' : 'n';
        if (f.every(b => b.status === 'paid')) return 'p';
        return f.some(b => b.paid > 0) ? 'part' : 'u';
      });
      if (r.fees.length && r.balance === 0) {
        const feeIds = new Set(r.fees.map(b => b.fee.id));
        const pay = [...m.doc.payments].reverse().find(p => !p.voidedAt && p.allocations.some(a => feeIds.has(a.feeId)));
        r.receipt = pay?.receiptNo;
      }
    }
    const needle = q.trim().toLowerCase();
    return [...out.values()]
      .filter(r => !onlyUnpaid || r.balance > 0)
      .filter(r => !needle || r.name.toLowerCase().includes(needle) || r.indexNo.toLowerCase().includes(needle) || r.phone.replace(/\s/g, '').includes(needle.replace(/\s/g, '')))
      .sort((a, b) => Number(b.balance > 0) - Number(a.balance > 0) || Number(b.overdue) - Number(a.overdue) || a.name.localeCompare(b.name));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m, period, klass, onlyUnpaid, q]);

  const scope = [...m.bal.values()].filter(b => klass === 'all' || b.fee.classId === klass);
  const col = collection(period, scope);
  const billed = rows.filter(r => r.fees.length).length;
  const unpaidRows = rows.filter(r => r.balance > 0);
  const overdueIds = unpaidRows.filter(r => r.overdue).map(r => r.studentId);
  const byClass = collectionByClass(period, m.bal.values());
  const income = dailyIncome(m.period, m.doc.payments).get(m.today) ?? 0;
  const todayPays = m.doc.payments.filter(p => !p.voidedAt && p.at.startsWith(m.today));
  const lastMsg = m.doc.messages[0];
  const activeClasses = m.doc.classes.filter(c => c.active);

  return (
    <Page className="fees" title="Monthly fees"
      sub={<Segmented value={period} onChange={setPeriod} options={periods.map(p => ({ value: p, label: p === m.period ? month(p, 'long') : month(p) }))} />}
      actions={<Button kind="wa" icon="whatsapp" disabled={!overdueIds.length && !sel.size}
        onClick={() => setRemind(sel.size ? sel.ids : overdueIds)}>
        Send reminders ({sel.size || overdueIds.length})
      </Button>}>
      <div className="fees-grid">
        <div className="fees-main">
          <div className="stats">
            <Stat label="Students billed" value={billed} />
            <Stat label="Paid" tone="g" value={billed - unpaidRows.filter(r => r.fees.length).length}
              foot={<Meter pct={billed ? ((billed - unpaidRows.length) / billed) * 100 : 0} />} />
            <Stat label="Unpaid" tone="r" value={unpaidRows.length} foot={<small>{lkr(col.outstanding)} outstanding</small>}
              onClick={() => setOnlyUnpaid(true)} />
            <Stat label={`Collected · ${month(period, 'long')}`} value={lkr(col.collected)} foot={<small>{col.pct}% of {lkr(col.expected)}</small>} />
          </div>
          <div className="tools">
            <Chips value={klass} onChange={v => { setKlass(v); sel.clear(); }}
              options={[{ value: 'all', label: 'All classes' }, ...activeClasses.map(c => ({ value: c.id, label: c.code }))]} />
          </div>
          <div className="tools">
            <button className={`chip${onlyUnpaid ? ' on' : ''}`} onClick={() => setOnlyUnpaid(v => !v)}>Unpaid only</button>
            {sel.size > 0 && <span className="muted">{sel.size} selected · <button className="link" onClick={sel.clear}>clear</button></span>}
            <span className="sp" />
            <Search value={q} onChange={setQ} placeholder="Search name, index or phone" />
          </div>
          <div className="tbl grow">
            <div className="tbl-scroll">
              <div className="tr h fees-row">
                <button className={`cb${unpaidRows.length && unpaidRows.every(r => sel.has(r.studentId)) ? ' on' : ''}`}
                  onClick={() => sel.setAll(unpaidRows.map(r => r.studentId), !unpaidRows.every(r => sel.has(r.studentId)))} aria-label="Select all unpaid" />
                <span>Student</span><span>Class</span><span>{hist.map(p => month(p)).join(' · ')}</span><span>Status</span><span />
              </div>
              {rows.map(r => (
                <div key={r.studentId} className="tr fees-row click" onClick={() => openStudent(r.studentId)}>
                  <button className={`cb${sel.has(r.studentId) ? ' on' : ''}`} onClick={e => { e.stopPropagation(); sel.toggle(r.studentId); }} aria-label="Select" disabled={!r.balance} />
                  <span className="who"><Avatar initials={initialsOf(r.name)} color={avatarColor(r.studentId)} /><span>{r.name}<small>{r.indexNo} · {r.phone}</small></span></span>
                  <span className="ellipsis">{r.classes.join(', ')}<small>{r.fees.length ? lkr(r.fees.reduce((t, b) => t + b.fee.amount, 0)) : r.free ? 'Free card' : 'Not billed'}{r.half ? ' · half card' : ''}</small></span>
                  <span className="dots">{r.history.map((h, i) => <i key={i} className={h} title={month(hist[i]!, 'long')}>{month(hist[i]!).slice(0, 1)}</i>)}</span>
                  <span>{!r.fees.length ? <Pill tone="info">{r.free ? 'Free card' : '—'}</Pill>
                    : r.balance === 0 ? <Pill tone={r.half ? 'info' : 'paid'}>{r.half ? 'Paid · Half' : 'Paid'}</Pill>
                    : <Pill tone={r.overdue ? 'due' : 'warn'}>{r.overdue ? 'Due' : 'Not yet due'} {lkrShort(r.balance)}</Pill>}</span>
                  <span className="end" onClick={e => e.stopPropagation()}>
                    {r.balance > 0
                      ? <Button className="sm" onClick={() => setPaying({ studentId: r.studentId, feeIds: r.fees.filter(b => b.balance).map(b => b.fee.id) })}>Mark paid<span className="amt">{lkrShort(r.balance)}</span></Button>
                      : r.receipt ? <a className="muted small" href={`#/receipt/${m.doc.payments.find(p => p.receiptNo === r.receipt)?.id}`} target="_blank" rel="noreferrer">Receipt {r.receipt}</a> : null}
                  </span>
                </div>
              ))}
              {!rows.length && <div className="empty"><p>No students match.</p></div>}
            </div>
          </div>
        </div>
        <aside className="fees-rail">
          <Card title="Collection by class" extra={<span>{month(period, 'long')}</span>}>
            <HBars rows={activeClasses
              .map(c => ({ c, v: byClass.get(c.id) }))
              .filter(x => x.v && x.v.expected)
              .sort((a, b) => a.v!.pct - b.v!.pct)
              .slice(0, 7)
              .map(({ c, v }) => ({ label: c.code, value: v!.pct, color: colorFor(c.subject), note: `${lkr(v!.collected)} of ${lkr(v!.expected)}` }))} />
          </Card>
          <Card title="Last message" extra={<span>{lastMsg ? stampLabel(lastMsg.at) : 'none yet'}</span>}>
            {lastMsg
              ? <WaBubble from={m.doc.settings.brand.name} to={lastMsg.to} body={lastMsg.body} time={timeLabel(lastMsg.at.slice(11, 16))} />
              : <p className="muted small">Take a payment or send reminders: the WhatsApp message appears here.</p>}
          </Card>
          <Card title="Today" extra={<span>{todayPays.length} receipts</span>}>
            <dl className="kv">
              <dt>Cash &amp; counter</dt><dd>{lkr(todayPays.filter(p => p.method !== 'online').reduce((t, p) => t + p.amount, 0))}</dd>
              <dt>Online (PayHere)</dt><dd>{lkr(todayPays.filter(p => p.method === 'online').reduce((t, p) => t + p.amount, 0))}</dd>
              <dt>Total</dt><dd><b>{lkr(income)}</b></dd>
            </dl>
          </Card>
        </aside>
      </div>
      {paying && <PayDialog studentId={paying.studentId} feeIds={paying.feeIds} onClose={() => setPaying(null)} onDone={() => sel.clear()} />}
      {remind && <ReminderDialog studentIds={remind} onClose={() => { setRemind(null); sel.clear(); }} />}
    </Page>
  );
}
