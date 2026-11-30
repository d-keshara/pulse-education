// The membership store: every screen reads and writes through this async
// interface. `createLocalMembershipStore` keeps data in the browser for demos;
// a Supabase adapter implements the same interface for real clients (the SQL
// functions in supabase/migrations do the same work server-side).

import {
  allocate, balances, colomboNow, generateFees, periodOf, receiptNo, settleInFull,
  type Allocation, type Attendance, type Cents, type Concession, type Enrollment, type Exam, type Fee,
  type Klass, type Lesson, type PayMethod, type Payment, type Period, type Result, type Session,
  type Settings, type Student, type Teacher,
} from '@demo/engine-membership';
import { templates, type Brand, type Channel, type Message } from '@demo/notify';
import { createLocalDB, uid, type ChangeEvent, type LocalDoc } from './local.ts';

export interface InstituteSettings extends Settings {
  brand: Brand;
  receiptPrefix: string;
  indexPrefix: string;
  address: string;
  hours: string;
}

export interface Application {
  id: string;
  submittedAt: string;
  status: 'new' | 'approved' | 'rejected';
  name: string;
  gender: 'f' | 'm';
  school: string;
  grade: string;
  phone: string;
  guardian: { name: string; relation: string; phone: string };
  classIds: string[];
  note?: string;
  consent: boolean;
  studentId?: string;
}

export interface AuditEntry {
  at: string;
  actor: string;
  action: string;
  detail: string;
}

export interface MembershipDoc extends LocalDoc {
  settings: InstituteSettings;
  teachers: Teacher[];
  classes: Klass[];
  students: Student[];
  enrollments: Enrollment[];
  fees: Fee[];
  payments: Payment[];
  sessions: Session[];
  attendance: Attendance[];
  lessons: Lesson[];
  exams: Exam[];
  results: Result[];
  applications: Application[];
  messages: Message[];
  audit: AuditEntry[];
  counters: { receipt: number; index: number };
}

export interface PaymentInput {
  studentId: string;
  method: PayMethod;
  receivedBy: string;
  /** Settle these fees in full ("Mark paid")… */
  feeIds?: string[];
  /** …or spread an amount over the oldest open fees. */
  amount?: Cents;
  note?: string;
  gatewayRef?: string;
}

export interface MembershipStore {
  snapshot(): Promise<MembershipDoc>;
  subscribe(fn: (e: ChangeEvent) => void): () => void;
  reset(): Promise<void>;

  recordPayment(input: PaymentInput): Promise<Payment>;
  voidPayment(id: string, reason: string, actor: string): Promise<void>;
  sendReminders(studentIds: string[], channel?: Channel): Promise<Message[]>;

  saveStudent(student: Student): Promise<Student>;
  enroll(input: { studentId: string; classId: string; concession: Concession; fromPeriod?: Period }): Promise<Enrollment>;
  setConcession(enrollmentId: string, concession: Concession): Promise<void>;
  endEnrollment(enrollmentId: string, lastPeriod: Period): Promise<void>;

  submitApplication(input: Omit<Application, 'id' | 'submittedAt' | 'status'>): Promise<Application>;
  approveApplication(id: string, choices: { classId: string; concession: Concession }[], actor: string): Promise<Student>;
  rejectApplication(id: string, actor: string): Promise<void>;

  saveClass(klass: Klass): Promise<Klass>;
  openSession(classId: string, date: string, topic: string): Promise<Session>;
  markAttendance(sessionId: string, studentId: string, method: 'qr' | 'manual'): Promise<'marked' | 'already'>;
  unmarkAttendance(sessionId: string, studentId: string): Promise<void>;

  postLesson(lesson: Omit<Lesson, 'id' | 'postedOn'>): Promise<Lesson>;
  saveExam(exam: Exam): Promise<Exam>;
  saveResults(examId: string, results: Result[]): Promise<void>;
  publishExam(examId: string, notify: boolean): Promise<void>;

  updateSettings(patch: Partial<Settings>): Promise<void>;
}

const methodName: Record<PayMethod, string> = {
  cash: 'cash', card: 'card', bank: 'bank transfer', online: 'online payment', lankaqr: 'LankaQR',
};

export function createLocalMembershipStore({
  key, version, seed,
}: {
  key: string;
  version: number;
  seed: () => MembershipDoc;
}): MembershipStore {
  const today = () => colomboNow().date;
  const db = createLocalDB<MembershipDoc>({ key, version, today, seed });

  /** Read, make sure this month's fees exist, and hand back a draft to mutate. */
  function draft(): MembershipDoc {
    const doc = structuredClone(db.read());
    const period = periodOf(today());
    const fresh = generateFees(period, {
      enrollments: doc.enrollments, classes: doc.classes, fees: doc.fees, settings: doc.settings, newId: () => uid('f'),
    });
    if (fresh.length) doc.fees.push(...fresh);
    return doc;
  }

  function commit(doc: MembershipDoc, event: ChangeEvent) {
    db.write(doc, event);
  }

  function audit(doc: MembershipDoc, actor: string, action: string, detail: string) {
    doc.audit.unshift({ at: colomboNow().stamp, actor, action, detail });
    doc.audit.length = Math.min(doc.audit.length, 300);
  }

  function message(doc: MembershipDoc, m: Omit<Message, 'id' | 'at' | 'status'>): Message {
    const msg: Message = { ...m, id: uid('m'), at: colomboNow().stamp, status: 'sent' };
    doc.messages.unshift(msg);
    return msg;
  }

  const find = <T extends { id: string }>(list: T[], id: string, what: string): T => {
    const x = list.find(i => i.id === id);
    if (!x) throw new Error(`${what} not found`);
    return x;
  };

  return {
    async snapshot() {
      const doc = db.read();
      // keep reads cheap; only materialise new monthly fees when needed
      const period = periodOf(today());
      const missing = generateFees(period, {
        enrollments: doc.enrollments, classes: doc.classes, fees: doc.fees, settings: doc.settings, newId: () => uid('f'),
      });
      if (!missing.length) return doc;
      const next = { ...doc, fees: [...doc.fees, ...missing] };
      commit(next, { type: 'fees' });
      return next;
    },
    subscribe: fn => db.subscribe(fn),
    async reset() { db.reset(); },

    async recordPayment(input) {
      const doc = draft();
      const now = colomboNow();
      const all = balances(doc.fees.filter(f => f.studentId === input.studentId), doc.payments, now.date);
      let allocations: Allocation[];
      if (input.feeIds) allocations = settleInFull(input.feeIds, all);
      else {
        const res = allocate(input.amount ?? 0, [...all.values()]);
        if (res.left > 0) throw new Error('Amount is more than the student owes');
        allocations = res.allocations;
      }
      const amount = allocations.reduce((t, a) => t + a.amount, 0);
      if (amount <= 0) throw new Error('Nothing to pay');
      if (input.gatewayRef && doc.payments.some(p => p.note === input.gatewayRef)) {
        throw new Error('Payment already recorded');
      }
      doc.counters.receipt += 1;
      const payment: Payment = {
        id: uid('p'), receiptNo: receiptNo(doc.settings.receiptPrefix, periodOf(now.date), doc.counters.receipt),
        studentId: input.studentId, amount, method: input.method, receivedBy: input.receivedBy, at: now.stamp,
        allocations, note: input.note ?? input.gatewayRef,
      };
      doc.payments.push(payment);
      const student = find(doc.students, input.studentId, 'Student');
      const items = allocations.map(a => {
        const fee = doc.fees.find(f => f.id === a.feeId)!;
        const klass = doc.classes.find(c => c.id === fee.classId)!;
        return `${klass.subject} ${fee.period.slice(5)}/${fee.period.slice(2, 4)}`;
      });
      message(doc, {
        studentId: student.id, channel: 'whatsapp', template: 'receipt', to: student.phone,
        body: templates.receipt(doc.settings.brand, {
          name: student.name, receiptNo: payment.receiptNo, amount, method: methodName[input.method], items,
        }),
      });
      audit(doc, input.receivedBy, 'payment', `${payment.receiptNo} · ${student.name} · ${amount / 100}`);
      commit(doc, { type: 'payment', id: payment.id, studentId: student.id });
      return payment;
    },

    async voidPayment(id, reason, actor) {
      const doc = draft();
      const p = find(doc.payments, id, 'Payment');
      if (p.voidedAt) return;
      p.voidedAt = colomboNow().stamp;
      p.voidReason = reason;
      audit(doc, actor, 'void', `${p.receiptNo} · ${reason}`);
      commit(doc, { type: 'void', id });
    },

    async sendReminders(studentIds, channel = 'whatsapp') {
      const doc = draft();
      const now = colomboNow();
      const all = balances(doc.fees, doc.payments, now.date);
      const sent: Message[] = [];
      for (const sid of studentIds) {
        const student = doc.students.find(s => s.id === sid);
        if (!student) continue;
        const open = [...all.values()].filter(b => b.fee.studentId === sid && b.balance > 0 && now.date > b.fee.dueOn);
        if (!open.length) continue;
        const byClass = new Map<string, { subject: string; periods: Period[]; amount: Cents }>();
        for (const b of open.sort((x, y) => x.fee.period.localeCompare(y.fee.period))) {
          const klass = doc.classes.find(c => c.id === b.fee.classId)!;
          const line = byClass.get(klass.id) ?? { subject: klass.title, periods: [], amount: 0 };
          line.periods.push(b.fee.period);
          line.amount += b.balance;
          byClass.set(klass.id, line);
        }
        sent.push(message(doc, {
          studentId: sid, channel, template: 'fee_reminder',
          to: channel === 'whatsapp' || channel === 'sms' ? student.phone : student.guardian.phone,
          body: templates.fee_reminder(doc.settings.brand, { name: student.name, indexNo: student.indexNo, lines: [...byClass.values()] }),
        }));
      }
      audit(doc, 'Office', 'reminders', `${sent.length} ${channel} reminders`);
      commit(doc, { type: 'messages', count: sent.length });
      return sent;
    },

    async saveStudent(student) {
      const doc = draft();
      const i = doc.students.findIndex(s => s.id === student.id);
      if (i >= 0) doc.students[i] = student;
      else {
        doc.counters.index += 1;
        student = { ...student, id: student.id || uid('s'), indexNo: `${doc.settings.indexPrefix}-${String(doc.counters.index).padStart(4, '0')}` };
        doc.students.push(student);
      }
      commit(doc, { type: 'student', id: student.id });
      return student;
    },

    async enroll({ studentId, classId, concession, fromPeriod }) {
      const doc = draft();
      const period = fromPeriod ?? periodOf(today());
      const existing = doc.enrollments.find(e => e.studentId === studentId && e.classId === classId && !e.toPeriod);
      if (existing) return existing;
      const e: Enrollment = { id: uid('e'), studentId, classId, fromPeriod: period, concession };
      doc.enrollments.push(e);
      doc.fees.push(...generateFees(period, {
        enrollments: [e], classes: doc.classes, fees: doc.fees, settings: doc.settings, newId: () => uid('f'),
      }));
      commit(doc, { type: 'enroll', id: e.id, studentId });
      return e;
    },

    async setConcession(enrollmentId, concession) {
      const doc = draft();
      const e = find(doc.enrollments, enrollmentId, 'Enrollment');
      e.concession = concession;
      // re-price this month's unpaid fee so the change is visible now
      const period = periodOf(today());
      const all = balances(doc.fees, doc.payments, today());
      const fee = doc.fees.find(f => f.enrollmentId === e.id && f.period === period);
      if (fee && all.get(fee.id)?.paid === 0) {
        doc.fees = doc.fees.filter(f => f.id !== fee.id);
        doc.fees.push(...generateFees(period, { enrollments: [e], classes: doc.classes, fees: doc.fees, settings: doc.settings, newId: () => uid('f') }));
      }
      audit(doc, 'Office', 'concession', `${e.studentId} → ${concession}`);
      commit(doc, { type: 'enroll', id: e.id, studentId: e.studentId });
    },

    async endEnrollment(enrollmentId, lastPeriod) {
      const doc = draft();
      const e = find(doc.enrollments, enrollmentId, 'Enrollment');
      e.toPeriod = lastPeriod;
      // drop fees after the last month unless money was already put against them
      const paidFees = new Set(doc.payments.filter(p => !p.voidedAt).flatMap(p => p.allocations.map(a => a.feeId)));
      doc.fees = doc.fees.filter(f => f.enrollmentId !== e.id || f.period <= lastPeriod || paidFees.has(f.id));
      audit(doc, 'Office', 'class ended', `${e.studentId} · ${e.classId} after ${lastPeriod}`);
      commit(doc, { type: 'enroll', id: e.id, studentId: e.studentId });
    },

    async submitApplication(input) {
      const doc = draft();
      if (!input.consent) throw new Error('Consent is required');
      const app: Application = { ...input, id: uid('a'), submittedAt: colomboNow().stamp, status: 'new' };
      doc.applications.unshift(app);
      message(doc, {
        channel: 'whatsapp', template: 'application_received', to: input.guardian.phone || input.phone,
        body: templates.application_received(doc.settings.brand, { name: input.name }),
      });
      commit(doc, { type: 'application', id: app.id });
      return app;
    },

    async approveApplication(id, choices, actor) {
      const doc = draft();
      const app = find(doc.applications, id, 'Application');
      if (app.status !== 'new') throw new Error('Already handled');
      doc.counters.index += 1;
      const student: Student = {
        id: uid('s'), indexNo: `${doc.settings.indexPrefix}-${String(doc.counters.index).padStart(4, '0')}`,
        name: app.name, gender: app.gender, school: app.school, grade: app.grade, phone: app.phone,
        guardian: app.guardian, status: 'active', joinedOn: today(),
      };
      doc.students.push(student);
      const period = periodOf(today());
      const enrollments = choices.map(c => ({ id: uid('e'), studentId: student.id, classId: c.classId, fromPeriod: period, concession: c.concession }));
      doc.enrollments.push(...enrollments);
      doc.fees.push(...generateFees(period, { enrollments, classes: doc.classes, fees: doc.fees, settings: doc.settings, newId: () => uid('f') }));
      app.status = 'approved';
      app.studentId = student.id;
      message(doc, {
        studentId: student.id, channel: 'whatsapp', template: 'welcome', to: student.phone,
        body: templates.welcome(doc.settings.brand, {
          name: student.name, indexNo: student.indexNo,
          classes: choices.map(c => doc.classes.find(k => k.id === c.classId)?.title ?? ''),
        }),
      });
      audit(doc, actor, 'admission', `${student.indexNo} · ${student.name}`);
      commit(doc, { type: 'admission', id: student.id });
      return student;
    },

    async rejectApplication(id, actor) {
      const doc = draft();
      const app = find(doc.applications, id, 'Application');
      app.status = 'rejected';
      audit(doc, actor, 'application rejected', app.name);
      commit(doc, { type: 'application', id });
    },

    async saveClass(klass) {
      const doc = draft();
      const k = { ...klass, id: klass.id || uid('c') };
      const i = doc.classes.findIndex(c => c.id === k.id);
      if (i >= 0) doc.classes[i] = k;
      else doc.classes.push(k);
      commit(doc, { type: 'class', id: k.id });
      return k;
    },

    async openSession(classId, date, topic) {
      const doc = draft();
      let s = doc.sessions.find(x => x.classId === classId && x.date === date);
      if (!s) {
        s = { id: uid('ss'), classId, date, topic };
        doc.sessions.push(s);
      } else s.topic = topic || s.topic;
      commit(doc, { type: 'session', id: s.id });
      return s;
    },

    async markAttendance(sessionId, studentId, method) {
      const doc = draft();
      if (doc.attendance.some(a => a.sessionId === sessionId && a.studentId === studentId)) return 'already';
      doc.attendance.push({ sessionId, studentId, method, at: colomboNow().stamp });
      commit(doc, { type: 'attendance', id: sessionId, studentId });
      return 'marked';
    },

    async unmarkAttendance(sessionId, studentId) {
      const doc = draft();
      doc.attendance = doc.attendance.filter(a => !(a.sessionId === sessionId && a.studentId === studentId));
      commit(doc, { type: 'attendance', id: sessionId, studentId });
    },

    async postLesson(input) {
      const doc = draft();
      const lesson: Lesson = { ...input, id: uid('l'), postedOn: today() };
      doc.lessons.unshift(lesson);
      commit(doc, { type: 'lesson', id: lesson.id });
      return lesson;
    },

    async saveExam(exam) {
      const doc = draft();
      const e = { ...exam, id: exam.id || uid('x') };
      const i = doc.exams.findIndex(x => x.id === e.id);
      if (i >= 0) doc.exams[i] = e;
      else doc.exams.unshift(e);
      commit(doc, { type: 'exam', id: e.id });
      return e;
    },

    async saveResults(examId, results) {
      const doc = draft();
      doc.results = [...doc.results.filter(r => r.examId !== examId), ...results.filter(r => Number.isFinite(r.marks))];
      commit(doc, { type: 'results', id: examId });
    },

    async publishExam(examId, notify) {
      const doc = draft();
      const exam = find(doc.exams, examId, 'Exam');
      exam.published = true;
      if (notify) {
        const rows = doc.results.filter(r => r.examId === examId).sort((a, b) => b.marks - a.marks);
        rows.forEach(r => {
          const s = doc.students.find(x => x.id === r.studentId);
          if (!s) return;
          const rank = rows.findIndex(x => x.marks === r.marks) + 1;
          message(doc, {
            studentId: s.id, channel: 'whatsapp', template: 'results', to: s.guardian.phone || s.phone,
            body: templates.results(doc.settings.brand, { name: s.name, exam: exam.title, marks: r.marks, max: exam.maxMarks, rank }),
          });
        });
      }
      audit(doc, 'Office', 'results published', exam.title);
      commit(doc, { type: 'exam', id: examId });
    },

    async updateSettings(patch) {
      const doc = draft();
      doc.settings = { ...doc.settings, ...patch };
      commit(doc, { type: 'settings' });
    },
  };
}
