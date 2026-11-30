// Teacher view: own classes only, registers, lessons and earnings share.

import { useState } from 'react';
import { Button, Card, Columns, Empty, Field, Icon, Page, Pill, Segmented, Stat, useToast } from '@demo/shell';
import { addMonths, collectionByClass, teacherPayouts, weekday, type Lesson } from '@demo/engine-membership';
import { colorFor } from '../../config.ts';
import { store } from '../../data/store.ts';
import { useModel } from '../model.tsx';
import { dateLabel, dayName, lkr, month, timeLabel } from '../format.ts';
import { Choice } from '../parts/Choice.tsx';

export function TeacherHome({ teacherId, go }: { teacherId: string; go: (p: string) => void }) {
  const m = useModel();
  const t = m.teacherById.get(teacherId)!;
  const mine = m.doc.classes.filter(k => k.teacherId === teacherId);
  const pay = teacherPayouts(m.period, m.doc.payments, m.doc.fees, m.doc.classes).get(teacherId);
  const byClass = collectionByClass(m.period, m.bal.values());
  const students = new Set(mine.flatMap(k => m.rosterOf(k.id).map(e => e.studentId))).size;
  // the last eight lessons taught, with how full the room was
  const recent = m.doc.sessions.filter(x => mine.some(k => k.id === x.classId)).sort((a, b) => a.date.localeCompare(b.date)).slice(-8)
    .map(x => {
      const roster = m.rosterOf(x.classId).length;
      const came = m.doc.attendance.filter(a => a.sessionId === x.id).length;
      return { label: `${dayName(weekday(x.date)).slice(0, 3)} ${Number(x.date.slice(8))}`, value: roster ? Math.round((came / roster) * 100) : 0, highlight: x.date === m.today };
    });
  const exams = m.doc.exams.filter(x => mine.some(k => k.id === x.classId));
  const pending = exams.filter(x => !x.published);
  const latest = mine.map(k => {
    const ex = exams.filter(x => x.classId === k.id && x.published).sort((a, b) => b.date.localeCompare(a.date))[0];
    const marks = ex ? m.doc.results.filter(r => r.examId === ex.id).map(r => r.marks) : [];
    return { k, ex, avg: marks.length ? Math.round(marks.reduce((t, x) => t + x, 0) / marks.length) : 0, top: marks.length ? Math.max(...marks) : 0, pass: marks.filter(x => x >= 40).length, n: marks.length };
  }).filter(x => x.ex);

  return (
    <Page title={`Hello, ${t.name.split(' ')[0]}`} sub={<span className="muted">{dateLabel(m.today, true)}</span>}>
      <div className="stats">
        <Stat label="My students" value={students} />
        <Stat label="Classes" value={mine.length} />
        <Stat label={`My share · ${month(m.period, 'long')}`} tone="g" value={lkr(pay?.teacherShare ?? 0)} onClick={() => go('/earnings')} />
      </div>
      <div className="class-grid">
        {mine.map(k => {
          const today = k.slots.some(s => s.day === weekday(m.today));
          const c = byClass.get(k.id);
          return (
            <div key={k.id} className="class-card">
              <span className="bar" style={{ background: colorFor(k.subject) }} />
              <span className="cc-top"><b>{k.title}</b>{today && <Pill tone="paid">Today</Pill>}</span>
              <small>{k.batch} · {k.slots.map(s => `${dayName(s.day)} ${timeLabel(s.start)}`).join(', ')} · {k.hall}</small>
              <span className="cc-foot"><span>{m.rosterOf(k.id).length}<small>students</small></span><span>{c?.pct ?? 0}%<small>fees paid</small></span></span>
              <span className="row2">
                <Button className="sm" icon="attendance" onClick={() => go(`/attendance?class=${k.id}`)}>Register</Button>
                <Button className="sm" icon="book" onClick={() => go('/lessons')}>Lessons</Button>
              </span>
            </div>
          );
        })}
      </div>
      <div className="today-pair">
        <Card title="Attendance, my last 8 lessons" extra={<span>% of the class present</span>}>
          <Columns data={recent} color="#1baf7a" format={v => `${v}%`} height={150} />
        </Card>
        <Card title="Latest results" extra={pending.length ? <button className="link" onClick={() => go('/exams')}>{pending.length} papers to mark</button> : <span>all marked</span>}>
          {latest.length ? (
            <div className="plist">
              {latest.map(({ k, ex, avg, top, pass, n }) => (
                <div key={k.id}>
                  <span className="who"><i className="dot" style={{ background: colorFor(k.subject) }} /><span>{k.title}<small>{month(ex!.date.slice(0, 7), 'long')} paper · {pass} of {n} passed · top mark {top}</small></span></span>
                  <span className="end"><Pill tone={avg >= 60 ? 'paid' : 'warn'}>average {avg}%</Pill></span>
                </div>
              ))}
            </div>
          ) : <Empty icon="exams">No marked papers yet.</Empty>}
        </Card>
      </div>
    </Page>
  );
}

export function Earnings({ teacherId }: { teacherId: string }) {
  const m = useModel();
  const months = [-3, -2, -1, 0].map(n => addMonths(m.period, n));
  const rows = months.map(p => ({ p, v: teacherPayouts(p, m.doc.payments, m.doc.fees, m.doc.classes).get(teacherId) }));
  return (
    <Page title="Earnings" sub={<span className="muted">Your share of fees actually received</span>}>
      <div className="tbl"><div className="tr h earn-row"><span>Month</span><span>Collected</span><span>Institute</span><span className="end">Your share</span></div>
        {rows.reverse().map(({ p, v }) => (
          <div key={p} className="tr earn-row"><span>{month(p, 'long')} {p.slice(0, 4)}{p === m.period && <small>so far</small>}</span><span>{lkr(v?.collected ?? 0)}</span><span>{lkr(v?.instituteShare ?? 0)}</span><b className="end">{lkr(v?.teacherShare ?? 0)}</b></div>
        ))}
      </div>
      <p className="muted small">Share percentages are set per class by the institute. Payouts follow receipts, so late payments count in the month they are paid.</p>
    </Page>
  );
}

export function LessonsAdmin({ teacherId }: { teacherId: string }) {
  const m = useModel();
  const toast = useToast();
  const mine = m.doc.classes.filter(k => k.teacherId === teacherId);
  const [classId, setClassId] = useState(mine[0]?.id ?? '');
  const [kind, setKind] = useState<Lesson['kind']>('recording');
  const [title, setTitle] = useState('');
  const lessons = m.doc.lessons.filter(l => l.classId === classId);

  return (
    <Page title="Lessons and recordings" sub={<span className="muted">Students see a month's lessons when that month is paid</span>}>
      <div className="att-grid">
        <Card title="Post a lesson">
          <Field label="Class"><Choice label="Class" value={classId} onChange={setClassId} options={mine.map(k => ({ value: k.id, label: k.title, note: k.batch }))} /></Field>
          <Field label="Type"><Segmented value={kind} onChange={setKind} options={[{ value: 'recording', label: 'Recording' }, { value: 'notes', label: 'Notes' }, { value: 'paper', label: 'Paper' }]} /></Field>
          <Field label="Title"><input value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Electrostatics, part 2" /></Field>
          <div className="upload"><Icon name="upload" /> Video or PDF upload goes to private storage in the real system (demo: title only).</div>
          <Button kind="fill" disabled={!title.trim()} onClick={async () => {
            await store.postLesson({ classId, period: m.period, title: title.trim(), kind, minutes: kind === 'recording' ? 120 : undefined });
            setTitle('');
            toast(`Posted to ${m.classById.get(classId)?.code} for ${month(m.period, 'long')}`);
          }}>Post for {month(m.period, 'long')}</Button>
        </Card>
        <Card title="Posted" extra={<span>{lessons.length}</span>}>
          {lessons.length ? (
            <div className="plist">
              {lessons.map(l => <div key={l.id}><span>{l.title}<small>{l.kind} · {dateLabel(l.postedOn)} · for {month(l.period, 'long')}</small></span></div>)}
            </div>
          ) : <Empty icon="book">Nothing posted yet.</Empty>}
        </Card>
      </div>
    </Page>
  );
}
