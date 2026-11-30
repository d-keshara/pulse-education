// Simulated PayHere checkout (sandbox look). The real build redirects to
// PayHere and trusts only its server-to-server notify callback; here we
// record the payment as "online" after a short fake processing step.

import { useState } from 'react';
import { Icon } from '@demo/shell';
import { store } from '../../data/store.ts';
import { lkr } from '../format.ts';

type Method = 'card' | 'lankaqr' | 'ezcash';

export function Checkout({ studentId, feeIds, amount, onClose, onPaid }: {
  studentId: string; feeIds: string[]; amount: number; onClose: () => void; onPaid: (paymentId: string, receiptNo: string) => void;
}) {
  const [method, setMethod] = useState<Method>('card');
  const [state, setState] = useState<'form' | 'busy' | 'error'>('form');

  async function pay() {
    setState('busy');
    await new Promise(r => setTimeout(r, 1300));
    try {
      const p = await store.recordPayment({
        studentId, feeIds, method: method === 'lankaqr' ? 'lankaqr' : 'online', receivedBy: 'Online (PayHere)',
        gatewayRef: `PH-${Date.now().toString(36).toUpperCase()}`,
      });
      onPaid(p.id, p.receiptNo);
    } catch {
      setState('error');
    }
  }

  return (
    <div className="co-ov" onMouseDown={e => e.target === e.currentTarget && state !== 'busy' && onClose()}>
      <div className="co">
        <header><b>PayHere</b><span>Sandbox · demo payment</span><button onClick={onClose} disabled={state === 'busy'} aria-label="Close"><Icon name="x" /></button></header>
        <div className="co-amt"><small>Pulse Institute</small><b>{lkr(amount)}</b></div>
        <div className="co-methods">
          {([['card', 'Visa / Mastercard'], ['lankaqr', 'LankaQR'], ['ezcash', 'eZ Cash']] as [Method, string][]).map(([v, l]) => (
            <button key={v} className={method === v ? 'on' : ''} onClick={() => setMethod(v)}>{l}</button>
          ))}
        </div>
        {method === 'card' && (
          <div className="co-card">
            <label>Card number<input defaultValue="4916 2178 0000 4242" inputMode="numeric" /></label>
            <div><label>Expiry<input defaultValue="12/29" /></label><label>CVV<input defaultValue="123" inputMode="numeric" /></label></div>
          </div>
        )}
        {method === 'lankaqr' && <div className="co-qr"><Icon name="qr" size={64} /><span>Scan with any banking app (demo)</span></div>}
        {method === 'ezcash' && <div className="co-card"><label>eZ Cash mobile<input defaultValue="077 000 0000" /></label></div>}
        {state === 'error' && <p className="co-err">Already paid or nothing to pay.</p>}
        <button className="co-pay" onClick={pay} disabled={state === 'busy'}>
          {state === 'busy' ? 'Processing…' : `Pay ${lkr(amount)}`}
        </button>
        <p className="co-note">Demo only: no card is charged and nothing leaves this browser.</p>
      </div>
    </div>
  );
}
