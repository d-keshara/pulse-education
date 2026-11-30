import { useState } from 'react';
import { Avatar, Button, Card, Empty, Field, Icon, Modal, Page, Pill, initialsOf, useToast } from '@demo/shell';
import { rankResults, type Exam } from '@demo/engine-membership';
import { avatarColor, colorFor } from '../../config.ts';
import { store } from '../../data/store.ts';
import { useModel } from '../model.tsx';
import { dateLabel } from '../format.ts';
import { Choice } from '../parts/Choice.tsx';

export function Exams({ examId, go, teacherId }: { examId?: string; go: (p: string) => void; teacherId?: string }) {
  const m = useModel();
  const [creating, setCreating] = useState(false);
  const classes = m.doc.classes.filter(k => !teacherId || k.teacherId === teacherId);
  const exams = m.doc.exams.filter(x => classes.some(k => k.id === x.classId)).sort((a, b) => Number(a.published) - Number(b.published) || b.date.localeCompare(a.date));
  const open = examId ? exams.find(x => x.id === examId) : undefined;
  if (open) return <MarksSheet exam={open} go={go} />;

  return (
    <Page title={teacherId ? 'Marks' : 'Exams and results'} actions={<Button kind="fill" icon="plus" onClick={() => setCreating(true)}>New exam</Button>}>
      {exams.length ? (
        <div className="tbl grow"><div className="tbl-scroll">
          <div className="tr h exam-row"><span>Exam</span><span>Class</span><span>Marks entered</span><span>Average</span><span className="end">Status</span></div>
          {exams.map(x => {
            const k = m.classById.get(x.classId)!;
            const rs = m.doc.results.filter(r => r.examId === x.id);
            const of = m.rosterOf(k.id, x.date.slice(0, 7)).length;
            const avg = rs.length ? Math.round(rs.reduce((t, r) => t + r.marks, 0) / rs.length) : null;
            return (
              <div key={x.id} className="tr exam-row click" onClick={() => go(`/exams/${x.id}`)}>
                <span>{x.title}<small>{dateLabel(x.date, true)} · out of {x.maxMarks}</small></span>
                <span className="who"><i className="dot" style={{ background: colorFor(k.subject) }} />{k.title}<small>&nbsp;{k.batch}</small></span>
                <span>{rs.length}/{of}</span>
                <span>{avg != null ? `${avg}%` : '—'}</span>
                <span className="end">{x.published ? <Pill tone="paid">Published</Pill> : <Pill tone="warn">Marks pending</Pill>}</span>
              </div>
            );
          })}
        </div></div>
      ) : <Card><Empty icon="exams">No exams yet.</Empty></Card>}
      {creating && <NewExam classes={classes.map(k => k.id)} onClose={() => setCreating(false)} onSaved={id => go(`/exams/${id}`)} />}
    </Page>
  );
}

function NewExam({ classes, onClose, onSaved }: { classes: string[]; onClose: () => void; onSaved: (id: string) => void }) {
  const m = useModel();
  const [x, setX] = useState<Exam>({ id: '', classId: classes[0] ?? '', title: '', date: m.today, maxMarks: 100, published: false });
  return (
    <Modal title="New exam" onClose={onClose} foot={<>
      <Button kind="ghost" onClick={onClose}>Cancel</Button>
      <Button kind="fill" disabled={!x.title.trim() || !x.classId} onClick={async () => { const e = await store.saveExam(x); onSaved(e.id); }}>Create and enter marks</Button>
    </>}>
      <Field label="Class"><Choice label="Class" value={x.classId} onChange={v => setX({ ...x, classId: v })} options={classes.map(id => ({ value: id, label: m.classById.get(id)?.title ?? id, note: m.classById.get(id)?.batch }))} /></Field>
      <Field label="Title"><input value={x.title} onChange={e => setX({ ...x, title: e.target.value })} placeholder="e.g. Term test 2, Paper 1" /></Field>
      <div className="grid2">
        <Field label="Date"><input type="date" value={x.date} onChange={e => setX({ ...x, date: e.target.value })} /></Field>
        <Field label="Out of"><input inputMode="numeric" value={x.maxMarks} onChange={e => setX({ ...x, maxMarks: Number(e.target.value.replace(/\D/g, '')) || 1 })} /></Field>
      </div>
    </Modal>
  );
}

function MarksSheet({ exam, go }: { exam: Exam; go: (p: string) => void }) {
  const m = useModel();
  const toast = useToast();
  const k = m.classById.get(exam.classId)!;
  const roster = m.rosterOf(k.id, exam.date.slice(0, 7)).map(e => m.studentById.get(e.studentId)!).sort((a, b) => a.name.localeCompare(b.name));
  const existing = new Map(m.doc.results.filter(r => r.examId === exam.id).map(r => [r.studentId, String(r.marks)]));
  const [marks, setMarks] = useState<Record<string, string>>(Object.fromEntries(roster.map(s => [s.id, existing.get(s.id) ?? ''])));
  const [dirty, setDirty] = useState(false);
  const ranked = rankResults(exam, Object.entries(marks).filter(([, v]) => v !== '').map(([studentId, v]) => ({ examId: exam.id, studentId, marks: Number(v) })));
  const rankOf = new Map(ranked.map(r => [r.studentId, r]));
  const filled = ranked.length;
  const avg = filled ? Math.round(ranked.reduce((t, r) => t + r.pct, 0) / filled) : 0;

  const save = async () => {
    await store.saveResults(exam.id, Object.entries(marks).filter(([, v]) => v !== '').map(([studentId, v]) => ({ examId: exam.id, studentId, marks: Math.min(exam.maxMarks, Number(v)) })));
    setDirty(false);
    toast('Marks saved');
  };

  return (
    <Page title={<><button className="back" onClick={() => go('/exams')}><Icon name="left" /></button>{exam.title}</>}
      sub={<span className="muted">{k.title} · {dateLabel(exam.date, true)} · out of {exam.maxMarks}</span>}
      actions={<>
        <Button disabled={!dirty} onClick={save}>Save marks</Button>
        {!exam.published && <Button kind="wa" icon="whatsapp" disabled={!filled} onClick={async () => {
          if (dirty) await save();
          await store.publishExam(exam.id, true);
          toast(`Published · ${filled} results sent to parents on WhatsApp (demo)`);
        }}>Publish and notify</Button>}
        {exam.published && <Pill tone="paid">Published</Pill>}
      </>}>
      <div className="stats">
        <div className="stat"><span>Marks entered</span><b>{filled}/{roster.length}</b></div>
        <div className="stat g"><span>Class average</span><b>{avg}%</b></div>
        <div className="stat"><span>Highest</span><b>{ranked[0] ? `${ranked[0].marks}` : '—'}</b></div>
        <div className="stat r"><span>Below 40%</span><b>{ranked.filter(r => r.pct < 40).length}</b></div>
      </div>
      <div className="tbl grow"><div className="tbl-scroll">
        <div className="tr h marks-row"><span>Student</span><span>Marks</span><span>%</span><span className="end">Rank</span></div>
        {roster.map(s => {
          const r = rankOf.get(s.id);
          return (
            <div key={s.id} className="tr marks-row">
              <span className="who"><Avatar initials={initialsOf(s.name)} color={avatarColor(s.id)} /><span>{s.name}<small>{s.indexNo}</small></span></span>
              <input className="mark-in" inputMode="decimal" value={marks[s.id] ?? ''} onChange={e => { setMarks(v => ({ ...v, [s.id]: e.target.value.replace(/[^\d.]/g, '') })); setDirty(true); }} placeholder="—" />
              <span>{r ? `${r.pct}%` : ''}</span>
              <span className="end">{r ? (r.rank <= 3 ? <Pill tone="paid">#{r.rank}</Pill> : `#${r.rank}`) : ''}</span>
            </div>
          );
        })}
      </div></div>
    </Page>
  );
}
