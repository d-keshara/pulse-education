// Student / parent portal: light, phone-first. Fees by month with online
// payment, lessons that lock when a month is unpaid, attendance and results.

import { useState } from 'react';
import { Icon, initialsOf, useToast } from '@demo/shell';
import { addMonths, lessonAccess, periodRange, rankResults } from '@demo/engine-membership';
import { avatarColor, colorFor, contact } from '../../config.ts';
import { useModel } from '../model.tsx';
import type { Session } from '../session.ts';
import { dateLabel, lkr, month, timeLabel, dayName } from '../format.ts';
import { Checkout } from '../parts/Checkout.tsx';
import { QrCode } from '../parts/QrCode.tsx';
import { Brand } from '../parts/Brand.tsx';

type Tab = 'fees' | 'lessons' | 'results' | 'card';

export function Portal({ session, tab, onLogout }: {
  session: Extract<Session, { role: 'student' | 'parent' }>; tab: string; onLogout: () => void;
}) {
  const m = useModel();
  const toast = useToast();
  const s = m.studentById.get(session.studentId);
  const [paying, setPaying] = useState<string[] | null>(null);
  if (!s) return <div className="portal"><p>Student not found. <button onClick={onLogout}>Back</button></p></div>;
  const current = (['fees', 'lessons', 'results', 'card'].includes(tab) ? tab : 'fees') as Tab;
  const go = (t: Tab) => { location.hash = `/me/${t}`; };

  const enr = m.enrollmentsOf(s.id).filter(e => !e.toPeriod || e.toPeriod >= m.period);
  const fees = m.feesOf(s.id);
  const open = fees.filter(b => b.balance > 0);
  const owed = open.reduce((t, b) => t + b.balance, 0);
  const months = periodRange(addMonths(m.period, -5), m.period);

  return (
    <div className="portal">
      <header className="pt-top">
        <div className="pt-bar"><Brand light /><span className="sp" /><span className="demo-tag">Demo</span><button onClick={onLogout} aria-label="Sign out"><Icon name="logout" size={18} /></button></div>
        <div className="pt-me">
          <span className="av" style={{ background: avatarColor(s.id), width: 42, height: 42, fontSize: 15 }}>{initialsOf(s.name)}</span>
          <div><b>{s.name}</b><small>{session.role === 'parent' ? `Parent view · ${s.guardian.name}` : `${s.indexNo} · ${s.grade}`}</small></div>
        </div>
      </header>

      <main className="pt-body">
        {current === 'fees' && <>
          {owed > 0 ? (
            <div className="pt-due">
              <div><small>To pay now</small><b>{lkr(owed)}</b><small>{[...new Set(open.map(b => month(b.fee.period, 'long')))].join(', ')}</small></div>
              <button className="pt-btn" onClick={() => setPaying(open.map(b => b.fee.id))}>Pay now</button>
            </div>
          ) : <div className="pt-ok"><Icon name="check" /> All fees are paid. Thank you!</div>}
          {enr.map(e => {
            const k = m.classById.get(e.classId)!;
            return (
              <section key={e.id} className="pt-card">
                <h3><i style={{ background: colorFor(k.subject) }} />{k.title}<span>{e.concession === 'free' ? 'Free card' : `${lkr(fees.find(b => b.fee.classId === k.id)?.fee.amount ?? k.monthlyFee)} / month`}</span></h3>
                <p className="pt-sub">{k.batch} · {k.slots.map(sl => `${dayName(sl.day)} ${timeLabel(sl.start)}`).join(', ')} · {k.hall} · {m.teacherById.get(k.teacherId)?.name}</p>
                <div className="pt-months">
                  {months.map(p => {
                    const b = fees.find(x => x.fee.classId === k.id && x.fee.period === p);
                    if (e.fromPeriod > p) return <span key={p} className="n">{month(p)}</span>;
                    if (!b) return <span key={p} className={e.concession === 'free' ? 'f' : 'n'}>{month(p)}</span>;
                    return <span key={p} className={b.status === 'paid' ? 'p' : b.status === 'due' ? 'd' : 'u'} title={b.status === 'paid' ? 'Paid' : `${lkr(b.balance)} due`}>{month(p)}</span>;
                  })}
                </div>
              </section>
            );
          })}
          <section className="pt-card">
            <h3>Payment history</h3>
            {m.doc.payments.filter(p => p.studentId === s.id && !p.voidedAt).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6).map(p => (
              <a key={p.id} className="pt-row" href={`#/receipt/${p.id}`} target="_blank" rel="noreferrer">
                <span>{lkr(p.amount)}<small>{dateLabel(p.at)} · {p.receiptNo}</small></span><Icon name="right" size={16} />
              </a>
            ))}
          </section>
        </>}

        {current === 'lessons' && enr.map(e => {
          const k = m.classById.get(e.classId)!;
          const lessons = m.doc.lessons.filter(l => l.classId === k.id).slice(0, 8);
          return (
            <section key={e.id} className="pt-card">
              <h3><i style={{ background: colorFor(k.subject) }} />{k.title}</h3>
              {[...new Set(lessons.map(l => l.period))].map(period => {
                const fee = fees.find(b => b.fee.classId === k.id && b.fee.period === period);
                const locked = fee && fee.balance > 0 && !lessonAccess(lessons.find(l => l.period === period)!, {
                  studentId: s.id, enrolled: true, freeCard: e.concession === 'free', balancesForStudent: fees, today: m.today, settings: m.doc.settings,
                }).open;
                return (
                  <div key={period} className="pt-month">
                    <div className="pt-month-h">
                      <b>{month(period, 'long')}</b>
                      {locked && fee ? <button className="pt-mini" onClick={() => setPaying([fee.fee.id])}>Pay {lkr(fee.balance)} to open</button>
                        : fee && fee.balance > 0 ? <span className="pt-tag warn">Open · pay by {dateLabel(fee.fee.dueOn)}</span>
                        : <span className="pt-tag ok">{e.concession === 'free' ? 'Free card' : 'Paid'}</span>}
                    </div>
                    {lessons.filter(l => l.period === period).map(l => {
                      const acc = lessonAccess(l, {
                        studentId: s.id, enrolled: e.fromPeriod <= l.period, freeCard: e.concession === 'free',
                        balancesForStudent: fees, today: m.today, settings: m.doc.settings,
                      });
                      return (
                        <button key={l.id} className={`pt-lesson${acc.open ? '' : ' locked'}`} onClick={() => {
                          if (acc.open) toast(`Opening "${l.title}" (demo: no video file)`);
                          else if (acc.reason === 'unpaid' && fee) setPaying([fee.fee.id]);
                        }}>
                          <span className="k" style={{ background: l.kind === 'recording' ? colorFor(k.subject) : '#5B6577' }}><Icon name={acc.open ? (l.kind === 'recording' ? 'play' : 'file') : 'lock'} size={16} /></span>
                          <span><b>{l.title}</b><small>{l.kind === 'recording' ? `Recording · ${Math.floor((l.minutes ?? 0) / 60)} h ${(l.minutes ?? 0) % 60} m` : l.kind === 'paper' ? 'Past paper' : 'Notes'} · {dateLabel(l.postedOn)}</small></span>
                          {!acc.open && acc.reason === 'not-enrolled' && <em className="lock">Joined later</em>}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
              {!lessons.length && <p className="pt-sub">No lessons posted yet.</p>}
            </section>
          );
        })}

        {current === 'results' && (
          <section className="pt-card">
            <h3>Results</h3>
            {m.doc.exams.filter(x => x.published && enr.some(e => e.classId === x.classId)).map(x => {
              const r = rankResults(x, m.doc.results).find(r => r.studentId === s.id);
              if (!r) return null;
              const of = m.doc.results.filter(y => y.examId === x.id).length;
              return (
                <div key={x.id} className="pt-res">
                  <span><b>{x.title}</b><small>{dateLabel(x.date)} · rank {r.rank} of {of}</small></span>
                  <span className="pt-score" style={{ color: r.pct >= 75 ? '#13824A' : r.pct >= 40 ? '#0E1420' : '#C2410C' }}>{r.marks}<small>/{x.maxMarks}</small></span>
                </div>
              );
            })}
            {(() => {
              const mine = m.doc.sessions.filter(ss => enr.some(e => e.classId === ss.classId && e.fromPeriod <= ss.date.slice(0, 7)));
              const here = new Set(m.doc.attendance.filter(a => a.studentId === s.id).map(a => a.sessionId));
              const rate = mine.length ? Math.round((mine.filter(x => here.has(x.id)).length / mine.length) * 100) : 0;
              return <p className="pt-sub">Attendance in the last five weeks: <b>{rate}%</b> ({mine.filter(x => here.has(x.id)).length} of {mine.length} classes)</p>;
            })()}
          </section>
        )}

        {current === 'card' && (
          <section className="pt-card pt-id">
            <Brand />
            <QrCode value={s.indexNo} size={190} />
            <b>{s.name}</b>
            <span>{s.indexNo}</span>
            <small>Show this at the door. The office scans it to mark attendance.</small>
          </section>
        )}

        <p className="pt-help">Questions? WhatsApp the office: <a href={`https://wa.me/${contact.whatsappIntl}`}>{contact.whatsapp}</a></p>
      </main>

      <nav className="pt-tabs">
        {([['fees', 'fees', 'Fees'], ['lessons', 'book', 'Lessons'], ['results', 'award', 'Results'], ['card', 'qr', 'My card']] as const).map(([t, icon, label]) => (
          <button key={t} className={current === t ? 'on' : ''} onClick={() => go(t)}><Icon name={icon} size={20} />{label}</button>
        ))}
      </nav>

      {paying && (
        <Checkout studentId={s.id} feeIds={paying}
          amount={fees.filter(b => paying.includes(b.fee.id)).reduce((t, b) => t + b.balance, 0)}
          onClose={() => setPaying(null)}
          onPaid={(_, no) => { setPaying(null); toast(`Paid · receipt ${no} sent on WhatsApp`); }} />
      )}
    </div>
  );
}
