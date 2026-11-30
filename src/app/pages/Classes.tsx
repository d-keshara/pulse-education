import { useState } from 'react';
import { Avatar, Button, Card, Field, Icon, Meter, Modal, Page, Pill, Stat, initialsOf, useToast } from '@demo/shell';
import { collectionByClass, rupees, type Klass } from '@demo/engine-membership';
import { avatarColor, colorFor, subjectColor } from '../../config.ts';
import { store } from '../../data/store.ts';
import { useModel } from '../model.tsx';
import { concessionLabel, dayName, lkr, month, timeLabel } from '../format.ts';
import { Choice } from '../parts/Choice.tsx';

export function Classes({ classId, go, openStudent }: { classId?: string; go: (p: string) => void; openStudent: (id: string) => void }) {
  const m = useModel();
  const [editing, setEditing] = useState<Klass | 'new' | null>(null);
  const byClass = collectionByClass(m.period, m.bal.values());
  if (classId && m.classById.get(classId)) return <ClassDetail klass={m.classById.get(classId)!} go={go} openStudent={openStudent} />;

  return (
    <Page title="Classes" sub={<span className="muted">{m.doc.classes.filter(c => c.active).length} running this term</span>}
      actions={<Button kind="fill" icon="plus" onClick={() => setEditing('new')}>New class</Button>}>
      <div className="class-grid">
        {m.doc.classes.map(k => {
          const c = byClass.get(k.id);
          const teacher = m.teacherById.get(k.teacherId);
          return (
            <button key={k.id} className={`class-card${k.active ? '' : ' off'}`} onClick={() => go(`/classes/${k.id}`)}>
              <span className="bar" style={{ background: colorFor(k.subject) }} />
              <span className="cc-top"><b>{k.title}</b><Pill tone="mute">{k.code}</Pill></span>
              <small>{k.batch} · {k.medium} medium · {k.hall}</small>
              <small>{k.slots.map(s => `${dayName(s.day)} ${timeLabel(s.start)}–${timeLabel(s.end)}`).join(', ')}</small>
              <span className="cc-t"><Avatar initials={initialsOf(teacher?.name ?? '?')} color={avatarColor(k.teacherId)} size={22} />{teacher?.name}</span>
              <span className="cc-foot">
                <span>{m.rosterOf(k.id).length}<small>students</small></span>
                <span>{lkr(k.monthlyFee)}<small>per month</small></span>
                <span>{c?.pct ?? 0}%<small>{month(m.period)} paid</small></span>
              </span>
              <Meter pct={c?.pct ?? 0} color={colorFor(k.subject)} />
            </button>
          );
        })}
      </div>
      {editing && <ClassDialog klass={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </Page>
  );
}

function ClassDetail({ klass: k, go, openStudent }: { klass: Klass; go: (p: string) => void; openStudent: (id: string) => void }) {
  const m = useModel();
  const [editing, setEditing] = useState(false);
  const roster = m.rosterOf(k.id);
  const sessions = m.doc.sessions.filter(s => s.classId === k.id).sort((a, b) => b.date.localeCompare(a.date));
  const c = collectionByClass(m.period, m.bal.values()).get(k.id);
  const att = (sid: string) => {
    const mine = sessions.filter(s => s.date.slice(0, 7) >= (roster.find(e => e.studentId === sid)?.fromPeriod ?? ''));
    if (!mine.length) return 0;
    const ids = new Set(mine.map(s => s.id));
    return Math.round((m.doc.attendance.filter(a => a.studentId === sid && ids.has(a.sessionId)).length / mine.length) * 100);
  };

  return (
    <Page title={<><button className="back" onClick={() => go('/classes')}><Icon name="left" /></button>{k.title}</>}
      sub={<span className="muted">{k.batch} · {m.teacherById.get(k.teacherId)?.name}</span>}
      actions={<><Button icon="attendance" onClick={() => go(`/attendance?class=${k.id}`)}>Attendance</Button><Button icon="edit" onClick={() => setEditing(true)}>Edit class</Button></>}>
      <div className="stats">
        <Stat label="Students" value={roster.length} foot={<small>of {k.capacity} seats</small>} />
        <Stat label={`${month(m.period, 'long')} collected`} tone="g" value={lkr(c?.collected ?? 0)} foot={<Meter pct={c?.pct ?? 0} />} />
        <Stat label="Still due" tone="r" value={lkr(c?.outstanding ?? 0)} foot={<small>{c?.unpaidCount ?? 0} students</small>} />
        <Stat label="Teacher share" value={`${k.teacherSharePct}%`} foot={<small>institute keeps {100 - k.teacherSharePct}%</small>} />
      </div>
      <div className="tbl grow">
        <div className="tbl-scroll">
          <div className="tr h roster-row"><span>Student</span><span>Fee</span><span>{month(m.period, 'long')}</span><span>Attendance</span><span className="end">Owes</span></div>
          {roster.map(e => {
            const s = m.studentById.get(e.studentId)!;
            const b = m.feesOf(s.id).find(x => x.fee.classId === k.id && x.fee.period === m.period);
            const owed = m.feesOf(s.id).filter(x => x.fee.classId === k.id).reduce((t, x) => t + x.balance, 0);
            const rate = att(s.id);
            return (
              <div key={e.id} className="tr roster-row click" onClick={() => openStudent(s.id)}>
                <span className="who"><Avatar initials={initialsOf(s.name)} color={avatarColor(s.id)} /><span>{s.name}<small>{s.indexNo} · {s.phone}</small></span></span>
                <span>{concessionLabel[e.concession]}</span>
                <span>{!b ? <Pill tone="info">Free</Pill> : b.status === 'paid' ? <Pill tone="paid">Paid</Pill> : <Pill tone={b.status === 'due' ? 'warn' : 'due'}>{b.status === 'due' ? 'Not yet due' : 'Due'}</Pill>}</span>
                <span className="att"><Meter pct={rate} color={rate < 70 ? 'var(--due)' : 'var(--paid)'} /><small>{rate}%</small></span>
                <span className="end">{owed ? lkr(owed) : '—'}</span>
              </div>
            );
          })}
        </div>
      </div>
      {editing && <ClassDialog klass={k} onClose={() => setEditing(false)} />}
    </Page>
  );
}

function ClassDialog({ klass, onClose }: { klass: Klass | null; onClose: () => void }) {
  const m = useModel();
  const toast = useToast();
  const [k, setK] = useState<Klass>(klass ?? {
    id: '', code: '', subject: 'Physics', title: '', teacherId: m.doc.teachers[0]!.id, batch: '2027 A/L', medium: 'sinhala',
    hall: 'Hall A', slots: [{ day: 6, start: '08:00', end: '11:00' }], monthlyFee: rupees(2000), teacherSharePct: 75, capacity: 100, active: true,
  });
  const slot = k.slots[0]!;
  const set = <K extends keyof Klass>(key: K, v: Klass[K]) => setK(x => ({ ...x, [key]: v }));
  const ok = k.title.trim() && k.code.trim();
  return (
    <Modal wide title={klass ? `Edit ${klass.title}` : 'New class'} onClose={onClose} foot={<>
      <Button kind="ghost" onClick={onClose}>Cancel</Button>
      <Button kind="fill" disabled={!ok} onClick={async () => { await store.saveClass(k); toast(klass ? 'Class updated' : 'Class created'); onClose(); }}>Save class</Button>
    </>}>
      <div className="grid2">
        <Field label="Class name"><input value={k.title} onChange={e => set('title', e.target.value)} placeholder="e.g. Physics Theory" /></Field>
        <Field label="Code (on class cards)"><input value={k.code} onChange={e => set('code', e.target.value.toUpperCase())} placeholder="PHY27" /></Field>
        <Field label="Subject"><Choice label="Subject" value={k.subject} onChange={v => set('subject', v)} options={Object.keys(subjectColor).map(s => ({ value: s, label: s }))} /></Field>
        <Field label="Teacher"><Choice label="Teacher" value={k.teacherId} onChange={v => set('teacherId', v)} options={m.doc.teachers.map(t => ({ value: t.id, label: t.name }))} /></Field>
        <Field label="Batch"><input value={k.batch} onChange={e => set('batch', e.target.value)} /></Field>
        <Field label="Hall"><input value={k.hall} onChange={e => set('hall', e.target.value)} /></Field>
        <Field label="Day"><Choice label="Day" value={slot.day} onChange={v => set('slots', [{ ...slot, day: v }])} options={[1, 2, 3, 4, 5, 6, 0].map(d => ({ value: d, label: dayName(d).slice(0, 3) }))} /></Field>
        <Field label="Time"><span className="row2"><input type="time" value={slot.start} onChange={e => set('slots', [{ ...slot, start: e.target.value }])} /><input type="time" value={slot.end} onChange={e => set('slots', [{ ...slot, end: e.target.value }])} /></span></Field>
        <Field label="Monthly fee (LKR)"><input inputMode="numeric" value={k.monthlyFee / 100} onChange={e => set('monthlyFee', rupees(Number(e.target.value.replace(/\D/g, '')) || 0))} /></Field>
        <Field label="Teacher share %" hint="Part of collected fees paid to the teacher"><input inputMode="numeric" value={k.teacherSharePct} onChange={e => set('teacherSharePct', Math.min(100, Number(e.target.value.replace(/\D/g, '')) || 0))} /></Field>
        <Field label="Seats"><input inputMode="numeric" value={k.capacity} onChange={e => set('capacity', Number(e.target.value.replace(/\D/g, '')) || 0)} /></Field>
        <Field label="Status"><Choice label="Status" value={k.active ? '1' : '0'} onChange={v => set('active', v === '1')} options={[{ value: '1', label: 'Running' }, { value: '0', label: 'Stopped (no new fees)' }]} /></Field>
      </div>
      {klass && <p className="muted small">A new fee applies from next month; this month's fees keep their amount.</p>}
    </Modal>
  );
}
