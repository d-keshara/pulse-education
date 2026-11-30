// Public home: timetable board, classes and teachers rendered from the same
// store the dashboard uses, so a class added there shows up here.

import { addDays, colomboNow, formatLKR, weekday, type Klass } from '@demo/engine-membership';
import { store } from '../data/store.ts';
import { colorFor } from '../config.ts';

const $ = (id: string) => document.getElementById(id)!;
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const days = [1, 2, 3, 4, 5, 6, 0];
const dayShort = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const time = (t: string) => {
  const [h, m] = t.split(':').map(Number) as [number, number];
  return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h >= 12 ? 'pm' : 'am'}`;
};
const initials = (n: string) => n.split(' ').map(w => w[0]).slice(0, 2).join('');

let filter = 'all';
let mobileDay = -1;

async function render() {
  const doc = await store.snapshot();
  const classes = doc.classes.filter(k => k.active);
  const today = colomboNow().date;
  const monday = addDays(today, -((weekday(today) + 6) % 7));
  const label = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  $('week').textContent = `${label(monday)} – ${label(addDays(monday, 6))}`;

  const seats = (k: Klass) => k.capacity - doc.enrollments.filter(e => e.classId === k.id && !e.toPeriod).length;
  $('facts').innerHTML = [
    [classes.length, 'classes this term'],
    [doc.teachers.length, 'subject teachers'],
    [new Set(classes.map(k => k.hall)).size, 'halls and a lab'],
  ].map(([n, t]) => `<div><b>${n}</b><span>${t}</span></div>`).join('');

  const batches = ['all', ...new Set(classes.map(k => k.batch))];
  $('filters').innerHTML = batches.map(b => `<button class="chip${b === filter ? ' on' : ''}" data-b="${esc(b)}">${b === 'all' ? 'All' : esc(b)}</button>`).join('');

  // timetable: rows are time bands, columns are days
  const shown = classes.filter(k => filter === 'all' || k.batch === filter);
  const bands = [['Morning', '00:00', '11:29'], ['Midday', '11:30', '14:29'], ['Afternoon', '14:30', '16:29'], ['Evening', '16:30', '23:59']] as const;
  const todayDay = weekday(today);
  let html = '<span></span>' + days.map(d => `<span class="d${d === todayDay ? ' today' : ''}">${dayShort[d]}</span>`).join('');
  for (const [name, from, to] of bands) {
    html += `<span class="t">${name}</span>`;
    for (const d of days) {
      const here = shown.flatMap(k => k.slots.filter(s => s.day === d && s.start >= from && s.start <= to).map(s => ({ k, s })));
      html += here.length
        ? `<div class="slot">${here.map(({ k, s }) => `<a class="cls" href="#c-${k.id}" style="background:${colorFor(k.subject)}"><b>${esc(k.title)}</b><small>${esc(k.batch)} · ${time(s.start)}</small></a>`).join('')}</div>`
        : '<span class="cell"></span>';
    }
  }
  $('tt').innerHTML = html;

  // phones: one day at a time instead of a cramped seven-column grid
  if (mobileDay < 0) mobileDay = todayDay;
  const ofDay = shown.flatMap(k => k.slots.filter(s => s.day === mobileDay).map(s => ({ k, s }))).sort((a, b) => a.s.start.localeCompare(b.s.start));
  $('ttm').innerHTML = `<div class="ttm-days">${days.map(d => `<button data-day="${d}" class="${d === mobileDay ? 'on' : ''}${d === todayDay ? ' today' : ''}">${dayShort[d]}</button>`).join('')}</div>`
    + (ofDay.length
      ? ofDay.map(({ k, s }) => `<a class="ttm-row" href="#c-${k.id}"><span class="ttm-t">${time(s.start)}<small>${time(s.end)}</small></span><i style="background:${colorFor(k.subject)}"></i><span><b>${esc(k.title)}</b><small>${esc(k.batch)} · ${esc(k.hall)}</small></span></a>`).join('')
      : '<p class="ttm-none">No classes on this day.</p>');

  // classes grouped by batch
  const groups = [...new Set(classes.map(k => k.batch))];
  $('class-list').innerHTML = groups.map(b => `
    <div class="batch"><h3>${esc(b)}</h3><div class="cards">${classes.filter(k => k.batch === b).map(k => {
      const t = doc.teachers.find(x => x.id === k.teacherId);
      const left = seats(k);
      return `<article class="ccard" id="c-${k.id}">
        <i style="background:${colorFor(k.subject)}"></i>
        <h4>${esc(k.title)}</h4>
        <p>${esc(t?.name ?? '')}</p>
        <p class="when">${k.slots.map(s => `${dayShort[s.day]} ${time(s.start)} – ${time(s.end)}`).join(', ')} · ${esc(k.hall)} · ${k.medium === 'english' ? 'English' : 'Sinhala'} medium</p>
        <div class="row"><b>${formatLKR(k.monthlyFee)}<small>/ month</small></b><span class="${left < 15 ? 'few' : ''}">${left > 0 ? `${left} seats left` : 'Full'}</span></div>
        <a class="btn" href="apply.html?class=${k.id}">Apply for this class</a>
      </article>`;
    }).join('')}</div></div>`).join('');

  $('teacher-list').innerHTML = doc.teachers.map(t => `
    <article class="tcard">
      <span class="ti" style="background:${colorFor(t.subjects[0] ?? '')}">${initials(t.name)}</span>
      <div><h4>${esc(t.name)}</h4><b>${esc(t.subjects.join(', '))}</b><p>${esc(t.bio ?? '')}</p></div>
    </article>`).join('');
}

$('filters').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-b]');
  if (!b) return;
  filter = b.dataset.b!;
  render();
});

$('ttm').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-day]');
  if (!b) return;
  mobileDay = Number(b.dataset.day);
  render();
});

// sections fade up once as they scroll into view (normal scrolling, nothing pinned)
const io = 'IntersectionObserver' in window
  ? new IntersectionObserver(entries => entries.forEach(en => {
    if (en.isIntersecting) { en.target.classList.add('in'); io?.unobserve(en.target); }
  }), { rootMargin: '0px 0px -12% 0px' })
  : null;
document.querySelectorAll('.reveal').forEach(el => (io ? io.observe(el) : el.classList.add('in')));

store.subscribe(() => render());
render();
