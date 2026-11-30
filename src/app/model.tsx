// Shared read model for all screens: the store snapshot plus lookups that
// most pages need (fee balances, maps by id). Rebuilt on every store change.

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { MembershipDoc } from '@demo/data';
import {
  balances, colomboNow, periodOf, type Enrollment, type FeeBalance, type Klass, type Student, type Teacher,
} from '@demo/engine-membership';
import { useSnapshot } from '@demo/shell';
import { store } from '../data/store.ts';

export interface Model {
  doc: MembershipDoc;
  today: string;
  period: string;
  bal: Map<string, FeeBalance>;
  classById: Map<string, Klass>;
  studentById: Map<string, Student>;
  teacherById: Map<string, Teacher>;
  enrollmentsOf: (studentId: string) => Enrollment[];
  rosterOf: (classId: string, period?: string) => Enrollment[];
  feesOf: (studentId: string) => FeeBalance[];
  owed: (studentId: string) => number;
}

const Ctx = createContext<Model | null>(null);

const load = () => store.snapshot();
const subscribe = (fn: () => void) => store.subscribe(fn);

export function ModelProvider({ children, fallback }: { children: ReactNode; fallback?: ReactNode }) {
  const doc = useSnapshot(load, subscribe);
  const model = useMemo(() => (doc ? build(doc) : null), [doc]);
  if (!model) return <>{fallback}</>;
  return <Ctx.Provider value={model}>{children}</Ctx.Provider>;
}

export function useModel(): Model {
  const m = useContext(Ctx);
  if (!m) throw new Error('ModelProvider missing');
  return m;
}

function build(doc: MembershipDoc): Model {
  const today = colomboNow().date;
  const bal = balances(doc.fees, doc.payments, today);
  const byStudent = new Map<string, FeeBalance[]>();
  for (const b of bal.values()) {
    const list = byStudent.get(b.fee.studentId);
    if (list) list.push(b);
    else byStudent.set(b.fee.studentId, [b]);
  }
  const enr = new Map<string, Enrollment[]>();
  for (const e of doc.enrollments) {
    const list = enr.get(e.studentId);
    if (list) list.push(e);
    else enr.set(e.studentId, [e]);
  }
  const period = periodOf(today);
  return {
    doc, today, period, bal,
    classById: new Map(doc.classes.map(c => [c.id, c])),
    studentById: new Map(doc.students.map(s => [s.id, s])),
    teacherById: new Map(doc.teachers.map(t => [t.id, t])),
    enrollmentsOf: id => enr.get(id) ?? [],
    rosterOf: (classId, p = period) =>
      doc.enrollments.filter(e => e.classId === classId && e.fromPeriod <= p && (!e.toPeriod || p <= e.toPeriod)),
    feesOf: id => (byStudent.get(id) ?? []).sort((a, b) => a.fee.period.localeCompare(b.fee.period)),
    owed: id => (byStudent.get(id) ?? []).reduce((t, b) => t + b.balance, 0),
  };
}
