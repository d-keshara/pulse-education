// Sample data for the demo, rebuilt every day relative to "today" in
// Colombo so the fees page always shows the current month, recent arrears
// and this week's classes. Deterministic for a given day.

import { hashString, mulberry32, type Application, type MembershipDoc } from '@demo/data';
import {
  addDays, addMonths, colomboNow, generateFees, periodOf, periodRange, receiptNo, rupees, weekday,
  type Attendance, type Enrollment, type Exam, type Fee, type Klass, type Lesson, type PayMethod,
  type Payment, type Result, type Session, type Student, type Teacher,
} from '@demo/engine-membership';
import { templates, type Message } from '@demo/notify';
import { STORE_VERSION, institute } from '../config.ts';

const teachers: Teacher[] = [
  { id: 't-phy', name: 'Nuwan Karunaratne', phone: '071 000 0101', subjects: ['Physics'], bio: 'B.Sc. (Physical Science), 12 years teaching A/L Physics.' },
  { id: 't-che', name: 'Dilini Gunasekara', phone: '071 000 0102', subjects: ['Chemistry'], bio: 'B.Sc. Special in Chemistry. Theory and revision classes.' },
  { id: 't-mat', name: 'Pradeep Abeysekara', phone: '071 000 0103', subjects: ['Combined Maths'], bio: 'B.Sc. Engineering. Combined Maths theory and papers.' },
  { id: 't-bio', name: 'Sanduni Herath', phone: '071 000 0104', subjects: ['Biology'], bio: 'B.Sc. (Biological Science), M.Phil. reading.' },
  { id: 't-ict', name: 'Kavindu Ekanayake', phone: '071 000 0105', subjects: ['ICT'], bio: 'Software engineer; A/L ICT theory and practicals.' },
  { id: 't-acc', name: 'Chathura Mendis', phone: '071 000 0106', subjects: ['Accounting'], bio: 'Chartered accountancy finalist. A/L Accounting.' },
  { id: 't-eng', name: 'Ruwani Fernando', phone: '071 000 0107', subjects: ['English'], bio: 'B.A. in English. O/L and grade classes.' },
  { id: 't-mol', name: 'Lahiru Bandara', phone: '071 000 0108', subjects: ['Maths'], bio: 'O/L and Grade 10 Maths.' },
  { id: 't-sci', name: 'Ishara Wijeratne', phone: '071 000 0109', subjects: ['Science'], bio: 'O/L Science, theory and papers.' },
];

const C = (id: string, code: string, subject: string, title: string, teacherId: string, batch: string, hall: string,
  day: number, start: string, end: string, fee: number, share = 75, medium: Klass['medium'] = 'sinhala'): Klass => ({
  id, code, subject, title, teacherId, batch, medium, hall, slots: [{ day, start, end }],
  monthlyFee: rupees(fee), teacherSharePct: share, capacity: 120, active: true,
});

const classes: Klass[] = [
  C('c-phy27', 'PHY27', 'Physics', 'Physics Theory', 't-phy', '2027 A/L', 'Hall A', 6, '08:00', '11:00', 2500),
  C('c-phy26', 'PHY26P', 'Physics', 'Physics Paper', 't-phy', '2026 A/L', 'Hall A', 1, '16:00', '18:30', 2000),
  C('c-che27', 'CHE27', 'Chemistry', 'Chemistry Theory', 't-che', '2027 A/L', 'Hall B', 2, '16:00', '19:00', 2250),
  C('c-che26', 'CHE26R', 'Chemistry', 'Chemistry Revision', 't-che', '2026 A/L', 'Hall B', 0, '08:00', '11:00', 2250),
  C('c-mat27', 'MAT27', 'Combined Maths', 'Combined Maths', 't-mat', '2027 A/L', 'Hall A', 6, '11:30', '14:30', 2500),
  C('c-bio27', 'BIO27', 'Biology', 'Biology Theory', 't-bio', '2027 A/L', 'Hall C', 6, '14:00', '17:00', 2250),
  C('c-bio26', 'BIO26P', 'Biology', 'Biology Paper', 't-bio', '2026 A/L', 'Hall C', 0, '11:30', '14:00', 2000),
  C('c-ict27', 'ICT27', 'ICT', 'ICT Theory', 't-ict', '2027 A/L', 'Lab', 3, '14:30', '17:30', 2000, 70),
  C('c-acc27', 'ACC27', 'Accounting', 'Accounting Theory', 't-acc', '2027 A/L', 'Hall B', 4, '15:00', '18:00', 2000),
  C('c-engol', 'ENGOL', 'English', 'English O/L', 't-eng', '2026 O/L', 'Hall C', 1, '14:30', '16:30', 1500, 70, 'english'),
  C('c-matol', 'MATOL', 'Maths', 'Maths O/L', 't-mol', '2026 O/L', 'Hall B', 5, '15:00', '17:30', 1500, 70),
  C('c-sciol', 'SCIOL', 'Science', 'Science O/L', 't-sci', '2026 O/L', 'Hall C', 3, '15:00', '17:30', 1500, 70),
  C('c-mat10', 'MAT10', 'Maths', 'Maths Grade 10', 't-mol', 'Grade 10', 'Hall B', 5, '13:00', '14:45', 1200, 70),
  C('c-eng8', 'ENG8', 'English', 'English Grade 8', 't-eng', 'Grade 8', 'Hall C', 4, '14:00', '15:30', 1000, 70, 'english'),
];

const girls = ['Nimali', 'Tharushi', 'Hasini', 'Sanduni', 'Dinithi', 'Kavindi', 'Sachini', 'Imasha', 'Nethmi', 'Senuri', 'Yasodha', 'Piumi', 'Chamodi', 'Hiruni', 'Methmi', 'Rashmi', 'Dulani', 'Anjali', 'Sewwandi', 'Thisuri', 'Oshadi', 'Gimhani', 'Vihangi', 'Kaveesha'];
const boys = ['Kasun', 'Ravindu', 'Sahan', 'Malith', 'Anjana', 'Dinuka', 'Isuru', 'Chamath', 'Pasindu', 'Sandun', 'Lakshan', 'Thisara', 'Yasiru', 'Hirusha', 'Kavishka', 'Nadun', 'Pubudu', 'Sithum', 'Janith', 'Dulaj', 'Ramesh', 'Vihanga', 'Senura', 'Akila'];
const surnames = ['Perera', 'Silva', 'Fernando', 'Dissanayake', 'Bandara', 'Wickramasinghe', 'Jayawardena', 'Rathnayake', 'Herath', 'Gunawardena', 'Senanayake', 'Kumara', 'Wijesinghe', 'Ekanayake', 'Abeysinghe', 'Karunaratne', 'Samarasinghe', 'Liyanage', 'Weerasinghe', 'Madushanka', 'Pathirana', 'Rajapakse', 'Amarasinghe', 'Jayasuriya', 'Kulathunga', 'Wanigasekara'];
const schools = ['Central College, Anuradhapura', 'Swarnapali Balika Vidyalaya', 'Walisinghe Harischandra College', 'Anuradhapura Maha Vidyalaya', 'St. Joseph\'s College, Anuradhapura', 'Nivaththaka Chethiya Vidyalaya', 'Zahira College, Anuradhapura'];
const relations = ['Mother', 'Father', 'Mother', 'Father', 'Guardian'];

const topics: Record<string, string[]> = {
  Physics: ['Measurements and units', 'Mechanics: motion in a line', 'Projectiles', 'Circular motion', 'Waves and oscillations', 'Thermal physics', 'Electrostatics', 'Current electricity'],
  Chemistry: ['Atomic structure', 'Chemical bonding', 'Gaseous state', 'Energetics', 'Chemical kinetics', 'Equilibrium', 'Organic: reaction types', 'Electrochemistry'],
  'Combined Maths': ['Functions', 'Quadratics', 'Trigonometry', 'Limits', 'Differentiation', 'Vectors', 'Statics', 'Integration'],
  Biology: ['Cell structure', 'Biomolecules', 'Enzymes', 'Photosynthesis', 'Respiration', 'Plant tissues', 'Genetics', 'Evolution'],
  ICT: ['Number systems', 'Logic gates', 'Databases and SQL', 'Python basics', 'Networking', 'Web development', 'Systems analysis', 'E-commerce'],
  Accounting: ['Double entry', 'Trial balance', 'Final accounts', 'Bank reconciliation', 'Partnerships', 'Company accounts', 'Ratio analysis', 'Cash flow'],
  English: ['Reading comprehension', 'Tenses', 'Letter writing', 'Essay structure', 'Reported speech', 'Vocabulary', 'Past paper practice', 'Summary writing'],
  Maths: ['Algebra', 'Geometry', 'Sets and probability', 'Statistics', 'Mensuration', 'Graphs', 'Trigonometry', 'Past paper practice'],
  Science: ['Living world', 'Matter', 'Energy', 'Electricity', 'Chemistry basics', 'Human body', 'Light', 'Past paper practice'],
};

type Group = { batch: string; grade: string; options: string[][]; count: number };
const groups: Group[] = [
  { batch: '2027 A/L', grade: 'Grade 12', count: 64, options: [['c-phy27', 'c-che27', 'c-mat27'], ['c-bio27', 'c-che27', 'c-phy27'], ['c-ict27', 'c-mat27'], ['c-acc27', 'c-ict27'], ['c-bio27', 'c-che27']] },
  { batch: '2026 A/L', grade: 'Grade 13', count: 34, options: [['c-phy26', 'c-che26'], ['c-bio26', 'c-che26'], ['c-phy26'], ['c-bio26']] },
  { batch: '2026 O/L', grade: 'Grade 11', count: 38, options: [['c-matol', 'c-sciol', 'c-engol'], ['c-matol', 'c-sciol'], ['c-engol', 'c-matol']] },
  { batch: 'Grade 10', grade: 'Grade 10', count: 14, options: [['c-mat10']] },
  { batch: 'Grade 8', grade: 'Grade 8', count: 12, options: [['c-eng8']] },
];

const pad2 = (n: number) => String(n).padStart(2, '0');

export function buildSeed(): MembershipDoc {
  const now = colomboNow();
  const today = now.date;
  const rand = mulberry32(hashString(`pulse:${today}`));
  const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)]!;
  const between = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
  const phone = () => `07${pick(['0', '1', '2', '5', '6', '7', '8'])} ${between(100, 999)} ${between(1000, 9999)}`;
  let seq = 0;
  const id = (p: string) => `${p}${(++seq).toString(36)}`;

  const current = periodOf(today);
  const start = addMonths(current, -5);
  const students: Student[] = [];
  const enrollments: Enrollment[] = [];
  const profile = new Map<string, 'good' | 'late' | 'bad' | 'new'>();

  // the named people the demo walk-through relies on come first
  const fixed: { name: string; gender: 'f' | 'm'; group: number; option: number; kind: 'good' | 'late' | 'bad' }[] = [
    { name: 'Kasun Perera', gender: 'm', group: 0, option: 0, kind: 'good' },
    { name: 'Nimali Silva', gender: 'f', group: 0, option: 4, kind: 'late' },
    { name: 'Ravindu Fernando', gender: 'm', group: 0, option: 0, kind: 'good' },
    { name: 'Tharushi Dissanayake', gender: 'f', group: 1, option: 1, kind: 'late' },
    { name: 'Malith Jayawardena', gender: 'm', group: 1, option: 0, kind: 'bad' },
  ];

  let index = 0;
  groups.forEach((g, gi) => {
    for (let i = 0; i < g.count; i++) {
      const f = fixed.find(x => x.group === gi && !students.some(s => s.name === x.name));
      const gender: 'f' | 'm' = f?.gender ?? (rand() < 0.52 ? 'f' : 'm');
      const name = f?.name ?? `${pick(gender === 'f' ? girls : boys)} ${pick(surnames)}`;
      const sid = `s${pad2(++index)}`;
      const joinedMonthsAgo = f ? 5 : rand() < 0.7 ? 5 : between(0, 4);
      const from = addMonths(current, -joinedMonthsAgo);
      const guardianFirst = pick(gender === 'f' ? boys : girls);
      const relation = pick(relations);
      students.push({
        id: sid, indexNo: `${institute.indexPrefix}-${String(index).padStart(4, '0')}`, name, gender,
        school: pick(schools), grade: g.grade, phone: phone(),
        guardian: { name: `${relation === 'Mother' ? pick(girls) : guardianFirst} ${name.split(' ')[1]}`, relation, phone: phone() },
        status: 'active', joinedOn: `${from}-${pad2(between(1, 9))}`,
      });
      const option = g.options[f ? f.option : Math.floor(rand() * g.options.length)]!;
      const r = rand();
      const concession: Enrollment['concession'] = f ? 'full' : r < 0.04 ? 'free' : r < 0.11 ? 'half' : 'full';
      option.forEach((classId, k) =>
        enrollments.push({ id: `e${sid}${k}`, studentId: sid, classId, fromPeriod: from < start ? start : from, concession: k === 0 ? concession : 'full' }));
      const pr = rand();
      profile.set(sid, f?.kind ?? (joinedMonthsAgo === 0 ? 'new' : pr < 0.84 ? 'good' : pr < 0.95 ? 'late' : 'bad'));
    }
  });

  const settings = { ...institute };
  const fees: Fee[] = [];
  for (const p of periodRange(start, current)) {
    fees.push(...generateFees(p, { enrollments, classes, fees, settings, newId: () => id('f') }));
  }

  // payments: one visit per student per month, covering that month's classes
  const raw: Omit<Payment, 'receiptNo'>[] = [];
  const dayOfMonth = Number(today.slice(8));
  const methods: PayMethod[] = ['cash', 'cash', 'cash', 'cash', 'online', 'online', 'lankaqr', 'bank'];
  for (const s of students) {
    const kind = profile.get(s.id)!;
    const mine = fees.filter(f => f.studentId === s.id);
    const periods = [...new Set(mine.map(f => f.period))].sort();
    const skip = new Set<string>();
    if (kind === 'late') periods.slice(-2).forEach(p => skip.add(p));
    if (kind === 'bad') periods.slice(-3).forEach(p => skip.add(p));
    for (const p of periods) {
      if (skip.has(p)) continue;
      const isCurrent = p === current;
      // this month: early payers only, more of them once the due date has passed
      if (isCurrent && rand() > (dayOfMonth >= institute.dueDay ? 0.86 : dayOfMonth / (institute.dueDay * 1.6))) continue;
      const lastDay = isCurrent ? dayOfMonth : 14;
      const day = Math.min(lastDay, between(1, 12));
      const at = `${p}-${pad2(day)}T${pad2(between(8, 18))}:${pad2(between(0, 59))}`;
      if (at.slice(0, 10) > today) continue;
      const items = mine.filter(f => f.period === p);
      const method = pick(methods);
      raw.push({
        id: id('p'), studentId: s.id, amount: items.reduce((t, f) => t + f.amount, 0), method,
        receivedBy: method === 'online' ? 'Online (PayHere)' : pick(['Office', 'Office', 'Chathurika (office)']), at,
        allocations: items.map(f => ({ feeId: f.id, amount: f.amount })),
      });
    }
  }
  // a few students pay at the office today, so "today" never looks empty;
  // times come from a hash so the same people pay at the same time all day
  const paidNow = new Set(raw.filter(p => p.at.startsWith(current)).map(p => p.studentId));
  students
    .filter(s => (profile.get(s.id) === 'good') && !paidNow.has(s.id) && fees.some(f => f.studentId === s.id && f.period === current))
    .sort((a, b) => hashString(`${today}:${a.id}`) - hashString(`${today}:${b.id}`))
    .slice(0, 9)
    .forEach(s => {
      const mins = 8 * 60 + 20 + (hashString(`${today}:${s.id}:t`) % 600);
      const at = `${today}T${pad2(Math.floor(mins / 60))}:${pad2(mins % 60)}`;
      if (at.slice(11) > now.time) return;
      const items = fees.filter(f => f.studentId === s.id && f.period === current);
      const method = (['cash', 'cash', 'online', 'lankaqr'] as PayMethod[])[hashString(`${s.id}:m`) % 4]!;
      raw.push({
        id: id('p'), studentId: s.id, amount: items.reduce((t, f) => t + f.amount, 0), method,
        receivedBy: method === 'online' ? 'Online (PayHere)' : 'Office', at,
        allocations: items.map(f => ({ feeId: f.id, amount: f.amount })),
      });
    });
  raw.sort((a, b) => a.at.localeCompare(b.at));
  const payments: Payment[] = raw.map((p, i) => ({ ...p, receiptNo: receiptNo(institute.receiptPrefix, periodOf(p.at.slice(0, 10)), i + 1) }));

  // the WhatsApp outbox: receipts for this month's payments, the reminder
  // round after the due date, and welcomes for this month's new students
  const brand = institute.brand;
  const studentById = new Map(students.map(s => [s.id, s]));
  const classById = new Map(classes.map(k => [k.id, k]));
  const methodName: Record<string, string> = { cash: 'cash', online: 'card online', lankaqr: 'LankaQR', bank: 'bank transfer', card: 'card' };
  const plus = (at: string, min: number) => {
    const t = Number(at.slice(11, 13)) * 60 + Number(at.slice(14, 16)) + min;
    return `${at.slice(0, 11)}${pad2(Math.min(23, Math.floor(t / 60)))}:${pad2(t % 60)}`;
  };
  const messages: Message[] = [];
  for (const p of payments.filter(x => x.at.startsWith(current))) {
    const s = studentById.get(p.studentId)!;
    const items = p.allocations.map(a => classById.get(fees.find(f => f.id === a.feeId)!.classId)!.title);
    messages.push({ id: id('m'), studentId: s.id, channel: 'whatsapp', template: 'receipt', to: s.guardian.phone, at: plus(p.at, 1), status: 'sent',
      body: templates.receipt(brand, { name: s.name, receiptNo: p.receiptNo, amount: p.amount, method: methodName[p.method] ?? p.method, items: [...new Set(items)] }) });
  }
  if (dayOfMonth > institute.dueDay) {
    const remindAt = `${current}-${pad2(institute.dueDay + 1)}T09:30`;
    const paidIds = new Set(payments.filter(p => p.at.startsWith(current) && p.at < remindAt).map(p => p.studentId));
    for (const s of students.filter(x => !paidIds.has(x.id) && profile.get(x.id) !== 'new')) {
      const owed = fees.filter(f => f.studentId === s.id && f.period === current && f.amount > 0);
      if (!owed.length) continue;
      messages.push({ id: id('m'), studentId: s.id, channel: 'whatsapp', template: 'fee_reminder', to: s.guardian.phone, at: remindAt, status: 'sent',
        body: templates.fee_reminder(brand, { name: s.name, indexNo: s.indexNo, lines: owed.map(f => ({ subject: classById.get(f.classId)!.title, periods: [current], amount: f.amount })) }) });
    }
  }
  for (const s of students.filter(x => x.joinedOn.startsWith(current))) {
    const mine = enrollments.filter(e => e.studentId === s.id).map(e => classById.get(e.classId)!.title);
    messages.push({ id: id('m'), studentId: s.id, channel: 'whatsapp', template: 'welcome', to: s.phone, at: `${s.joinedOn}T11:05`, status: 'sent',
      body: templates.welcome(brand, { name: s.name, indexNo: s.indexNo, classes: mine }) });
  }
  messages.sort((a, b) => b.at.localeCompare(a.at));

  // sessions and attendance for the last five weeks
  const sessions: Session[] = [];
  const attendance: Attendance[] = [];
  const topicCursor = new Map<string, number>();
  for (let d = -35; d <= 0; d++) {
    const date = addDays(today, d);
    for (const k of classes) {
      const slot = k.slots.find(sl => sl.day === weekday(date));
      if (!slot) continue;
      if (d === 0 && now.time < slot.end) continue; // today's session is opened from the dashboard
      const n = topicCursor.get(k.id) ?? 0;
      topicCursor.set(k.id, n + 1);
      const list = topics[k.subject] ?? ['Lesson'];
      const ses: Session = { id: id('ss'), classId: k.id, date, topic: list[Math.floor(n / 2) % list.length]! };
      sessions.push(ses);
      for (const e of enrollments) {
        if (e.classId !== k.id || e.fromPeriod > periodOf(date)) continue;
        const kind = profile.get(e.studentId);
        if (rand() < (kind === 'bad' ? 0.55 : 0.9)) {
          attendance.push({ sessionId: ses.id, studentId: e.studentId, method: rand() < 0.8 ? 'qr' : 'manual', at: `${date}T${slot.start}` });
        }
      }
    }
  }

  // lessons: recordings and notes for the last three months
  const lessons: Lesson[] = [];
  for (const k of classes) {
    for (const back of [2, 1, 0]) {
      const p = addMonths(current, -back);
      const ses = sessions.filter(s => s.classId === k.id && s.date.startsWith(p));
      ses.slice(0, 3).forEach((s, i) => lessons.push({
        id: id('l'), classId: k.id, period: p, title: s.topic, kind: i === 2 ? 'notes' : 'recording',
        minutes: i === 2 ? undefined : between(95, 170), postedOn: s.date,
      }));
      if (back === 1) {
        lessons.push({ id: id('l'), classId: k.id, period: p, title: `${p.slice(5) === '01' ? 'January' : 'Monthly'} past paper set`, kind: 'paper', postedOn: `${p}-25` });
      }
    }
  }
  lessons.sort((a, b) => b.postedOn.localeCompare(a.postedOn));

  // exams: last month's paper (published) and this month's (marks pending) for A/L classes
  const exams: Exam[] = [];
  const results: Result[] = [];
  for (const k of classes.filter(c => c.batch.includes('A/L'))) {
    const last = addMonths(current, -1);
    const ex: Exam = { id: id('x'), classId: k.id, title: `${k.subject} monthly paper · ${last}`, date: `${last}-26`, maxMarks: 100, published: true };
    exams.push(ex);
    for (const e of enrollments.filter(x => x.classId === k.id && x.fromPeriod <= last)) {
      results.push({ examId: ex.id, studentId: e.studentId, marks: Math.max(18, Math.min(98, Math.round(62 + (rand() - 0.5) * 60))) });
    }
    if (dayOfMonth > 20) {
      exams.push({ id: id('x'), classId: k.id, title: `${k.subject} monthly paper · ${current}`, date: `${current}-${pad2(Math.min(dayOfMonth, 24))}`, maxMarks: 100, published: false });
    }
  }

  const applications: Application[] = [
    { name: 'Sachini Kulathunga', gender: 'f', school: schools[1]!, grade: 'Grade 12', phone: '077 000 1201', classIds: ['c-bio27', 'c-che27'], note: 'Moving from another class, can start this week.' },
    { name: 'Yasiru Pathirana', gender: 'm', school: schools[2]!, grade: 'Grade 12', phone: '071 000 1202', classIds: ['c-phy27', 'c-mat27', 'c-che27'] },
    { name: 'Methmi Amarasinghe', gender: 'f', school: schools[0]!, grade: 'Grade 11', phone: '076 000 1203', classIds: ['c-matol', 'c-sciol'], note: 'Asking about a half card (two in the family).' },
    { name: 'Akila Weerasinghe', gender: 'm', school: schools[4]!, grade: 'Grade 12', phone: '070 000 1204', classIds: ['c-ict27', 'c-acc27'] },
  ].map((a, i) => ({
    ...a, gender: a.gender as 'f' | 'm', id: `app${i + 1}`, status: 'new' as const, consent: true,
    submittedAt: `${addDays(today, -Math.floor(i / 2))}T${pad2(9 + i * 2)}:${pad2(between(0, 59))}`,
    guardian: { name: `${pick(girls)} ${a.name.split(' ')[1]}`, relation: 'Mother', phone: phone() },
  }));

  return {
    version: STORE_VERSION, seededOn: today, settings,
    teachers, classes, students, enrollments, fees, payments, sessions, attendance, lessons, exams, results,
    applications, messages, audit: [], counters: { receipt: payments.length, index: students.length },
  };
}
