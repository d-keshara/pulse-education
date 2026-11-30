import { useModel } from '../model.tsx';
import { lkr, methodLabel, month, stampLabel } from '../format.ts';
import { Brand } from '../parts/Brand.tsx';
import { contact } from '../../config.ts';

export function ReceiptPage({ paymentId }: { paymentId: string }) {
  const m = useModel();
  const p = m.doc.payments.find(x => x.id === paymentId);
  if (!p) return <div className="receipt"><p>Receipt not found.</p></div>;
  const s = m.studentById.get(p.studentId)!;
  return (
    <div className="receipt-wrap">
      <article className="receipt">
        <header>
          <Brand />
          <div><b>{m.doc.settings.brand.name}</b><small>{m.doc.settings.address}</small><small>{contact.office} · WhatsApp {contact.whatsapp}</small></div>
        </header>
        <h1>Receipt {p.receiptNo}{p.voidedAt && <span className="void">VOID</span>}</h1>
        <dl>
          <dt>Date</dt><dd>{stampLabel(p.at)}</dd>
          <dt>Student</dt><dd>{s.name} ({s.indexNo})</dd>
          <dt>Paid by</dt><dd>{methodLabel[p.method]}{p.note ? ` · ref ${p.note}` : ''}</dd>
          <dt>Received by</dt><dd>{p.receivedBy}</dd>
        </dl>
        <table>
          <thead><tr><th>Class</th><th>Month</th><th>Amount</th></tr></thead>
          <tbody>
            {p.allocations.map(a => {
              const f = m.doc.fees.find(x => x.id === a.feeId)!;
              return <tr key={a.feeId}><td>{m.classById.get(f.classId)?.title}</td><td>{month(f.period, 'long')} {f.period.slice(0, 4)}</td><td>{lkr(a.amount)}</td></tr>;
            })}
          </tbody>
          <tfoot><tr><td colSpan={2}>Total</td><td>{lkr(p.amount)}</td></tr></tfoot>
        </table>
        {p.voidedAt && <p className="void-note">Voided {stampLabel(p.voidedAt)}: {p.voidReason}</p>}
        <footer>Demo receipt · Pulse is a demo system by {contact.maker.name}</footer>
      </article>
      <button className="print" onClick={() => window.print()}>Print</button>
    </div>
  );
}
