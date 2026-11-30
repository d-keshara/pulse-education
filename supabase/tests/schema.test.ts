// Runs the real migration against an in-process Postgres (PGlite) with small
// stand-ins for Supabase's auth schema, then checks the money rules and RLS.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

const sql = (f: string) => readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8');
const db = new PGlite();

const ids = { owner: '00000000-0000-0000-0000-000000000001', parent: '00000000-0000-0000-0000-000000000002' };

async function as(user: string | null, fn: () => Promise<unknown>) {
  await db.exec(`set role ${user ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${user ?? ''}', false);`);
  try { return await fn(); } finally { await db.exec('reset role;'); }
}

beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  `);
  await db.exec(sql('0001_membership.sql'));
  await db.exec(`
    grant usage on schema public, auth to anon, authenticated;
    grant all on all tables in schema public to anon, authenticated;
    grant all on all sequences in schema public to anon, authenticated;
    grant execute on all functions in schema public, auth to anon, authenticated;
    insert into auth.users values ('${ids.owner}'), ('${ids.parent}');
    insert into settings (name) values ('Pulse');
    insert into profiles values ('${ids.owner}', 'owner', 'Owner', null, now());
    insert into profiles values ('${ids.parent}', 'parent', 'Parent', null, now());
    insert into teachers (id, name, phone) values ('10000000-0000-0000-0000-000000000001', 'T', '070');
    insert into classes (id, code, subject, title, teacher_id, batch, medium, monthly_fee)
      values ('20000000-0000-0000-0000-000000000001', 'PHY27', 'Physics', 'Physics', '10000000-0000-0000-0000-000000000001', '2027 A/L', 'sinhala', 250000);
    insert into students (id, index_no, name) values
      ('30000000-0000-0000-0000-000000000001', 'PL-0001', 'Kasun'),
      ('30000000-0000-0000-0000-000000000002', 'PL-0002', 'Nimali'),
      ('30000000-0000-0000-0000-000000000003', 'PL-0003', 'Free card');
    insert into enrollments (student_id, class_id, from_period, concession) values
      ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '2026-09', 'full'),
      ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', '2026-09', 'half'),
      ('30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', '2026-09', 'free');
    insert into student_access values ('${ids.parent}', '30000000-0000-0000-0000-000000000001');
  `);
});

describe('schema', () => {
  it('generates monthly fees idempotently with half and free cards', async () => {
    const first = await db.query<{ n: number }>(`select generate_month_fees('2026-11') as n`);
    expect(first.rows[0]!.n).toBe(2);
    const again = await db.query<{ n: number }>(`select generate_month_fees('2026-11') as n`);
    expect(again.rows[0]!.n).toBe(0);
    const half = await db.query<{ amount: number }>(`select amount from fees where student_id = '30000000-0000-0000-0000-000000000002'`);
    expect(half.rows[0]!.amount).toBe(125000);
  });

  it('records a payment atomically and derives the balance', async () => {
    const fee = (await db.query<{ id: string }>(`select id from fees where student_id = '30000000-0000-0000-0000-000000000001'`)).rows[0]!;
    const pay = await as(ids.owner, () => db.query<{ receipt_no: string; amount: number }>(
      `select * from record_payment('30000000-0000-0000-0000-000000000001', 'cash', $1::jsonb, 'Office')`,
      [JSON.stringify([{ feeId: fee.id, amount: 250000 }])])) as { rows: { receipt_no: string; amount: number }[] };
    expect(pay.rows[0]!.amount).toBe(250000);
    expect(pay.rows[0]!.receipt_no).toMatch(/^PL-\d{4}-0001$/);
    const bal = await db.query<{ balance: number }>(`select balance from fee_balances where id = $1`, [fee.id]);
    expect(bal.rows[0]!.balance).toBe(0);
  });

  it('refuses over-allocation and edits to payments', async () => {
    const fee = (await db.query<{ id: string }>(`select id from fees where student_id = '30000000-0000-0000-0000-000000000001'`)).rows[0]!;
    await expect(as(ids.owner, () => db.query(
      `select record_payment('30000000-0000-0000-0000-000000000001', 'cash', $1::jsonb, 'Office')`,
      [JSON.stringify([{ feeId: fee.id, amount: 100 }])]))).rejects.toThrow(/exceeds/);
    await expect(db.query(`update payments set amount = 1`)).rejects.toThrow(/append-only/);
  });

  it('lets a parent see only their own child, and anon nothing private', async () => {
    const seen = await as(ids.parent, () => db.query<{ name: string }>(`select name from students`)) as { rows: { name: string }[] };
    expect(seen.rows.map(r => r.name)).toEqual(['Kasun']);
    const fees = await as(ids.parent, () => db.query(`select * from fees`)) as { rows: unknown[] };
    expect(fees.rows).toHaveLength(1);
    const anon = await as(null, () => db.query(`select * from students`)) as { rows: unknown[] };
    expect(anon.rows).toHaveLength(0);
    const classes = await as(null, () => db.query(`select * from classes`)) as { rows: unknown[] };
    expect(classes.rows).toHaveLength(1);
  });

  it('blocks non-office users from recording payments', async () => {
    await expect(as(ids.parent, () => db.query(
      `select record_payment('30000000-0000-0000-0000-000000000001', 'cash', '[]'::jsonb, 'x')`))).rejects.toThrow(/not allowed/);
  });
});
