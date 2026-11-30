import { Avatar, Button, Card, Columns, Empty, Icon, Page, Pill, Stat, initialsOf } from '@demo/shell';
import { addDays, collection, colomboNow, dailyIncome, weekday } from '@demo/engine-membership';
import { avatarColor, colorFor } from '../../config.ts';
import { useModel } from '../model.tsx';
import { dateLabel, lkr, methodLabel, month, stampLabel, timeLabel } from '../format.ts';

export function Today({ go, openStudent }: { go: (p: string) => void; openStudent: (id: string) => void }) {
  const m = useModel();
  const now = colomboNow();
  const wd = weekday(m.today);
  const todays = m.doc.classes
    .flatMap(k => k.slots.filter(s => s.day === wd).map(slot => ({ k, slot })))
    .sort((a, b) => a.slot.start.localeCompare(b.slot.start));
  const pays = m.doc.payments.filter(p => !p.voidedAt && p.at.startsWith(m.today)).sort((a, b) => b.at.localeCompare(a.at));
  const income = dailyIncome(m.period, m.doc.payments).get(m.today) ?? 0;
  const col = collection(m.period, m.bal.values());
  const apps = m.doc.applications.filter(a => a.status === 'new');
  const presentToday = m.doc.attendance.filter(a => a.at.startsWith(m.today)).length;
  const hour = Number(now.time.slice(0, 2));
  const hello = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const billed = new Set([...m.bal.values()].filter(b => b.fee.period === m.period && b.fee.amount > 0).map(b => b.fee.studentId));
  const owing = new Set([...m.bal.values()].filter(b => b.fee.period === m.period && b.balance > 0).map(b => b.fee.studentId));
  const paidUp = billed.size - owing.size;
  // attendance for each of the last seven days that had classes
  const week = Array.from({ length: 7 }, (_, i) => addDays(m.today, i - 6)).map(date => {
    const ses = m.doc.sessions.filter(x => x.date === date);
    const seats = ses.reduce((t, x) => t + m.rosterOf(x.classId).length, 0);
    const came = m.doc.attendance.filter(a => ses.some(x => x.id === a.sessionId)).length;
    return { label: date === m.today ? 'Today' : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][weekday(date)]!, value: seats ? Math.round((came / seats) * 100) : 0, highlight: date === m.today, seats };
  });
  const weekSeats = week.reduce((t, d) => t + d.seats, 0);
  const weekAvg = weekSeats ? Math.round(week.reduce((t, d) => t + d.value * d.seats, 0) / weekSeats) : 0;

  return (
    <Page title={`${hello}!`} sub={<span className="muted">{dateLabel(m.today, true)} · {timeLabel(now.time)} · here is how Pulse is doing today</span>}
      actions={<Button kind="fill" icon="attendance" onClick={() => go('/attendance')}>Take attendance</Button>}>
      <div className="stats">
        <Stat label="Collected today" value={lkr(income)} tone="g" foot={<small>{pays.length} receipts</small>} onClick={() => go('/fees')} />
        <Stat label={`This month · ${col.pct}% collected`} value={lkr(col.collected)} foot={<small>{lkr(col.outstanding)} still due</small>} onClick={() => go('/fees')} />
        <Stat label="Classes today" value={todays.length} foot={<small>{presentToday} students marked present</small>} onClick={() => go('/attendance')} />
        <Stat label="New applications" value={apps.length} tone={apps.length ? 'r' : undefined} foot={<small>from the website</small>} onClick={() => go('/admissions')} />
      </div>
      <div className="today-grid">
        <div className="col">
        <Card title="Today's classes" extra={<span>{todays.length ? `${timeLabel(todays[0]!.slot.start)} – ${timeLabel(todays.at(-1)!.slot.end)}` : ''}</span>}>
          {todays.length ? (
            <div className="agenda">
              {todays.map(({ k, slot }) => {
                const ses = m.doc.sessions.find(s => s.classId === k.id && s.date === m.today);
                const marked = ses ? m.doc.attendance.filter(a => a.sessionId === ses.id).length : 0;
                const roster = m.rosterOf(k.id).length;
                const state = now.time >= slot.end ? 'done' : now.time >= slot.start ? 'live' : 'next';
                return (
                  <button key={k.id} className={`ag ${state}`} onClick={() => go(ses ? `/attendance/${ses.id}` : `/attendance?class=${k.id}`)}>
                    <span className="ag-t">{timeLabel(slot.start)}<small>{timeLabel(slot.end)}</small></span>
                    <i style={{ background: colorFor(k.subject) }} />
                    <span className="ag-b"><b>{k.title}</b><small>{k.batch} · {k.hall} · {m.teacherById.get(k.teacherId)?.name}</small></span>
                    <span className="end">
                      {state === 'live' && <Pill tone="paid">On now</Pill>}
                      {ses ? <Pill tone="info">{marked}/{roster} present</Pill> : <Pill tone="mute">{roster} students</Pill>}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : <Empty icon="calendar">No classes scheduled today.</Empty>}
        </Card>
        <div className="today-pair">
          <Card title={`${month(m.period, 'long')} fees`} extra={<button className="link" onClick={() => go('/fees')}>Fees</button>}>
            <div className="goal">
              <b>{col.pct}%</b>
              <span>collected<small>{lkr(col.collected)} of {lkr(col.expected)}</small></span>
            </div>
            <div className="meter big"><i style={{ width: `${col.pct}%`, background: 'var(--paid)' }} /></div>
            <ul className="goal-l">
              <li><Icon name="check" size={15} /><b>{paidUp}</b> of {billed.size} students fully paid</li>
              <li><Icon name="fees" size={15} /><b>{pays.length}</b> paid today, {lkr(income)}</li>
              <li><Icon name="clock" size={15} />Fees fall due on the {m.doc.settings.dueDay}th of each month</li>
            </ul>
          </Card>
          <Card title="Attendance, last 7 days" extra={<span>{weekAvg}% of seats filled</span>}>
            <Columns data={week} color="#1baf7a" format={v => (v ? `${v}%` : '')} height={150} />
          </Card>
        </div>
        </div>
        <div className="col">
          <Card title="Payments today" extra={<button className="link" onClick={() => go('/fees')}>Fees</button>}>
            {pays.length ? (
              <div className="plist">
                {pays.slice(0, 6).map(p => {
                  const s = m.studentById.get(p.studentId)!;
                  return (
                    <div key={p.id} className="click" onClick={() => openStudent(s.id)}>
                      <span className="who"><Avatar initials={initialsOf(s.name)} color={avatarColor(s.id)} size={26} /><span>{s.name}<small>{p.receiptNo} · {methodLabel[p.method]} · {timeLabel(p.at.slice(11))}</small></span></span>
                      <b className="end">{lkr(p.amount)}</b>
                    </div>
                  );
                })}
              </div>
            ) : <Empty icon="fees">No payments yet today.</Empty>}
          </Card>
          <Card title="Waiting for you" >
            <div className="todo">
              {apps.length > 0 && <button onClick={() => go('/admissions')}><Icon name="admissions" />{apps.length} online applications to review<Icon name="right" size={16} /></button>}
              <button onClick={() => go('/fees')}><Icon name="fees" />{new Set([...m.bal.values()].filter(b => b.status === 'overdue' || (b.status === 'part' && m.today > b.fee.dueOn)).map(b => b.fee.studentId)).size} students with overdue fees<Icon name="right" size={16} /></button>
              {m.doc.exams.filter(x => !x.published).length > 0 && <button onClick={() => go('/exams')}><Icon name="exams" />{m.doc.exams.filter(x => !x.published).length} exams waiting for marks<Icon name="right" size={16} /></button>}
              {m.doc.messages[0] && <button onClick={() => go('/messages')}><Icon name="messages" />Last message {stampLabel(m.doc.messages[0].at)}<Icon name="right" size={16} /></button>}
            </div>
          </Card>
        </div>
      </div>
    </Page>
  );
}
