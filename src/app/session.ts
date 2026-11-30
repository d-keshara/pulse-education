// Demo sign-in: one tap per role, kept in this browser. A real
// client build uses Supabase Auth (phone OTP for parents, email for staff).

export type Session =
  | { role: 'owner'; name: string }
  | { role: 'teacher'; teacherId: string; name: string }
  | { role: 'student' | 'parent'; studentId: string; name: string };

const KEY = 'pulse.session';

export function readSession(): Session | null {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; }
}

export function writeSession(s: Session | null) {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch { /* ignore */ }
}
