import { formatLKR, monthLabel } from '@demo/engine-membership';

export const lkr = (cents: number) => formatLKR(cents);
export const lkrShort = (cents: number) => formatLKR(cents, { symbol: false });

export const month = (period: string, style: 'long' | 'short' = 'short') => monthLabel(period, style);

const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const dayName = (d: number) => days[d] ?? '';

export function dateLabel(date: string, withDay = false): string {
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  return d.toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', ...(withDay ? { weekday: 'short' } : {}), timeZone: 'UTC',
  });
}

export function timeLabel(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  const suffix = h >= 12 ? 'pm' : 'am';
  const h12 = ((h + 11) % 12) + 1;
  return m ? `${h12}:${String(m).padStart(2, '0')} ${suffix}` : `${h12} ${suffix}`;
}

export const stampLabel = (stamp: string) => `${dateLabel(stamp)}, ${timeLabel(stamp.slice(11, 16))}`;

export const methodLabel: Record<string, string> = {
  cash: 'Cash', card: 'Card', bank: 'Bank transfer', online: 'Online', lankaqr: 'LankaQR',
};

export const concessionLabel = { full: 'Full fee', half: 'Half card', free: 'Free card' } as const;
