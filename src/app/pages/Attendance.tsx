import { useEffect, useMemo, useRef, useState } from 'react';
import { Avatar, Button, Card, Empty, Field, Icon, Page, Pill, Search, initialsOf, useToast } from '@demo/shell';
import { colomboNow, weekday } from '@demo/engine-membership';
import { avatarColor, colorFor } from '../../config.ts';
import { store } from '../../data/store.ts';
import { useModel } from '../model.tsx';
import { dateLabel, dayName, lkr, timeLabel } from '../format.ts';

const queryClass = () => new URLSearchParams(location.hash.split('?')[1] ?? '').get('class') ?? '';

export function AttendancePage({ sessionId, go, teacherId }: { sessionId?: string; go: (p: string) => void; teacherId?: string }) {
  const m = useModel();
  const session = sessionId ? m.doc.sessions.find(s => s.id === sessionId) : undefined;
  if (session && (!teacherId || m.classById.get(session.classId)?.teacherId === teacherId)) {
    return <SessionView sessionId={session.id} go={go} />;
  }
  return <OpenSession go={go} teacherId={teacherId} />;
}

function OpenSession({ go, teacherId }: { go: (p: string) => void; teacherId?: string }) {
  const m = useModel();
  const now = colomboNow();
  const mine = m.doc.classes.filter(k => k.active && (!teacherId || k.teacherId === teacherId));
  const todays = mine.filter(k => k.slots.some(s => s.day === weekday(m.today)));
  const guess = queryClass() || todays.find(k => k.slots.some(s => s.start <= now.time && now.time <= s.end))?.id || todays[0]?.id || mine[0]?.id || '';
  const [classId, setClassId] = useState(guess);
  const [topic, setTopic] = useState('');
  const recent = m.doc.sessions.filter(s => mine.some(k => k.id === s.classId)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);

  return (
    <Page title="Attendance" sub={<span className="muted">{dateLabel(m.today, true)}</span>}>
      <div className="att-grid">
        <Card title="Start today's register">
          <div className="pick-list">
            {(todays.length ? todays : mine).map(k => {
              const slot = k.slots[0]!;
              return (
                <button key={k.id} className={classId === k.id ? 'on' : ''} onClick={() => setClassId(k.id)}>
                  <i style={{ background: colorFor(k.subject) }} />
                  <span><b>{k.title}</b><small>{k.batch} · {dayName(slot.day)} {timeLabel(slot.start)} · {k.hall}</small></span>
                  <span className="end muted small">{m.rosterOf(k.id).length} students</span>
                </button>
              );
            })}
          </div>
          {!todays.length && <p className="muted small">No classes on the timetable today, showing all classes.</p>}
          <Field label="Today's topic (optional)"><input value={topic} onChange={e => setTopic(e.target.value)} placeholder="e.g. Electrostatics, part 2" /></Field>
          <Button kind="fill" icon="qr" disabled={!classId} onClick={async () => {
            const s = await store.openSession(classId, m.today, topic.trim());
            go(`/attendance/${s.id}`);
          }}>Open register</Button>
        </Card>
        <Card title="Recent sessions">
          {recent.length ? (
            <div className="plist">
              {recent.map(s => {
                const k = m.classById.get(s.classId)!;
                const n = m.doc.attendance.filter(a => a.sessionId === s.id).length;
                const of = m.rosterOf(k.id, s.date.slice(0, 7)).length;
                return (
                  <div key={s.id} className="click" onClick={() => go(`/attendance/${s.id}`)}>
                    <span>{k.title}<small>{dateLabel(s.date, true)} · {s.topic || 'No topic'}</small></span>
                    <span className="end"><Pill tone={n / Math.max(1, of) >= 0.8 ? 'paid' : 'warn'}>{n}/{of}</Pill></span>
                  </div>
                );
              })}
            </div>
          ) : <Empty>No sessions yet.</Empty>}
        </Card>
      </div>
    </Page>
  );
}

function SessionView({ sessionId, go }: { sessionId: string; go: (p: string) => void }) {
  const m = useModel();
  const toast = useToast();
  const s = m.doc.sessions.find(x => x.id === sessionId)!;
  const k = m.classById.get(s.classId)!;
  const roster = m.rosterOf(k.id, s.date.slice(0, 7));
  const present = new Map(m.doc.attendance.filter(a => a.sessionId === s.id).map(a => [a.studentId, a]));
  const [q, setQ] = useState('');
  const [code, setCode] = useState('');
  const [last, setLast] = useState<{ name: string; ok: boolean; note: string } | null>(null);

  const byIndex = useMemo(() => new Map(m.doc.students.map(st => [st.indexNo.toUpperCase(), st])), [m]);

  async function scan(raw: string) {
    const st = byIndex.get(raw.trim().toUpperCase());
    if (!st) { setLast({ name: raw, ok: false, note: 'Unknown card' }); return; }
    if (!roster.some(e => e.studentId === st.id)) { setLast({ name: st.name, ok: false, note: `Not in ${k.code}` }); return; }
    const res = await store.markAttendance(s.id, st.id, 'qr');
    const owes = m.feesOf(st.id).filter(b => b.fee.classId === k.id && b.balance > 0 && m.today > b.fee.dueOn).reduce((t, b) => t + b.balance, 0);
    setLast({ name: st.name, ok: true, note: res === 'already' ? 'Already marked' : owes ? `Present · fees due ${lkr(owes)}` : 'Present · fees clear' });
  }

  const list = roster
    .map(e => m.studentById.get(e.studentId)!)
    .filter(st => !q || st.name.toLowerCase().includes(q.toLowerCase()) || st.indexNo.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => Number(present.has(a.id)) - Number(present.has(b.id)) || a.name.localeCompare(b.name));

  return (
    <Page title={<><button className="back" onClick={() => go('/attendance')}><Icon name="left" /></button>{k.title}</>}
      sub={<span className="muted">{dateLabel(s.date, true)} · {k.hall}{s.topic ? ` · ${s.topic}` : ''}</span>}
      actions={<Pill tone="paid">{present.size} / {roster.length} present</Pill>}>
      <div className="att-grid">
        <Card title="Scan class cards" className="scan">
          <Scanner onCode={scan} />
          <form className="scan-in" onSubmit={e => { e.preventDefault(); if (code) { scan(code); setCode(''); } }}>
            <input value={code} onChange={e => setCode(e.target.value)} placeholder="Type or scan index no. (e.g. PL-0002)" autoFocus />
            <Button kind="fill">Mark</Button>
          </form>
          {last && <div className={`scan-res ${last.ok ? 'ok' : 'bad'}`}><Icon name={last.ok ? 'check' : 'alert'} /><b>{last.name}</b><span>{last.note}</span></div>}
          <p className="muted small">Works with the phone camera, a USB/Bluetooth card scanner (types the code), or by tapping names on the list.</p>
        </Card>
        <Card title="Register" extra={<Search value={q} onChange={setQ} placeholder="Find student" />}>
          <div className="reg">
            {list.map(st => {
              const a = present.get(st.id);
              const owes = m.feesOf(st.id).some(b => b.fee.classId === k.id && b.balance > 0 && m.today > b.fee.dueOn);
              return (
                <button key={st.id} className={a ? 'on' : ''} onClick={async () => {
                  if (a) await store.unmarkAttendance(s.id, st.id);
                  else { await store.markAttendance(s.id, st.id, 'manual'); }
                }}>
                  <Avatar initials={initialsOf(st.name)} color={avatarColor(st.id)} size={28} />
                  <span>{st.name}<small>{st.indexNo}{owes ? ' · fees due' : ''}</small></span>
                  <span className="end">{a ? <Pill tone="paid">{a.method === 'qr' ? 'Scanned' : 'Present'} {timeLabel(a.at.slice(11, 16))}</Pill> : <span className="cb" />}</span>
                </button>
              );
            })}
          </div>
          {present.size < roster.length && (
            <Button kind="wa" icon="whatsapp" className="mt" onClick={() => toast(`${roster.length - present.size} absence notes would go to parents (demo)`)}>
              Tell parents of absent students
            </Button>
          )}
        </Card>
      </div>
    </Page>
  );
}

/** Camera QR reader using the browser's BarcodeDetector (Chrome / Android). */
function Scanner({ onCode }: { onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(false);
  const [error, setError] = useState('');
  const supported = typeof window !== 'undefined' && 'BarcodeDetector' in window;

  useEffect(() => {
    if (!on) return;
    let stream: MediaStream | null = null;
    let timer = 0;
    let lastCode = '';
    let lastAt = 0;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (!video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        // @ts-expect-error BarcodeDetector is not in the TS DOM lib yet
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        const tick = async () => {
          if (!video.current) return;
          const codes: { rawValue: string }[] = await detector.detect(video.current).catch(() => []);
          const c = codes[0]?.rawValue;
          if (c && (c !== lastCode || Date.now() - lastAt > 3000)) { lastCode = c; lastAt = Date.now(); onCode(c); }
          timer = window.setTimeout(tick, 350);
        };
        tick();
      } catch {
        setError('Camera not available. Use the box below instead.');
        setOn(false);
      }
    })();
    return () => { clearTimeout(timer); stream?.getTracks().forEach(t => t.stop()); };
  }, [on, onCode]);

  if (!supported) return <div className="cam off"><Icon name="camera" size={28} /><span>This browser can't read QR codes from the camera. Chrome on Android can; here, type or scan the index number.</span></div>;
  return (
    <div className={`cam${on ? '' : ' off'}`}>
      {on ? <video ref={video} muted playsInline /> : <><Icon name="camera" size={28} /><span>{error || 'Point the phone camera at a class card QR code.'}</span></>}
      <Button kind={on ? 'line' : 'fill'} icon="camera" onClick={() => setOn(v => !v)}>{on ? 'Stop camera' : 'Start camera'}</Button>
    </div>
  );
}
