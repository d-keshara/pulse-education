import { useMemo, useState } from 'react';
import { Avatar, Button, Chips, Field, Modal, Page, Pill, Search, Segmented, initialsOf, useToast } from '@demo/shell';
import type { Concession, Student } from '@demo/engine-membership';
import { avatarColor } from '../../config.ts';
import { store } from '../../data/store.ts';
import { useModel } from '../model.tsx';
import { concessionLabel, lkr } from '../format.ts';
import { Choice } from '../parts/Choice.tsx';

export function Students({ openStudent }: { openStudent: (id: string) => void }) {
  const m = useModel();
  const [q, setQ] = useState('');
  const [batch, setBatch] = useState('all');
  const [adding, setAdding] = useState(false);
  const batches = [...new Set(m.doc.classes.map(c => c.batch))];

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return m.doc.students
      .map(s => ({ s, enr: m.enrollmentsOf(s.id).filter(e => !e.toPeriod), owed: m.owed(s.id) }))
      .filter(({ s, enr }) => batch === 'all' || enr.some(e => m.classById.get(e.classId)?.batch === batch))
      .filter(({ s }) => !needle || [s.name, s.indexNo, s.phone, s.guardian.phone, s.school].some(v => v.toLowerCase().includes(needle)))
      .sort((a, b) => a.s.name.localeCompare(b.s.name));
  }, [m, q, batch]);

  return (
    <Page title="Students" sub={<span className="muted">{m.doc.students.filter(s => s.status === 'active').length} active</span>}
      actions={<Button kind="fill" icon="plus" onClick={() => setAdding(true)}>Add student</Button>}>
      <div className="tools">
        <Chips value={batch} onChange={setBatch} options={[{ value: 'all', label: 'All' }, ...batches.map(b => ({ value: b, label: b }))]} />
        <span className="sp" />
        <Search value={q} onChange={setQ} placeholder="Name, index, phone or school" />
      </div>
      <div className="tbl grow">
        <div className="tbl-scroll">
          <div className="tr h stu-row"><span>Student</span><span>School</span><span>Classes</span><span>Guardian</span><span className="end">Owes</span></div>
          {rows.map(({ s, enr, owed }) => (
            <div key={s.id} className="tr stu-row click" onClick={() => openStudent(s.id)}>
              <span className="who"><Avatar initials={initialsOf(s.name)} color={avatarColor(s.id)} /><span>{s.name}<small>{s.indexNo} · {s.phone}</small></span></span>
              <span className="ellipsis">{s.school}<small>{s.grade}</small></span>
              <span className="ellipsis">{enr.map(e => m.classById.get(e.classId)?.code).join(' · ')}
                <small>{enr.some(e => e.concession !== 'full') ? enr.filter(e => e.concession !== 'full').map(e => concessionLabel[e.concession]).join(', ') : 'Full fee'}</small></span>
              <span className="ellipsis">{s.guardian.name}<small>{s.guardian.relation} · {s.guardian.phone}</small></span>
              <span className="end">{owed ? <Pill tone="due">{lkr(owed)}</Pill> : <Pill tone="paid">Clear</Pill>}</span>
            </div>
          ))}
        </div>
      </div>
      {adding && <AddStudent onClose={() => setAdding(false)} onSaved={id => { setAdding(false); openStudent(id); }} />}
    </Page>
  );
}

function AddStudent({ onClose, onSaved }: { onClose: () => void; onSaved: (id: string) => void }) {
  const m = useModel();
  const toast = useToast();
  const [f, setF] = useState({ name: '', gender: 'f' as 'f' | 'm', school: '', grade: 'Grade 12', phone: '', gName: '', gRel: 'Mother', gPhone: '' });
  const [classIds, setClassIds] = useState<string[]>([]);
  const [concession, setConcession] = useState<Concession>('full');
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF(v => ({ ...v, [k]: e.target.value }));
  const ok = f.name.trim().length > 2 && f.phone.replace(/\D/g, '').length >= 9 && classIds.length > 0;

  return (
    <Modal wide title="Add student (walk-in)" onClose={onClose} foot={<>
      <Button kind="ghost" onClick={onClose}>Cancel</Button>
      <Button kind="fill" disabled={!ok} onClick={async () => {
        const s: Student = {
          id: '', indexNo: '', name: f.name.trim(), gender: f.gender, school: f.school.trim(), grade: f.grade, phone: f.phone.trim(),
          guardian: { name: f.gName.trim(), relation: f.gRel, phone: f.gPhone.trim() }, status: 'active', joinedOn: m.today,
        };
        const saved = await store.saveStudent(s);
        for (const classId of classIds) await store.enroll({ studentId: saved.id, classId, concession });
        toast(`${saved.name} added as ${saved.indexNo}`);
        onSaved(saved.id);
      }}>Save student</Button>
    </>}>
      <div className="grid2">
        <Field label="Full name"><input value={f.name} onChange={set('name')} placeholder="e.g. Hirusha Bandara" /></Field>
        <Field label="Gender"><Segmented value={f.gender} onChange={g => setF(v => ({ ...v, gender: g }))} options={[{ value: 'f', label: 'Female' }, { value: 'm', label: 'Male' }]} /></Field>
        <Field label="School"><input value={f.school} onChange={set('school')} /></Field>
        <Field label="Grade"><Choice label="Grade" value={f.grade} onChange={g => setF(v => ({ ...v, grade: g }))} options={['Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12', 'Grade 13'].map(g => ({ value: g, label: g.replace('Grade ', '') }))} /></Field>
        <Field label="Student mobile (WhatsApp)"><input value={f.phone} onChange={set('phone')} inputMode="tel" placeholder="07X XXX XXXX" /></Field>
        <Field label="Guardian name"><input value={f.gName} onChange={set('gName')} /></Field>
        <Field label="Relation"><Choice label="Relation" value={f.gRel} onChange={g => setF(v => ({ ...v, gRel: g }))} options={['Mother', 'Father', 'Guardian'].map(g => ({ value: g, label: g }))} /></Field>
        <Field label="Guardian mobile"><input value={f.gPhone} onChange={set('gPhone')} inputMode="tel" /></Field>
      </div>
      <Field label="Classes">
        <div className="pick-chips">
          {m.doc.classes.filter(c => c.active).map(c => (
            <button key={c.id} className={`chip${classIds.includes(c.id) ? ' on' : ''}`} onClick={() => setClassIds(ids => ids.includes(c.id) ? ids.filter(x => x !== c.id) : [...ids, c.id])}>
              {c.title} · {c.batch}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Fee"><Segmented value={concession} onChange={setConcession} options={(['full', 'half', 'free'] as Concession[]).map(c => ({ value: c, label: concessionLabel[c] }))} /></Field>
    </Modal>
  );
}
