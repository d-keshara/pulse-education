import { useState } from 'react';
import {
  Avatar, Button, Drawer, Field, Icon, Modal, Pill, Segmented, initialsOf, useToast,
} from '@demo/shell';
import { addMonths, periodRange, rankResults, type Concession } from '@demo/engine-membership';
import { avatarColor, colorFor } from '../../config.ts';
import { store } from '../../data/store.ts';
import { useModel } from '../model.tsx';
import { concessionLabel, dateLabel, lkr, methodLabel, month, stampLabel } from '../format.ts';
import { PayDialog, ReminderDialog } from './dialogs.tsx';
import { QrCode } from './QrCode.tsx';
import { Choice } from './Choice.tsx';

export function StudentDrawer({ studentId, onClose }: { studentId: string; onClose: () => void }) {
  const m = useModel();
  const toast = useToast();
  const s = m.studentById.get(studentId);
  const [paying, setPaying] = useState(false);
  const [remind, setRemind] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const [voiding, setVoiding] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  if (!s) return null;

  const enr = m.enrollmentsOf(s.id);
  const fees = m.feesOf(s.id);
  const owed = m.owed(s.id);
  const pays = m.doc.payments.filter(p => p.studentId === s.id).sort((a, b) => b.at.localeCompare(a.at));
  const months = periodRange(addMonths(m.period, -5), m.period);
  const mySessions = m.doc.sessions.filter(ss => enr.some(e => e.classId === ss.classId && e.fromPeriod <= ss.date.slice(0, 7)));
  const attended = new Set(m.doc.attendance.filter(a => a.studentId === s.id).map(a => a.sessionId));
  const rate = mySessions.length ? Math.round((mySessions.filter(x => attended.has(x.id)).length / mySessions.length) * 100) : 0;
  const results = m.doc.exams.filter(x => x.published).flatMap(x => {
    const r = rankResults(x, m.doc.results).find(r => r.studentId === s.id);
    return r ? [{ exam: x, r }] : [];
  });

  return (
    <Drawer onClose={onClose}>
      <div className="sd">
        <header className="sd-h">
          <Avatar initials={initialsOf(s.name)} color={avatarColor(s.id)} size={48} />
          <div>
            <h2>{s.name}</h2>
            <p className="muted">{s.indexNo} · {s.grade} · {s.school}</p>
          </div>
        </header>
        <div className="sd-actions">
          <Button kind="fill" icon="fees" disabled={!owed} onClick={() => setPaying(true)}>Take payment</Button>
          <Button kind="wa" icon="whatsapp" disabled={!fees.some(b => b.balance && m.today > b.fee.dueOn)} onClick={() => setRemind(true)}>Remind</Button>
          <Button icon="plus" onClick={() => setEnrolling(true)}>Add class</Button>
        </div>

        <div className="sd-grid">
          <div className="sd-card id">
            <QrCode value={s.indexNo} size={84} />
            <div>
              <small>Class card</small>
              <b>{s.indexNo}</b>
              <small>Joined {dateLabel(s.joinedOn)} {s.joinedOn.slice(0, 4)}</small>
            </div>
          </div>
          <div className="sd-card">
            <small>Owes now</small>
            <b className={owed ? 'due' : 'paid'}>{owed ? lkr(owed) : 'Nothing'}</b>
            <small>Attendance {rate}% · {mySessions.length} sessions</small>
          </div>
        </div>

        <section>
          <h3>Contact</h3>
          <dl className="kv">
            <dt>Student</dt><dd><a href={`tel:${s.phone.replace(/\s/g, '')}`}>{s.phone}</a></dd>
            <dt>{s.guardian.relation}</dt><dd>{s.guardian.name} · <a href={`tel:${s.guardian.phone.replace(/\s/g, '')}`}>{s.guardian.phone}</a></dd>
          </dl>
        </section>

        <section>
          <h3>Classes and fees</h3>
          <div className="feegrid" style={{ gridTemplateColumns: `minmax(130px, 1fr) repeat(${months.length}, 44px)` }}>
            <span />
            {months.map(p => <span key={p} className="mh">{month(p)}</span>)}
            {enr.map(e => {
              const k = m.classById.get(e.classId)!;
              return [
                <span key={e.id} className="cls-name">
                  <i style={{ background: colorFor(k.subject) }} />
                  <span>{k.title}<small>{k.batch} · <ConcessionPicker value={e.concession} onChange={async c => { await store.setConcession(e.id, c); toast(`${concessionLabel[c]} set for ${k.code}`); }} />{e.toPeriod ? ` · left after ${month(e.toPeriod)}` : ''}</small></span>
                </span>,
                ...months.map(p => {
                  const b = fees.find(x => x.fee.classId === e.classId && x.fee.period === p);
                  const inRange = e.fromPeriod <= p && (!e.toPeriod || p <= e.toPeriod);
                  if (!inRange) return <span key={e.id + p} className="fc none" />;
                  if (!b) return <span key={e.id + p} className="fc free" title="Free card">F</span>;
                  return <span key={e.id + p} className={`fc ${b.status}`} title={`${month(p, 'long')}: ${b.status === 'paid' ? 'paid' : `${lkr(b.balance)} due`}`}>{b.status === 'paid' ? '✓' : b.status === 'part' ? '½' : '•'}</span>;
                }),
              ];
            })}
          </div>
          {enr.some(e => !e.toPeriod) && (
            <p className="muted small leave">Leaving a class?{' '}
              {enr.filter(e => !e.toPeriod).map(e => (
                <button key={e.id} className="link" onClick={() => setLeaving(e.id)}>End {m.classById.get(e.classId)?.code}</button>
              ))}
            </p>
          )}
        </section>

        <section>
          <h3>Payments</h3>
          {pays.length ? (
            <div className="plist">
              {pays.slice(0, 8).map(p => (
                <div key={p.id} className={p.voidedAt ? 'void' : ''}>
                  <span><b>{lkr(p.amount)}</b><small>{stampLabel(p.at)} · {methodLabel[p.method]} · {p.receivedBy}</small></span>
                  <span className="end">
                    {p.voidedAt ? <Pill tone="mute">Void</Pill> : <>
                      <a href={`#/receipt/${p.id}`} target="_blank" rel="noreferrer" className="link">{p.receiptNo}</a>
                      <button className="link muted" onClick={() => setVoiding(p.id)}>Void</button>
                    </>}
                  </span>
                </div>
              ))}
            </div>
          ) : <p className="muted small">No payments yet.</p>}
        </section>

        {results.length > 0 && (
          <section>
            <h3>Results</h3>
            <div className="plist">
              {results.map(({ exam, r }) => (
                <div key={exam.id}><span>{exam.title}<small>{dateLabel(exam.date)}</small></span><span className="end"><b>{r.marks}/{exam.maxMarks}</b> · rank {r.rank}</span></div>
              ))}
            </div>
          </section>
        )}
      </div>
      {paying && <PayDialog studentId={s.id} onClose={() => setPaying(false)} />}
      {remind && <ReminderDialog studentIds={[s.id]} onClose={() => setRemind(false)} />}
      {enrolling && <EnrollDialog studentId={s.id} onClose={() => setEnrolling(false)} />}
      {voiding && <VoidDialog paymentId={voiding} onClose={() => setVoiding(null)} />}
      {leaving && <LeaveDialog enrollmentId={leaving} onClose={() => setLeaving(null)} />}
    </Drawer>
  );
}

function LeaveDialog({ enrollmentId, onClose }: { enrollmentId: string; onClose: () => void }) {
  const m = useModel();
  const toast = useToast();
  const e = m.doc.enrollments.find(x => x.id === enrollmentId)!;
  const k = m.classById.get(e.classId)!;
  const [last, setLast] = useState(m.period);
  const options = [-1, 0, 1].map(n => addMonths(m.period, n)).filter(p => p >= e.fromPeriod);
  return (
    <Modal title={`End ${k.title}`} onClose={onClose} foot={<>
      <Button kind="ghost" onClick={onClose}>Cancel</Button>
      <Button kind="danger" onClick={async () => {
        await store.endEnrollment(e.id, last);
        toast(`${k.code} ends after ${month(last, 'long')}`);
        onClose();
      }}>End class</Button>
    </>}>
      <Field label="Last month billed">
        <Segmented value={last} onChange={setLast} options={options.map(p => ({ value: p, label: month(p, 'long') }))} />
      </Field>
      <p className="muted small">No new fees after this month. Earlier fees and payments stay on record.</p>
    </Modal>
  );
}

function ConcessionPicker({ value, onChange }: { value: Concession; onChange: (c: Concession) => void }) {
  return (
    <span className="mini-seg" role="radiogroup" aria-label="Fee">
      {(['full', 'half', 'free'] as Concession[]).map(c => (
        <button key={c} type="button" role="radio" aria-checked={c === value} className={c === value ? 'on' : ''}
          onClick={e => { e.stopPropagation(); onChange(c); }}>{concessionLabel[c]}</button>
      ))}
    </span>
  );
}

function EnrollDialog({ studentId, onClose }: { studentId: string; onClose: () => void }) {
  const m = useModel();
  const toast = useToast();
  const taken = new Set(m.enrollmentsOf(studentId).filter(e => !e.toPeriod).map(e => e.classId));
  const options = m.doc.classes.filter(c => c.active && !taken.has(c.id));
  const [classId, setClassId] = useState(options[0]?.id ?? '');
  const [concession, setConcession] = useState<Concession>('full');
  const k = m.classById.get(classId);
  return (
    <Modal title="Add a class" onClose={onClose} foot={<>
      <Button kind="ghost" onClick={onClose}>Cancel</Button>
      <Button kind="fill" disabled={!classId} onClick={async () => {
        await store.enroll({ studentId, classId, concession });
        toast(`Added to ${k?.title}. ${month(m.period, 'long')} fee created.`);
        onClose();
      }}>Add class</Button>
    </>}>
      <Field label="Class">
        <Choice label="Class" value={classId} onChange={setClassId} options={options.map(c => ({ value: c.id, label: c.title, note: `${c.batch} · ${lkr(c.monthlyFee)}` }))} />
      </Field>
      <Field label="Fee">
        <Segmented value={concession} onChange={setConcession} options={(['full', 'half', 'free'] as Concession[]).map(c => ({ value: c, label: concessionLabel[c] }))} />
      </Field>
      <p className="muted small">Billing starts from {month(m.period, 'long')}.</p>
    </Modal>
  );
}

function VoidDialog({ paymentId, onClose }: { paymentId: string; onClose: () => void }) {
  const m = useModel();
  const toast = useToast();
  const p = m.doc.payments.find(x => x.id === paymentId)!;
  const [reason, setReason] = useState('');
  return (
    <Modal title={`Void receipt ${p.receiptNo}`} onClose={onClose} foot={<>
      <Button kind="ghost" onClick={onClose}>Keep it</Button>
      <Button kind="danger" disabled={reason.trim().length < 4} onClick={async () => {
        await store.voidPayment(p.id, reason.trim(), 'Office');
        toast(`Receipt ${p.receiptNo} voided. The months are due again.`);
        onClose();
      }}>Void receipt</Button>
    </>}>
      <p className="muted"><Icon name="alert" size={14} /> Receipts are never deleted. Voiding keeps the record, marks it void and puts the months back to due. Only the owner can do this, and it's written to the audit log.</p>
      <Field label="Reason"><input value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. entered for the wrong student" /></Field>
    </Modal>
  );
}
