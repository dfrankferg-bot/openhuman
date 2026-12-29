// Pure helpers for the Home Hub planner. No DOM, no storage: runs in the browser and in node tests.

export const DAY_MS = 86400000;
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Local-date ISO key, e.g. 2026-12-25. Never uses UTC so a wall tablet shows the right day. */
export function isoDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Parse an ISO key back into a local Date at midnight. */
export function fromIso(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(d, n) {
  const out = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  out.setDate(out.getDate() + n);
  return out;
}

/** Monday of the week containing d. */
export function startOfWeek(d) {
  const day = (d.getDay() + 6) % 7; // Mon=0 … Sun=6
  return addDays(d, -day);
}

/** Seven local Dates, Monday first. */
export function weekDays(anchor) {
  const start = startOfWeek(anchor);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** "7 - 13 December" or "28 December - 3 January". */
export function weekLabel(anchor) {
  const days = weekDays(anchor);
  const a = days[0];
  const b = days[6];
  if (a.getMonth() === b.getMonth()) return `${a.getDate()} - ${b.getDate()} ${MONTHS[a.getMonth()]}`;
  return `${a.getDate()} ${MONTHS[a.getMonth()]} - ${b.getDate()} ${MONTHS[b.getMonth()]}`;
}

export function monthKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function monthLabel(key) {
  const [y, m] = key.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

export function shiftMonth(key, n) {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return monthKey(d);
}

export function daysInMonth(key) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

/** Whole days from `from` (local midnight) until `to` ISO key. Negative when past. */
export function daysUntil(toIso, from) {
  const a = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const b = fromIso(toIso);
  return Math.round((b - a) / DAY_MS);
}

/** "Today", "Tomorrow", "In 5 days", "3 days ago". */
export function relativeDays(n) {
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  if (n > 1) return `In ${n} days`;
  return `${-n} days ago`;
}

export function money(n, currency = '$') {
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(Math.round(n * 100) / 100);
  const [whole, frac] = abs.toFixed(2).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return frac === '00' ? `${sign}${currency}${grouped}` : `${sign}${currency}${grouped}.${frac}`;
}

export function clamp(n, lo, hi) {
  return Math.min(hi, Math.max(lo, n));
}

export function pct(part, whole) {
  if (!whole) return 0;
  return clamp(Math.round((part / whole) * 100), 0, 100);
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

// ---------- Plan ----------

/** Sort plan items: timed items by time first, then untimed, done items last. */
export function sortPlanItems(items) {
  return [...items].sort((a, b) => {
    if (!!a.done !== !!b.done) return a.done ? 1 : -1;
    if (a.time && b.time) return a.time.localeCompare(b.time);
    if (a.time) return -1;
    if (b.time) return 1;
    return 0;
  });
}

export function itemsOn(plan, iso) {
  return sortPlanItems(plan.filter(i => i.date === iso));
}

// ---------- Habits ----------

/** How many of the last `days` days (ending at `endIso`) the habit was ticked. */
export function habitCount(habit, endIso, days = 30) {
  const end = fromIso(endIso);
  let n = 0;
  for (let i = 0; i < days; i++) {
    if (habit.days.includes(isoDate(addDays(end, -i)))) n++;
  }
  return n;
}

/** Current streak counting back from endIso (today counts if ticked, else from yesterday). */
export function habitStreak(habit, endIso) {
  const end = fromIso(endIso);
  let n = 0;
  let cursor = habit.days.includes(endIso) ? end : addDays(end, -1);
  while (habit.days.includes(isoDate(cursor))) {
    n++;
    cursor = addDays(cursor, -1);
  }
  return n;
}

export function toggleInList(list, value) {
  return list.includes(value) ? list.filter(v => v !== value) : [...list, value];
}

/** Window of N ISO keys ending at endIso, oldest first. */
export function dateWindow(endIso, n) {
  const end = fromIso(endIso);
  return Array.from({ length: n }, (_, i) => isoDate(addDays(end, i - (n - 1))));
}

// ---------- Goals ----------

export function goalProgress(goal) {
  if (goal.kind === 'number') {
    return { done: goal.current || 0, total: goal.target || 0, pct: pct(goal.current || 0, goal.target || 0), label: `${goal.current || 0} of ${goal.target || 0} ${goal.unit || ''}`.trim() };
  }
  const steps = goal.steps || [];
  const done = steps.filter(s => s.done).length;
  return { done, total: steps.length, pct: pct(done, steps.length), label: `${done} of ${steps.length} steps done` };
}

// ---------- Challenges ----------

/** Days of the challenge from its start, as ISO keys. */
export function challengeDays(ch) {
  const start = fromIso(ch.start);
  return Array.from({ length: ch.length }, (_, i) => isoDate(addDays(start, i)));
}

export function challengeProgress(ch, todayIso) {
  const days = challengeDays(ch);
  const elapsed = days.filter(d => d <= todayIso).length;
  const done = days.filter(d => ch.done.includes(d)).length;
  return { done, elapsed, total: ch.length, pct: pct(done, ch.length), active: todayIso >= ch.start && todayIso <= days[days.length - 1] };
}

/** The daily task for a given ISO day: from a per-day list if the challenge has one, else its repeating task. */
export function challengeTaskFor(ch, iso) {
  const idx = challengeDays(ch).indexOf(iso);
  if (idx < 0) return null;
  if (Array.isArray(ch.tasks) && ch.tasks.length) return ch.tasks[idx % ch.tasks.length];
  return ch.task || ch.name;
}

// ---------- Meals ----------

export const MEAL_SLOTS = ['breakfast', 'lunch', 'dinner'];

export function mealFor(meals, iso, slot) {
  return meals.find(m => m.date === iso && m.slot === slot) || null;
}

/** Grocery list progress. */
export function groceryProgress(items) {
  const got = items.filter(i => i.got).length;
  return { got, total: items.length, pct: pct(got, items.length) };
}

// ---------- Money ----------

export function monthSummary(moneyState, key) {
  const income = (moneyState.income || []).filter(i => i.month === key);
  const spending = (moneyState.spending || []).filter(s => s.month === key);
  const bills = (moneyState.bills || []).filter(b => b.month === key);
  const incomeTotal = income.reduce((a, i) => a + (i.received ? i.amount : 0), 0);
  const incomeExpected = income.reduce((a, i) => a + i.amount, 0);
  const spent = spending.reduce((a, s) => a + s.amount, 0);
  const billsLeft = bills.filter(b => !b.paid).reduce((a, b) => a + b.amount, 0);
  const left = incomeTotal - spent - billsLeft;
  return { incomeTotal, incomeExpected, spent, billsLeft, left };
}

export function categorySpend(moneyState, key) {
  const out = {};
  for (const c of moneyState.categories || []) out[c.id] = { budget: c.budget, spent: 0 };
  for (const s of (moneyState.spending || []).filter(s => s.month === key)) {
    if (!out[s.category]) out[s.category] = { budget: 0, spent: 0 };
    out[s.category].spent += s.amount;
  }
  return out;
}

/** Even daily allowance for what is left in the month. */
export function safeToSpendToday(left, todayIso, key) {
  if (monthKey(fromIso(todayIso)) !== key) return null;
  const remainingDays = daysInMonth(key) - fromIso(todayIso).getDate() + 1;
  return Math.max(0, Math.floor(left / remainingDays));
}

export function spendByMonth(moneyState, endKey, n = 6) {
  const keys = [];
  let k = endKey;
  for (let i = 0; i < n; i++) { keys.unshift(k); k = shiftMonth(k, -1); }
  return keys.map(key => ({ key, spent: (moneyState.spending || []).filter(s => s.month === key).reduce((a, s) => a + s.amount, 0) }));
}

// ---------- Travel ----------

export function tripSummary(trip, todayIso) {
  const spent = (trip.spending || []).reduce((a, s) => a + s.amount, 0);
  const left = (trip.budget || 0) - spent;
  const days = daysUntil(trip.start, fromIso(todayIso));
  const nights = Math.max(0, Math.round((fromIso(trip.end) - fromIso(trip.start)) / DAY_MS));
  const packed = (trip.packing || []).filter(p => p.packed).length;
  const todo = (trip.todo || []).filter(t => !t.done).length;
  return { spent, left, days, nights, packed, packTotal: (trip.packing || []).length, todo };
}

export function tripCategorySpend(trip) {
  const out = {};
  for (const c of trip.categories || []) out[c.id] = { budget: c.budget, spent: 0 };
  for (const s of trip.spending || []) {
    if (!out[s.category]) out[s.category] = { budget: 0, spent: 0 };
    out[s.category].spent += s.amount;
  }
  return out;
}

// ---------- Year / life wheel ----------

export const WHEEL_RATINGS = ['Hard', 'Meh', 'Okay', 'Good', 'Great'];
export const WHEEL_WEIGHTS = ['A little', 'Quite a bit', 'A lot'];

/** SVG arc path for a wheel wedge. r in px, angles in degrees from 12 o'clock clockwise. */
export function wedgePath(cx, cy, rInner, rOuter, a0, a1) {
  const rad = a => ((a - 90) * Math.PI) / 180;
  const p = (r, a) => [cx + r * Math.cos(rad(a)), cy + r * Math.sin(rad(a))];
  const [x0, y0] = p(rOuter, a0);
  const [x1, y1] = p(rOuter, a1);
  const [x2, y2] = p(rInner, a1);
  const [x3, y3] = p(rInner, a0);
  const large = a1 - a0 > 180 ? 1 : 0;
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${rOuter} ${rOuter} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)} L${x2.toFixed(2)} ${y2.toFixed(2)} A${rInner} ${rInner} 0 ${large} 0 ${x3.toFixed(2)} ${y3.toFixed(2)} Z`;
}

// ---------- Export / import ----------

export const STATE_VERSION = 1;

/** Validate an imported backup. Returns the state or throws a readable error. */
export function parseBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('That file is not valid JSON.'); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('That file does not look like a Home Hub backup.');
  if (data.version !== STATE_VERSION) throw new Error(`Backup version ${data.version} is not supported by this Home Hub (wants ${STATE_VERSION}).`);
  for (const k of ['plan', 'habits', 'goals', 'challenges', 'meals', 'grocery', 'trips']) {
    if (!Array.isArray(data[k])) throw new Error(`Backup is missing the "${k}" list.`);
  }
  if (!data.money || typeof data.money !== 'object') throw new Error('Backup is missing "money".');
  if (!data.year || typeof data.year !== 'object') throw new Error('Backup is missing "year".');
  return normalizeState(data);
}

// ---------- Routines ----------

/** Steps ticked on a day for a routine. */
export function routineDone(routine, iso) {
  return (routine.log && routine.log[iso]) || [];
}
export function routineProgress(routine, iso) {
  const total = (routine.steps || []).length;
  const done = routineDone(routine, iso).filter(id => (routine.steps || []).some(s => s.id === id)).length;
  return { done, total, pct: pct(done, total), complete: total > 0 && done === total };
}
export function toggleRoutineStep(routine, iso, stepId) {
  const log = { ...(routine.log || {}) };
  log[iso] = toggleInList(log[iso] || [], stepId);
  if (!log[iso].length) delete log[iso];
  return log;
}

// ---------- Household chores ----------

/** Due state of a repeating chore. every = interval in days; lastDone = ISO or null. */
export function choreStatus(chore, todayIso) {
  if (!chore.lastDone) return { nextDue: todayIso, daysOver: 0, state: 'due', label: 'Not done yet' };
  const next = isoDate(addDays(fromIso(chore.lastDone), Math.max(1, chore.every || 7)));
  const over = daysUntil(todayIso, fromIso(next)); // positive when past due
  if (over > 0) return { nextDue: next, daysOver: over, state: 'overdue', label: `${over} day${over === 1 ? '' : 's'} overdue` };
  if (over === 0) return { nextDue: next, daysOver: 0, state: 'due', label: 'Due today' };
  return { nextDue: next, daysOver: over, state: 'ok', label: `Due ${relativeDays(-over).toLowerCase()}` };
}
export const CHORE_EVERY = [[1, 'Every day'], [2, 'Every 2 days'], [7, 'Every week'], [14, 'Every 2 weeks'], [30, 'Every month'], [90, 'Every 3 months'], [365, 'Once a year']];
export function everyLabel(n) {
  const hit = CHORE_EVERY.find(([v]) => v === n);
  return hit ? hit[1] : `Every ${n} days`;
}

// ---------- People ----------

/** Days until the next occurrence of a birthday given as YYYY-MM-DD or MM-DD. 0 on the day. */
export function nextBirthday(birthday, from) {
  if (!birthday) return null;
  const md = birthday.slice(-5);
  const [m, d] = md.split('-').map(Number);
  if (!m || !d) return null;
  const base = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  let next = new Date(from.getFullYear(), m - 1, d);
  if (next < base) next = new Date(from.getFullYear() + 1, m - 1, d);
  return Math.round((next - base) / DAY_MS);
}
/** Age they turn at the next birthday, when the year is known. */
export function turningAge(birthday, from) {
  if (!birthday || birthday.length < 10) return null;
  const y = Number(birthday.slice(0, 4));
  const days = nextBirthday(birthday, from);
  const nextYear = days === null ? null : new Date(from.getFullYear(), from.getMonth(), from.getDate() + days).getFullYear();
  return nextYear === null ? null : nextYear - y;
}
export function daysSince(iso, from) {
  if (!iso) return null;
  return -daysUntil(iso, from);
}
/** Contact nudge: how overdue a catch-up is against the "every N days" rhythm. */
export function contactStatus(person, from) {
  const since = daysSince(person.lastContact, from);
  const every = person.every || 0;
  if (since === null) return { since: null, over: null, label: 'No catch-up logged' };
  if (!every) return { since, over: 0, label: since === 0 ? 'Today' : `${since} days ago` };
  const over = since - every;
  return { since, over, label: over > 0 ? `${over} days overdue` : since === 0 ? 'Today' : `${since} days ago` };
}

// ---------- Library / learning / workouts ----------

export const LIBRARY_STATUS = [['queue', 'Up next'], ['now', 'In progress'], ['done', 'Finished']];
export function libraryCounts(items, year) {
  const finished = items.filter(i => i.status === 'done' && (i.finished || '').startsWith(String(year)));
  const byType = {};
  for (const i of finished) byType[i.type] = (byType[i.type] || 0) + 1;
  return { finishedThisYear: finished.length, byType, now: items.filter(i => i.status === 'now').length, queue: items.filter(i => i.status === 'queue').length };
}
export function learningProgress(course) {
  return { done: course.done || 0, total: course.total || 0, pct: pct(course.done || 0, course.total || 0) };
}
export function workoutsInWeek(workouts, anchor) {
  const keys = weekDays(anchor).map(isoDate);
  return workouts.filter(w => keys.includes(w.date));
}
export function workoutWeekStats(workouts, anchor, target = 3) {
  const week = workoutsInWeek(workouts, anchor);
  const done = week.filter(w => w.done);
  return { planned: week.length, done: done.length, minutes: done.reduce((a, w) => a + (w.minutes || 0), 0), target, pct: pct(done.length, target) };
}

// ---------- Reset ----------

export function resetProgress(reset) {
  const items = reset.items || [];
  const done = items.filter(i => i.done).length;
  return { done, total: items.length, pct: pct(done, items.length) };
}
/** Archive the current reset into history and clear ticks. Returns the new reset object. */
export function finishReset(reset, todayIso) {
  const p = resetProgress(reset);
  const entry = { date: todayIso, wins: reset.wins || '', drop: reset.drop || '', done: p.done, total: p.total };
  return { ...reset, items: (reset.items || []).map(i => ({ ...i, done: false })), wins: '', drop: '', lastReset: todayIso, history: [entry, ...(reset.history || [])].slice(0, 26) };
}

// ---------- State shape ----------

/** Fill in lists that older saves or backups did not have, so every page can render. */
export function normalizeState(s) {
  const out = { ...s };
  for (const k of ['inbox', 'plan', 'habits', 'goals', 'challenges', 'meals', 'grocery', 'trips', 'routines', 'projects', 'notes', 'bucket', 'workouts', 'library', 'learning', 'chores', 'people']) {
    if (!Array.isArray(out[k])) out[k] = [];
  }
  out.money = out.money && typeof out.money === 'object' ? out.money : { currency: '$', categories: [], income: [], bills: [], spending: [] };
  for (const k of ['categories', 'income', 'bills', 'spending']) if (!Array.isArray(out.money[k])) out.money[k] = [];
  out.year = out.year && typeof out.year === 'object' ? out.year : { areas: [], word: '' };
  if (!Array.isArray(out.year.areas)) out.year.areas = [];
  if (!Array.isArray(out.year.board)) out.year.board = [];
  out.reset = out.reset && typeof out.reset === 'object' ? out.reset : { items: [], lastReset: null, wins: '', drop: '', history: [] };
  if (!Array.isArray(out.reset.items)) out.reset.items = [];
  if (!Array.isArray(out.reset.history)) out.reset.history = [];
  out.settings = { name: 'our home', nightStart: '22:30', nightEnd: '06:30', nightDim: true, workoutTarget: 3, theme: 'graphite', hourCycle: 'auto', showSeed: false, glass: 'medium', wallpaper: 'none', wallpaperPhoto: '', wallpaperDim: 45, screensaverAfter: 0, screensaverMode: 'clock', google: { url: '', key: '', every: 15 }, ...(out.settings || {}) };
  out.settings.google = { url: '', key: '', every: 15, ...(out.settings.google || {}) };
  out.gcal = out.gcal && typeof out.gcal === 'object' ? out.gcal : { events: [], fetchedAt: null, error: null, calendars: [] };
  if (!Array.isArray(out.gcal.events)) out.gcal.events = [];
  if (!THEMES.some(t => t.id === out.settings.theme)) out.settings.theme = 'graphite';
  return out;
}

// ---------- Themes ----------
/** Whether a look sets light text on dark surfaces or dark text on light ones. */
export function themeTone(id) { return id === 'graphite' ? 'dark' : 'light'; }

export const THEMES = [
  { id: 'graphite', name: 'Graphite', blurb: 'Dark glass over a fine grid. Mono numbers.', sw: ['#0b0d10', '#171a1f', '#74d4ff', '#e9edf2'] },
  { id: 'frost', name: 'Frost', blurb: 'Light frosted glass over soft colour.', sw: ['#ffffffaa', '#eef2f7', '#4f7fe0', '#141a24'] },
  { id: 'mono', name: 'Mono', blurb: 'Editorial hairlines, one signal colour.', sw: ['#111111', '#f7f7f5', '#f2572b', '#111111'] },
  { id: 'cream', name: 'Cream', blurb: 'Warm paper planner. Serif headings.', sw: ['#1e1109', '#efebe4', '#b9cfe2', '#2a1b12'] },
];

/** "1 thing" / "3 things". */
export function plural(n, word, plural = word + 's') {
  return `${n} ${n === 1 ? word : plural}`;
}
/** Habit grid columns that keep each cell at least ~44px wide: 14 on a 1280 tablet, 21 at 1500+, 30 at 1900+. */
export function habitColumns(viewportWidth) {
  if (viewportWidth >= 1900) return 30;
  if (viewportWidth >= 1500) return 21;
  return 14;
}

// ---------- Appearance: glass, wallpaper, screensaver ----------

/** Glass levels: card opacity and blur. Off keeps every card solid, which is also the safest for contrast over a wallpaper. */
export const GLASS_LEVELS = [
  { id: 'off', name: 'Solid', alpha: 1, blur: 0 },
  { id: 'light', name: 'Light', alpha: 0.86, blur: 10 },
  { id: 'medium', name: 'Medium', alpha: 0.72, blur: 16 },
  { id: 'heavy', name: 'Heavy', alpha: 0.56, blur: 24 },
];
export function glassLevel(id) {
  return GLASS_LEVELS.find(g => g.id === id) || GLASS_LEVELS[2];
}

/** Built-in wallpapers: CSS gradients, so nothing is fetched and nothing is stored.
 *  `lum` is the gradient's darkest and lightest luminance (0 = black, 1 = white), used by wallpaperOpposed(). */
export const WALLPAPERS = [
  { id: 'none', name: 'None', css: '' },
  { id: 'aurora', name: 'Aurora', lum: [0.02, 0.16], css: 'radial-gradient(900px 600px at 10% 10%, rgba(116,212,255,.35), transparent 60%), radial-gradient(800px 600px at 90% 30%, rgba(109,230,176,.28), transparent 60%), radial-gradient(900px 700px at 50% 100%, rgba(140,120,255,.30), transparent 60%), linear-gradient(180deg, #0b1020, #101626)' },
  { id: 'dusk', name: 'Dusk', lum: [0.02, 0.46], css: 'linear-gradient(160deg, #1b1430 0%, #4a2a4f 35%, #c0634a 75%, #f0a46b 100%)' },
  { id: 'ocean', name: 'Ocean', lum: [0.01, 0.58], css: 'linear-gradient(180deg, #06182b 0%, #0c3b5e 45%, #1a7a8c 80%, #8fd3c7 100%)' },
  { id: 'mist', name: 'Mist', lum: [0.62, 0.96], css: 'radial-gradient(800px 500px at 20% 0%, rgba(255,255,255,.9), transparent 60%), radial-gradient(700px 600px at 100% 100%, rgba(170,200,255,.6), transparent 60%), linear-gradient(180deg, #e9eef6, #cfd9e8)' },
  { id: 'paper', name: 'Paper', lum: [0.72, 0.86], css: 'radial-gradient(rgba(42,27,18,.08) 1px, transparent 1px) 0 0 / 18px 18px, linear-gradient(180deg, #f3ece0, #e6dccb)' },
  { id: 'photo', name: 'Your photo', css: '' },
];
export function wallpaperById(id) {
  return WALLPAPERS.find(w => w.id === id) || WALLPAPERS[0];
}

/** Luminance range of the chosen wallpaper: a built-in's known range, a photo's measured range (settings.wallpaperLum), or null. */
export function wallpaperLum(settings) {
  const wp = wallpaperById(settings.wallpaper);
  if (wp.id === 'photo') { const l = settings.wallpaperLum; return Array.isArray(l) && l.length === 2 ? l : null; }
  return wp.lum || null;
}

/** True when part of the wallpaper is the opposite tone to the look's text, so text outside a card would sit on it unreadably:
 *  a dark look (light text) over anything lighter than 0.3, a light look (dark text) over anything darker than 0.45.
 *  An unmeasured photo counts as opposed, which is the safe answer. */
export function wallpaperOpposed(settings) {
  const wp = wallpaperById(settings.wallpaper);
  if (wp.id === 'none' || (wp.id === 'photo' && !settings.wallpaperPhoto)) return false;
  const lum = wallpaperLum(settings); if (!lum) return true;
  return themeTone(settings.theme) === 'dark' ? lum[1] > 0.3 : lum[0] < 0.45;
}

/** The fade actually applied: the household's slider value, raised to a floor when the wallpaper fights the look.
 *  Light text needs more cover over a light wallpaper than dark text over a dark one, hence the two floors. */
export const FADE_FLOOR = { dark: 65, light: 55 };
export function effectiveFade(settings) {
  const chosen = Math.max(0, Math.min(85, Number(settings.wallpaperDim ?? 45) || 0));
  const floor = wallpaperOpposed(settings) ? FADE_FLOOR[themeTone(settings.theme)] : 0;
  return { fade: Math.max(chosen, floor), floor, chosen, raised: chosen < floor };
}

/** Relative luminance of an sRGB pixel (WCAG). */
export function luminance(r, g, b) {
  const f = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

/** Darkest and lightest luminance of a photo from its RGBA pixel data, ignoring the extreme 5% at each end so one speck does not decide. */
export function lumRange(data) {
  const ls = []; for (let i = 0; i + 2 < data.length; i += 4) ls.push(luminance(data[i], data[i + 1], data[i + 2]));
  if (!ls.length) return null; ls.sort((a, b) => a - b);
  const at = q => ls[Math.min(ls.length - 1, Math.floor(q * ls.length))];
  return [+at(0.05).toFixed(3), +at(0.95).toFixed(3)];
}

export const SCREENSAVER_AFTER = [[0, 'Never'], [2, '2 min'], [5, '5 min'], [10, '10 min'], [30, '30 min']];
export const SCREENSAVER_MODES = [['clock', 'Big clock'], ['photos', 'Your photos'], ['wallpaper', 'Wallpaper']];

/** Every photo in the planner, for the slideshow. Vision board first. */
export function collectPhotos(s) {
  const out = [...(s.year && s.year.board ? s.year.board : [])];
  for (const k of ['goals', 'habits', 'trips', 'people']) for (const x of s[k] || []) if (x.photo) out.push(x.photo);
  if (s.settings && s.settings.wallpaperPhoto) out.push(s.settings.wallpaperPhoto);
  return [...new Set(out)];
}

/** Which overlay to show now, if any. Night dim wins; the screensaver needs idle time; the user's wake delay suspends both. */
export function overlayMode(settings, { inNight, idleMs, awake }) {
  if (awake) return null;
  if (settings.nightDim && inNight) return 'night';
  const after = Number(settings.screensaverAfter || 0);
  if (after > 0 && idleMs >= after * 60000) return settings.screensaverMode || 'clock';
  return null;
}

// ---------- Google Calendar bridge ----------

/** Normalise the bridge payload into plan-shaped items. Times are local to the tablet. */
export function parseBridgeEvents(payload) {
  if (!payload || payload.ok !== true || !Array.isArray(payload.events)) throw new Error((payload && payload.error) || 'Unexpected reply from the bridge');
  const out = [];
  for (const ev of payload.events) {
    if (!ev || !ev.start || !ev.end) continue;
    const start = new Date(ev.start); const end = new Date(ev.end);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) continue;
    // All-day events arrive as midnight-to-midnight; the end is exclusive. Expand multi-day ones to one item per day.
    const lastDay = ev.allDay ? addDays(end, -1) : end;
    let cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    const stop = new Date(lastDay.getFullYear(), lastDay.getMonth(), lastDay.getDate());
    let guard = 0;
    while (cursor <= stop && guard++ < 62) {
      const iso = isoDate(cursor);
      out.push({
        id: `g_${ev.id}_${iso}`, gid: String(ev.id), date: iso,
        time: ev.allDay ? '' : (iso === isoDate(start) ? `${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')}` : ''),
        endTime: ev.allDay ? '' : (iso === isoDate(end) ? `${String(end.getHours()).padStart(2, '0')}:${String(end.getMinutes()).padStart(2, '0')}` : ''),
        title: String(ev.title || '(no title)'), kind: 'gcal', done: false, readonly: true,
        calendar: String(ev.calendar || 'Google'), color: /^#[0-9a-f]{6}$/i.test(ev.color || '') ? ev.color : '', location: String(ev.location || ''), allDay: !!ev.allDay,
      });
      cursor = addDays(cursor, 1);
    }
  }
  return out;
}

/** Plan items plus Google events for a day, sorted like the plan. */
export function itemsWithCalendar(plan, gcal, iso) {
  return sortPlanItems([...plan.filter(i => i.date === iso), ...(gcal || []).filter(i => i.date === iso)]);
}

/** Validate a bridge URL: must be an Apps Script web app over https. */
export function validBridgeUrl(url) {
  return /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(String(url || '').trim());
}

/** Human status for the Connections card. */
export function syncStatus(g, now = new Date()) {
  if (!g || !g.url) return { state: 'off', label: 'Not connected' };
  if (g.error) return { state: 'error', label: g.error };
  if (!g.fetchedAt) return { state: 'pending', label: 'Connecting…' };
  const mins = Math.round((now - new Date(g.fetchedAt)) / 60000);
  return { state: mins > 60 ? 'stale' : 'ok', label: mins < 1 ? 'Synced just now' : mins < 60 ? `Synced ${mins} min ago` : `Last synced ${Math.round(mins / 60)} h ago` };
}
