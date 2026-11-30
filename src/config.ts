// Pulse brand and demo facts. Contact details are demo placeholders shared
// with the other Oreveon demos.

import type { InstituteSettings } from '@demo/data';
import { rupees } from '@demo/engine-membership';

export const STORE_KEY = 'pulse.demo';
export const STORE_VERSION = 2;

export const institute: InstituteSettings = {
  brand: { name: 'Pulse Institute', short: 'Pulse', site: 'pulse.oreveon.com', phone: '070 000 0000' },
  receiptPrefix: 'PL',
  indexPrefix: 'PL',
  address: 'No. 00 Demo Road, New Town, Anuradhapura',
  hours: 'Open daily 7 am – 8 pm',
  dueDay: 10,
  graceDays: 5,
  reminderEveryDays: 7,
  halfCardRounding: rupees(50),
};

export const contact = {
  office: '025 000 0000',
  whatsapp: '070 000 0000',
  whatsappIntl: '94700000000',
  maker: { name: 'D. Kezara', site: 'https://www.oreveon.com' },
};

/** One colour per subject, used in the timetable, avatars and charts. */
export const subjectColor: Record<string, string> = {
  Physics: '#2F6FEB',
  Chemistry: '#0E9F6E',
  'Combined Maths': '#7C3AED',
  Biology: '#C2410C',
  ICT: '#0891B2',
  Accounting: '#B45309',
  English: '#DB2777',
  Maths: '#6D28D9',
  Science: '#15803D',
};

export const colorFor = (subject: string) => subjectColor[subject] ?? '#64748B';

const avatarColors = ['#2F6FEB', '#0E9F6E', '#7C3AED', '#C2410C', '#0891B2', '#DB2777', '#B45309', '#15803D', '#4F46E5', '#BE123C'];
export const avatarColor = (id: string) =>
  avatarColors[[...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % avatarColors.length]!;
