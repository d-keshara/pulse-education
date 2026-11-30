import { useState } from 'react';
import { Avatar, Icon, initialsOf } from '@demo/shell';
import { avatarColor, colorFor } from '../../config.ts';
import { useModel } from '../model.tsx';
import type { Session } from '../session.ts';
import { lkr } from '../format.ts';
import { Brand } from '../parts/Brand.tsx';

export function Login({ onPick }: { onPick: (s: Session) => void }) {
  const m = useModel();
  const [teacher, setTeacher] = useState(m.doc.teachers[0]!.id);
  const nimali = m.doc.students.find(s => s.name === 'Nimali Silva') ?? m.doc.students[1]!;
  const kasun = m.doc.students.find(s => s.name === 'Kasun Perera') ?? m.doc.students[0]!;
  const t = m.teacherById.get(teacher)!;

  return (
    <div className="login">
      <div className="login-box">
        <Brand />
        <h1>Try Pulse as…</h1>
        <p>A demo of a class and institute management system. Sample data resets every day. Pick a role: no password needed.</p>
        <div className="roles">
          <button onClick={() => onPick({ role: 'owner', name: 'Office' })}>
            <span className="ri" style={{ background: '#F0532F' }}><Icon name="fees" /></span>
            <span><b>Owner / office</b><small>Fees, admissions, attendance, reports, WhatsApp reminders</small></span>
            <Icon name="arrow" />
          </button>
          <div className="role-t">
            <button onClick={() => onPick({ role: 'teacher', teacherId: t.id, name: t.name })}>
              <span className="ri" style={{ background: colorFor(t.subjects[0] ?? '') }}><Icon name="classes" /></span>
              <span><b>Teacher · {t.name}</b><small>Registers, marks, lessons and earnings for own classes. Pick a subject below.</small></span>
              <Icon name="arrow" />
            </button>
            <div className="role-pick" role="radiogroup" aria-label="Teacher">
              {m.doc.teachers.map(x => (
                <button key={x.id} type="button" role="radio" aria-checked={x.id === teacher} className={x.id === teacher ? 'on' : ''} onClick={() => setTeacher(x.id)}>
                  {x.subjects[0]}
                </button>
              ))}
            </div>
          </div>
          <button onClick={() => onPick({ role: 'student', studentId: nimali.id, name: nimali.name })}>
            <Avatar initials={initialsOf(nimali.name)} color={avatarColor(nimali.id)} size={38} />
            <span><b>Student · {nimali.name}</b><small>{m.owed(nimali.id) ? `Owes ${lkr(m.owed(nimali.id))}: see locked lessons and pay online` : 'Fees, lessons, results and class card'}</small></span>
            <Icon name="arrow" />
          </button>
          <button onClick={() => onPick({ role: 'parent', studentId: kasun.id, name: kasun.guardian.name })}>
            <Avatar initials={initialsOf(kasun.guardian.name)} color={avatarColor(kasun.guardian.name)} size={38} />
            <span><b>Parent · {kasun.guardian.name}</b><small>Follows {kasun.name.split(' ')[0]}'s fees, attendance and results</small></span>
            <Icon name="arrow" />
          </button>
        </div>
        <div className="login-foot">
          <a href="../">Public website</a><a href="../apply.html">Online admission form</a><a href={`#/pay/${nimali.indexNo}`}>Pay-by-link page</a>
        </div>
      </div>
    </div>
  );
}
