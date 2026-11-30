// Store behaviour on top of the real seed (memory fallback, no browser needed).
import { beforeEach, describe, expect, it } from 'vitest';
import { balances, colomboNow, periodOf } from '@demo/engine-membership';
import { store } from './store.ts';

const today = () => colomboNow().date;
const openFees = (doc: Awaited<ReturnType<typeof store.snapshot>>, sid: string) =>
  [...balances(doc.fees.filter(f => f.studentId === sid), doc.payments, today()).values()].filter(b => b.balance > 0);

beforeEach(async () => { await store.reset(); });

describe('local membership store', () => {
  it('seeds a realistic institute', async () => {
    const doc = await store.snapshot();
    expect(doc.students.length).toBeGreaterThan(150);
    expect(doc.classes).toHaveLength(14);
    expect(doc.fees.some(f => f.period === periodOf(today()))).toBe(true);
    expect(doc.applications.filter(a => a.status === 'new')).toHaveLength(4);
  });

  it('marks fees paid with a receipt and a WhatsApp receipt message', async () => {
    let doc = await store.snapshot();
    const nimali = doc.students.find(s => s.name === 'Nimali Silva')!;
    const open = openFees(doc, nimali.id);
    expect(open.length).toBeGreaterThan(0);
    const p = await store.recordPayment({ studentId: nimali.id, method: 'cash', receivedBy: 'Office', feeIds: open.map(b => b.fee.id) });
    doc = await store.snapshot();
    expect(openFees(doc, nimali.id)).toHaveLength(0);
    expect(p.receiptNo).toMatch(/^PL-\d{4}-\d{4}$/);
    expect(doc.messages[0]!.template).toBe('receipt');
  });

  it('part payments clear the oldest month first and refuse overpaying', async () => {
    let doc = await store.snapshot();
    const nimali = doc.students.find(s => s.name === 'Nimali Silva')!;
    const open = openFees(doc, nimali.id).sort((a, b) => a.fee.period.localeCompare(b.fee.period));
    const owed = open.reduce((t, b) => t + b.balance, 0);
    await expect(store.recordPayment({ studentId: nimali.id, method: 'cash', receivedBy: 'Office', amount: owed + 100 })).rejects.toThrow();
    await store.recordPayment({ studentId: nimali.id, method: 'cash', receivedBy: 'Office', amount: open[0]!.balance });
    doc = await store.snapshot();
    const after = openFees(doc, nimali.id);
    expect(after.find(b => b.fee.id === open[0]!.fee.id)).toBeUndefined();
  });

  it('voiding a payment puts the months back to due', async () => {
    let doc = await store.snapshot();
    const kasun = doc.students.find(s => s.name === 'Kasun Perera')!;
    const p = doc.payments.filter(x => x.studentId === kasun.id).at(-1)!;
    await store.voidPayment(p.id, 'wrong student', 'Office');
    doc = await store.snapshot();
    const due = openFees(doc, kasun.id).map(b => b.fee.id);
    expect(p.allocations.every(a => due.includes(a.feeId))).toBe(true);
  });

  it('approving an application creates the student, fees and a welcome message', async () => {
    let doc = await store.snapshot();
    const app = doc.applications.find(a => a.status === 'new')!;
    const s = await store.approveApplication(app.id, app.classIds.map(classId => ({ classId, concession: 'half' as const })), 'Office');
    doc = await store.snapshot();
    expect(doc.students.find(x => x.id === s.id)!.indexNo).toMatch(/^PL-\d{4}$/);
    const fees = doc.fees.filter(f => f.studentId === s.id);
    expect(fees).toHaveLength(app.classIds.length);
    expect(fees.every(f => f.amount < doc.classes.find(k => k.id === f.classId)!.monthlyFee)).toBe(true);
    expect(doc.messages[0]!.template).toBe('welcome');
    await expect(store.approveApplication(app.id, [], 'Office')).rejects.toThrow();
  });

  it('ending a class before this month drops the unpaid current fee', async () => {
    let doc = await store.snapshot();
    const period = periodOf(today());
    const nimali = doc.students.find(s => s.name === 'Nimali Silva')!;
    const e = doc.enrollments.find(x => x.studentId === nimali.id)!;
    const before = doc.fees.find(f => f.enrollmentId === e.id && f.period === period);
    expect(before).toBeDefined();
    const prev = doc.fees.filter(f => f.enrollmentId === e.id && f.period < period).at(-1)!.period;
    await store.endEnrollment(e.id, prev);
    doc = await store.snapshot();
    expect(doc.fees.find(f => f.enrollmentId === e.id && f.period === period)).toBeUndefined();
  });

  it('sends one reminder per student with overdue fees only', async () => {
    let doc = await store.snapshot();
    const ids = doc.students.map(s => s.id);
    const sent = await store.sendReminders(ids);
    doc = await store.snapshot();
    const overdue = new Set([...balances(doc.fees, doc.payments, today()).values()]
      .filter(b => b.balance > 0 && today() > b.fee.dueOn).map(b => b.fee.studentId));
    expect(sent).toHaveLength(overdue.size);
    expect(sent.every(m => m.body.includes('/pay/PL-'))).toBe(true);
  });

  it('marks attendance once per session', async () => {
    const doc = await store.snapshot();
    const k = doc.classes[0]!;
    const s = await store.openSession(k.id, today(), 'Test');
    const sid = doc.enrollments.find(e => e.classId === k.id)!.studentId;
    expect(await store.markAttendance(s.id, sid, 'qr')).toBe('marked');
    expect(await store.markAttendance(s.id, sid, 'manual')).toBe('already');
  });
});
