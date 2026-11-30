// Online admission form. Saves an application through the store; in the
// demo the owner dashboard in another tab updates live (BroadcastChannel).

import { formatLKR } from '@demo/engine-membership';
import { store } from '../data/store.ts';
import { colorFor } from '../config.ts';
import { writeSession } from '../app/session.ts';

const form = document.getElementById('form') as HTMLFormElement;
const pick = document.getElementById('class-pick')!;
const err = document.getElementById('err')!;
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const preselect = new URLSearchParams(location.search).get('class');

store.snapshot().then(doc => {
  const classes = doc.classes.filter(k => k.active);
  const batches = [...new Set(classes.map(k => k.batch))];
  pick.innerHTML = batches.map(b => `<div class="pb"><h4>${esc(b)}</h4>${classes.filter(k => k.batch === b).map(k => `
    <label class="pc"><input type="checkbox" name="classes" value="${k.id}" ${k.id === preselect ? 'checked' : ''}>
      <i style="background:${colorFor(k.subject)}"></i><span>${esc(k.title)}<small>${formatLKR(k.monthlyFee)} / month</small></span></label>`).join('')}</div>`).join('');
});

const phoneOk = (v: string) => /^0?7\d{8}$/.test(v.replace(/\D/g, '').replace(/^94/, '0'));

form.addEventListener('submit', async e => {
  e.preventDefault();
  const f = new FormData(form);
  const v = (k: string) => String(f.get(k) ?? '').trim();
  const classIds = f.getAll('classes').map(String);
  const problems = [
    v('name').length < 3 && 'student name',
    !v('school') && 'school',
    !phoneOk(v('phone')) && 'a valid student mobile (07X XXX XXXX)',
    !v('gname') && 'guardian name',
    !phoneOk(v('gphone')) && 'a valid guardian mobile',
    !classIds.length && 'at least one class',
    !f.get('consent') && 'your consent',
  ].filter(Boolean);
  if (problems.length) {
    err.hidden = false;
    err.textContent = `Please add ${problems.join(', ')}.`;
    return;
  }
  err.hidden = true;
  await store.submitApplication({
    name: v('name'), gender: v('gender') === 'm' ? 'm' : 'f', school: v('school'), grade: v('grade'), phone: v('phone'),
    guardian: { name: v('gname'), relation: v('grel'), phone: v('gphone') }, classIds, note: v('note') || undefined, consent: true,
  });
  // the handoff link opens the dashboard already signed in as the office
  writeSession({ role: 'owner', name: 'Office' });
  form.hidden = true;
  document.getElementById('done')!.hidden = false;
  document.getElementById('done-text')!.textContent =
    `Thank you. We sent a confirmation to ${v('gphone')} on WhatsApp (demo preview) and the office will call within one working day.`;
  window.scrollTo({ top: 0 });
});
