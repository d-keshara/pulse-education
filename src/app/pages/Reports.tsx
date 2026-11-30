import { useState } from 'react';
import { Card, Columns, Donut, HBars, Legend, Page, Segmented, Stat } from '@demo/shell';
import {
  addMonths, arrearsAgeing, collection, collectionByClass, teacherPayouts,
} from '@demo/engine-membership';
import { colorFor } from '../../config.ts';
import { useModel } from '../model.tsx';
import { lkr, methodLabel, month } from '../format.ts';

// colourful on purpose: the dataviz reference palette in its fixed order
const methodColors: Record<string, string> = { cash: '#2a78d6', online: '#1baf7a', lankaqr: '#eda100', bank: '#4a3aa7', card: '#e87ba4' };

export function Reports() {
  const m = useModel();
  const [period, setPeriod] = useState(m.period);
  const months = [-5, -4, -3, -2, -1, 0].map(n => addMonths(m.period, n));
  const col = collection(period, m.bal.values());
  const byClass = collectionByClass(period, m.bal.values());
  const ageing = arrearsAgeing(m.bal.values(), m.today);
  const payouts = teacherPayouts(period, m.doc.payments, m.doc.fees, m.doc.classes);
  const received = m.doc.payments.filter(p => !p.voidedAt && p.at.startsWith(period));
  const byMethod = received.reduce((acc, p) => acc.set(p.method, (acc.get(p.method) ?? 0) + p.amount), new Map<string, number>());
  const income = months.map(p => ({
    label: month(p), highlight: p === period,
    value: m.doc.payments.filter(x => !x.voidedAt && x.at.startsWith(p)).reduce((t, x) => t + x.amount, 0) / 100,
  }));
  const sessions = m.doc.sessions.filter(s => s.date.startsWith(period));
  const expectedSeats = sessions.reduce((t, s) => t + m.rosterOf(s.classId, period).length, 0);
  const presentSeats = m.doc.attendance.filter(a => sessions.some(s => s.id === a.sessionId)).length;
  const attRate = expectedSeats ? Math.round((presentSeats / expectedSeats) * 100) : 0;
  const totalPayout = [...payouts.values()].reduce((t, p) => t + p.teacherShare, 0);

  return (
    <Page title="Reports" className="rep" sub={<Segmented value={period} onChange={setPeriod} options={months.slice(-4).map(p => ({ value: p, label: month(p, p === m.period ? 'long' : 'short') }))} />}>
      <div className="stats">
        <Stat label={`Received in ${month(period, 'long')}`} value={lkr(received.reduce((t, p) => t + p.amount, 0))} tone="g" foot={<small>{received.length} receipts</small>} />
        <Stat label="Fees collected for the month" value={`${col.pct}%`} foot={<small>{lkr(col.collected)} of {lkr(col.expected)}</small>} />
        <Stat label="All arrears today" value={lkr(ageing.d1to30 + ageing.d31to60 + ageing.d60plus)} tone="r" foot={<small>{lkr(ageing.d60plus)} older than 60 days</small>} />
        <Stat label="Attendance" value={`${attRate}%`} tone="b" foot={<small>{presentSeats} of {expectedSeats} seats</small>} />
      </div>
      <div className="rep-grid">
        <Card title="Money received, last 6 months" extra={<span>LKR</span>} className="span2">
          <Columns data={income} color="#2a78d6" format={v => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))} height={150} />
        </Card>
        <Card title="How people paid" extra={<span>{month(period, 'long')}</span>}>
          <div className="donut-row">
            <Donut parts={[...byMethod].map(([k, v]) => ({ label: k, value: v, color: methodColors[k] ?? '#64748B' }))}
              label={<span><b>{received.length}</b>receipts</span>} />
            <Legend items={[...byMethod].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: methodLabel[k] ?? k, color: methodColors[k] ?? '#64748B', value: `${Math.round((v / Math.max(1, received.reduce((t, p) => t + p.amount, 0))) * 100)}%` }))} />
          </div>
        </Card>
        <Card title="Collection by class" className="rep-cls" extra={<span>{month(period, 'long')}</span>}>
          <HBars rows={m.doc.classes.filter(k => byClass.get(k.id)?.expected).map(k => ({
            label: k.code, value: byClass.get(k.id)!.pct, color: colorFor(k.subject), note: `${lkr(byClass.get(k.id)!.collected)} of ${lkr(byClass.get(k.id)!.expected)}`,
          })).sort((a, b) => b.value - a.value)} />
        </Card>
        <Card title="Unpaid fees by age" extra={<span>today</span>}>
          <div className="donut-row">
            <Donut parts={[
              { label: 'Not yet due', value: ageing.current, color: '#94A3B8' },
              { label: '1-30 days', value: ageing.d1to30, color: '#F59E0B' },
              { label: '31-60 days', value: ageing.d31to60, color: '#F97316' },
              { label: '60+ days', value: ageing.d60plus, color: '#EF4444' },
            ]} />
            <Legend items={[
              { label: 'Not yet due', color: '#94A3B8', value: lkr(ageing.current) },
              { label: '1-30 days late', color: '#F59E0B', value: lkr(ageing.d1to30) },
              { label: '31-60 days late', color: '#F97316', value: lkr(ageing.d31to60) },
              { label: '60+ days late', color: '#EF4444', value: lkr(ageing.d60plus) },
            ]} />
          </div>
        </Card>
        <Card title="Teacher payouts" className="rep-pay" extra={<span>from money received in {month(period, 'long')}</span>}>
          <div className="plist">
            {[...payouts.values()].sort((a, b) => b.teacherShare - a.teacherShare).map(p => (
              <div key={p.teacherId}>
                <span>{m.teacherById.get(p.teacherId)?.name}</span><small className="sub">of {lkr(p.collected)}</small>
                <b className="end">{lkr(p.teacherShare)}</b>
              </div>
            ))}
            <div className="tot"><span><b>Total to teachers</b></span><b className="end">{lkr(totalPayout)}</b></div>
          </div>
        </Card>
      </div>
    </Page>
  );
}
