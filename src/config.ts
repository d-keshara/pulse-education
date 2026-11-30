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

/** One colour per subject (muted stationery tones), used in the timetable, avatars and charts. */
export const subjectColor: Record<string, string> = {
  Physics: '#3B6EA5',
  Chemistry: '#2E8466',
  'Combined Maths': '#6A4E9C',
  Biology: '#B0543A',
  ICT: '#2A8597',
  Accounting: '#A0761C',
  English: '#AD4670',
  Maths: '#55599F',
  Science: '#5A8636',
};

export const colorFor = (subject: string) => subjectColor[subject] ?? '#64748B';

const avatarColors = ['#3B6EA5', '#2E8466', '#6A4E9C', '#B0543A', '#2A8597', '#AD4670', '#A0761C', '#5A8636', '#55599F', '#A33F3F'];
export const avatarColor = (id: string) =>
  avatarColors[[...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % avatarColors.length]!;
