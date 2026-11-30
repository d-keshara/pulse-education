// Public pay page: the link in WhatsApp reminders (pulse.oreveon.com/pay/PL-0098).
// No login: the index number shows only the first name and what is due.

import { useState } from 'react';
import { Icon } from '@demo/shell';
import { useModel } from '../model.tsx';
import { lkr, month } from '../format.ts';
import { Checkout } from '../parts/Checkout.tsx';
import { Brand } from '../parts/Brand.tsx';

export function PayPage({ indexNo }: { indexNo: string }) {
  const m = useModel();
  const [code, setCode] = useState(indexNo);
  const [paying, setPaying] = useState(false);
  const [done, setDone] = useState<{ id: string; no: string } | null>(null);
  const s = m.doc.students.find(x => x.indexNo.toUpperCase() === code.trim().toUpperCase());
  const open = s ? m.feesOf(s.id).filter(b => b.balance > 0) : [];
  const total = open.reduce((t, b) => t + b.balance, 0);

  return (
    <div className="paypage">
      <div className="pp-card">
        <Brand />
        <h1>Pay class fees</h1>
        <label className="pp-in">Index number<input value={code} onChange={e => { setCode(e.target.value); setDone(null); }} placeholder="PL-0002" /></label>
        {s ? (
          done ? (
            <div className="pp-done"><Icon name="check" size={28} /><b>Thank you, {s.name.split(' ')[0]}!</b><span>Receipt {done.no} was sent on WhatsApp.</span><a href={`#/receipt/${done.id}`}>View receipt</a></div>
          ) : total ? (
            <>
              <p className="pp-who">Fees for <b>{s.name.split(' ')[0]}</b> ({s.indexNo})</p>
              <ul className="pp-list">
                {open.map(b => <li key={b.fee.id}><span>{m.classById.get(b.fee.classId)?.title}<small>{month(b.fee.period, 'long')} {b.fee.period.slice(0, 4)}</small></span><b>{lkr(b.balance)}</b></li>)}
              </ul>
              <button className="pp-pay" onClick={() => setPaying(true)}>Pay {lkr(total)}</button>
            </>
          ) : <p className="pp-who">Nothing to pay for {s.name.split(' ')[0]}. All fees are paid.</p>
        ) : code.trim().length >= 4 ? <p className="pp-who">No student with that index number.</p> : <p className="pp-who">Enter the index number on the class card.</p>}
        <p className="pp-note">Demo payment page by <a href="https://www.oreveon.com">D. Kezara</a>. No card is charged.</p>
      </div>
      {paying && s && (
        <Checkout studentId={s.id} feeIds={open.map(b => b.fee.id)} amount={total} onClose={() => setPaying(false)}
          onPaid={(id, no) => { setPaying(false); setDone({ id, no }); }} />
      )}
    </div>
  );
}
