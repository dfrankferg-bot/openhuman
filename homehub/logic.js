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
  out.settings.voice = { model: 'tiny', serverUrl: '', speak: true, ...(out.settings.voice || {}) };
  out.settings.assistant = { url: '', key: '', ...(out.settings.assistant || {}) };
  if (!VOICE_MODELS.some(m => m.id === out.settings.voice.model)) out.settings.voice.model = 'tiny';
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

// ---------- Voice ----------
// Speech is turned into text on the tablet (or on a server the household runs); these helpers only deal with the words.

export const VOICE_MODELS = [
  { id: 'tiny', name: 'Tiny', blurb: 'About 41 MB. Fast enough for a cheap tablet; mishears names now and then.', repo: 'onnx-community/whisper-tiny.en' },
  { id: 'base', name: 'Base', blurb: 'About 77 MB. Hears better, takes about twice as long.', repo: 'onnx-community/whisper-base.en' },
];
export function voiceModel(id) { return VOICE_MODELS.find(m => m.id === id) || VOICE_MODELS[0]; }

/** What the confirmation sheet can do with the words, in the order offered. */
export const VOICE_KINDS = [['inbox', 'Catch it in the inbox'], ['plan', 'Add to the plan'], ['grocery', 'Add to the grocery list'], ['note', 'Make a sticky note']];

/** Tidy raw Whisper output: drop its silence and noise tags, collapse spaces, trim stray punctuation. '' when nothing was said. */
export function cleanTranscript(raw) {
  let t = String(raw || '').replace(/\[[^\]]*\]|\((?:[^)]*)\)/g, ' ');
  t = t.replace(/\s+/g, ' ').trim();
  t = t.replace(/^[\s,.;:!?-]+|[\s,;:-]+$/g, '').trim();
  return t;
}
const cap = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const stripEnd = s => String(s || '').replace(/[\s.!?]+$/, '').trim();

/** "milk, eggs and butter" → ['Milk', 'Eggs', 'Butter']. Drops articles, duplicates and empties. */
export function splitItems(text) {
  const out = [];
  for (const part of stripEnd(text).split(/\s*(?:,|;|\band\b|\bplus\b|\balso\b|\band also\b)\s*/i)) {
    const item = cap(part.replace(/^(?:some|a|an|the|more)\s+/i, '').replace(/[.!?]+$/, '').trim());
    if (item && !out.some(x => x.toLowerCase() === item.toLowerCase())) out.push(item);
  }
  return out;
}

const WEEKDAY_WORDS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const HOUR_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };

/**
 * Pull a day and a time out of a spoken sentence and return what is left as the title.
 * Days: today, tonight, tomorrow, the day after tomorrow, a weekday (the next one; a weekday that is today means next week).
 * Times: "at 3", "at 3:30 pm", "at seven in the evening", "at noon". An hour from 1 to 7 with no am/pm is taken as afternoon or evening.
 */
export function extractWhen(text, todayIso) {
  let s = ` ${stripEnd(text)} `; let date = null; let time = '';
  const today = fromIso(todayIso);
  const dm = /\b(?:(on|this|next)\s+)?(today|tonight|this evening|the day after tomorrow|day after tomorrow|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.exec(s);
  if (dm) {
    const w = dm[2].toLowerCase();
    if (w === 'today' || w === 'tonight' || w === 'this evening') date = todayIso;
    else if (w === 'tomorrow') date = isoDate(addDays(today, 1));
    else if (w.endsWith('day after tomorrow')) date = isoDate(addDays(today, 2));
    else { const target = WEEKDAY_WORDS.indexOf(w); const cur = (today.getDay() + 6) % 7; let diff = (target - cur + 7) % 7; if (diff === 0) diff = 7; date = isoDate(addDays(today, diff)); }
    s = s.replace(dm[0], ' ');
  }
  const tm = /\b(?:at|@|around|about|from)\s+(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.|o'clock|in the morning|in the afternoon|in the evening|at night|tonight)?\b/i.exec(s);
  const nm = !tm && /\b(?:at\s+)?(noon|midday|midnight)\b/i.exec(s);
  if (tm) {
    let h = HOUR_WORDS[tm[1].toLowerCase()] ?? Number(tm[1]); const min = tm[2] ? Number(tm[2]) : 0; const mer = (tm[3] || '').toLowerCase();
    if (/^a/.test(mer) || mer === 'in the morning') { if (h === 12) h = 0; }
    else if (/^p/.test(mer) || /afternoon|evening|night/.test(mer)) { if (h < 12) h += 12; }
    else if (h >= 1 && h <= 7) h += 12;
    if (h >= 0 && h <= 23 && min >= 0 && min <= 59) { time = `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`; s = s.replace(tm[0], ' '); }
  } else if (nm) {
    time = /midnight/i.test(nm[1]) ? '00:00' : '12:00'; s = s.replace(nm[0], ' ');
  }
  const title = cap(s.replace(/\s+/g, ' ').trim().replace(/^(?:on|at|for|to|,|\.)\s+/i, '').replace(/[\s,]+(?:on|at|for)$/i, '').replace(/[\s,.]+$/, '').trim());
  return { title, date, time };
}

/**
 * Turn a spoken sentence into a proposed hub action. The sheet in app.js lets the person change it before it is saved.
 *   grocery: "add milk to the grocery list", "groceries: eggs and butter", "we need bread"
 *   note:    "note the wifi password is on the fridge", "remember to …"
 *   plan:    "plan dentist tomorrow at 3", "remind me to call Mum on Friday", or any sentence with a day or a time in it
 *   inbox:   everything else, like a caught thought
 */
export function parseVoiceCommand(raw, todayIso) {
  const text = cleanTranscript(raw);
  if (!text) return { kind: 'none', text: '' };
  const body = stripEnd(text).replace(/^(?:please|hey|ok|okay|hub|home hub)[\s,]+/i, '');
  let m;
  if ((m = /^(?:(?:add|put|get)\s+(.+?)\s+(?:to|on|onto|in)\s+(?:the\s+|my\s+|our\s+)?(?:grocery|groceries|shopping)(?:\s+list)?|(?:grocery|groceries|shopping)(?:\s+list)?[:,]?\s+(.+)|(?:we need|we're out of|we are out of|out of|buy|need to buy|don't forget to buy)\s+(.+))$/i.exec(body))) {
    return { kind: 'grocery', text, items: splitItems(m[1] || m[2] || m[3]) };
  }
  if ((m = /^(?:note to self|note|remember|write down|jot down)[:,]?\s+(?:that\s+)?(.+)$/i.exec(body))) return { kind: 'note', text, body: cap(m[1]) };
  m = /^(?:(?:plan|schedule|remind me to|remind me|book|add to (?:the |my |our )?(?:plan|planner|calendar))[:,]?\s+(.+)|add\s+(.+?)\s+to\s+(?:the\s+|my\s+|our\s+)?(?:plan|planner|calendar))$/i.exec(body);
  const when = extractWhen(m ? (m[1] || m[2]) : body, todayIso);
  if (m || when.date || when.time) return { kind: 'plan', text, title: when.title || cap(body), date: when.date || todayIso, time: when.time };
  return { kind: 'inbox', text };
}

/** Build what to save for a chosen kind from the (possibly edited) words. Used when the sheet is confirmed. */
export function voicePayload(kind, text, todayIso) {
  const t = cleanTranscript(text);
  const p = parseVoiceCommand(t, todayIso);
  if (kind === 'grocery') return { kind, items: p.kind === 'grocery' ? p.items : splitItems(t) };
  if (kind === 'note') return { kind, body: p.kind === 'note' ? p.body : cap(stripEnd(t)) };
  if (kind === 'plan') { const w = p.kind === 'plan' ? p : extractWhen(t, todayIso); return { kind, title: w.title || cap(stripEnd(t)), date: w.date || todayIso, time: w.time || '' }; }
  return { kind: 'inbox', text: t };
}

// ---------- Assistant: an AI behind a bridge the household runs (see google-bridge/Assistant.gs) ----------
// The hub sends the words plus this compact, photo-free picture of the planner; the assistant answers with
// something to say and a list of small, typed actions, which applyAssistantActions() checks and applies.

/** What the assistant gets to read. Ids are included so its actions can point at things; photos and the money "left" figure are not. */
export function assistantContext(s, todayIso, now = new Date()) {
  const t = fromIso(todayIso);
  const from = isoDate(addDays(t, -1)); const until = isoDate(addDays(t, 14));
  const mk = monthKey(t); const week = weekDays(t).map(isoDate);
  const short = (x, n = 160) => String(x || '').slice(0, n);
  const money = s.money || { categories: [], bills: [] };
  const spend = categorySpend(money, mk);
  return {
    today: todayIso, weekday: WEEKDAYS[(t.getDay() + 6) % 7], time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
    household: (s.settings && s.settings.name) || '', currency: money.currency || '$',
    inbox: (s.inbox || []).map(i => ({ id: i.id, text: short(i.text) })),
    plan: (s.plan || []).filter(p => p.date >= from && p.date <= until).map(p => ({ id: p.id, title: p.title, date: p.date, time: p.time || '', kind: p.kind || 'task', done: !!p.done, repeat: p.repeat || 'none' })),
    calendar: ((s.gcal && s.gcal.events) || []).filter(e => e.date >= from && e.date <= until).map(e => ({ title: e.title, date: e.date, time: e.time || '', calendar: e.calendar || 'Google' })),
    habits: (s.habits || []).map(h => ({ id: h.id, name: h.name, doneToday: (h.days || []).includes(todayIso), streak: habitStreak(h, todayIso) })),
    routines: (s.routines || []).map(r => ({ id: r.id, name: r.name, steps: (r.steps || []).map(st => ({ id: st.id, text: st.text, doneToday: routineDone(r, todayIso).includes(st.id) })) })),
    grocery: (s.grocery || []).map(g => ({ id: g.id, name: g.name, qty: g.qty || '', got: !!g.got })),
    meals: (s.meals || []).filter(m => week.includes(m.date)).map(m => ({ id: m.id, date: m.date, slot: m.slot, title: m.title })),
    notes: (s.notes || []).map(n => ({ id: n.id, title: n.title || '', body: short(n.body) })),
    goals: (s.goals || []).map(g => ({ id: g.id, title: g.title, kind: g.kind || 'steps', progress: goalProgress(g).label, current: g.current, target: g.target, unit: g.unit || '', steps: (g.steps || []).map(st => ({ id: st.id, text: st.text, done: !!st.done })) })),
    projects: (s.projects || []).map(p => ({ id: p.id, name: p.name, status: p.status || '', tasks: (p.tasks || []).map(x => ({ id: x.id, text: x.text, done: !!x.done })) })),
    chores: (s.chores || []).map(c => ({ id: c.id, name: c.name, who: c.who || '', every: c.every, status: choreStatus(c, todayIso).label })),
    bills: (money.bills || []).filter(b => b.month === mk).map(b => ({ id: b.id, name: b.name, amount: b.amount, due: b.due, paid: !!b.paid })),
    budgets: (money.categories || []).map(c => ({ id: c.id, name: c.name, budget: c.budget, spent: (spend[c.id] || {}).spent || 0 })),
    people: (s.people || []).map(p => ({ id: p.id, name: p.name, relation: p.relation || '', birthdayInDays: nextBirthday(p.birthday, t), lastContact: p.lastContact || null })),
    challenges: (s.challenges || []).map(c => ({ id: c.id, name: c.name, todayTask: challengeTaskFor(c, todayIso), doneToday: (c.done || []).includes(todayIso) })),
    workouts: (s.workouts || []).filter(w => week.includes(w.date)).map(w => ({ id: w.id, date: w.date, title: w.title, done: !!w.done })),
    bucket: (s.bucket || []).map(b => ({ id: b.id, text: b.title || b.text || '', done: !!b.done })),
  };
}

/** Every action the assistant may ask for. Anything else is skipped, never guessed at. */
export const ASSISTANT_OPS = ['inbox.add', 'inbox.remove', 'plan.add', 'plan.update', 'plan.done', 'plan.remove', 'grocery.add', 'grocery.got', 'grocery.remove', 'note.add', 'note.remove', 'habit.tick', 'chore.done', 'bill.paid', 'spending.add', 'goal.step', 'goal.progress', 'routine.step', 'meal.set', 'project.task', 'project.task.done', 'person.contact', 'workout.done', 'challenge.tick'];

const PLAN_KINDS = ['task', 'event', 'fun', 'bill'];
const NOTE_COLORS = ['yellow', 'blue', 'rose', 'green', 'sand'];

/**
 * Apply the assistant's actions to a copy of the state. Each action is validated against the lists it touches:
 * an unknown op, a missing id, a bad date or an empty title is skipped and reported, never half-applied.
 * Returns { state, applied: [human labels], skipped: [op names] }. The caller decides whether to keep the result.
 */
export function applyAssistantActions(input, actions, todayIso) {
  const s = normalizeState(JSON.parse(JSON.stringify(input)));
  const applied = []; const skipped = [];
  const find = (list, id) => (list || []).find(x => x.id === id);
  const str = v => String(v ?? '').trim();
  const isoOk = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
  const timeOk = v => v === '' || /^\d{2}:\d{2}$/.test(v);
  const dateOr = v => (isoOk(v) ? v : todayIso);
  const flag = (v, dflt = true) => (typeof v === 'boolean' ? v : dflt);
  const cur = s.money.currency || '$';
  for (const a of (Array.isArray(actions) ? actions : []).slice(0, 30)) {
    const op = a && typeof a === 'object' ? String(a.op || '') : '';
    try {
      switch (op) {
        case 'inbox.add': { const text = str(a.text); if (!text) throw 0; s.inbox.push({ id: uid('ib'), text, at: new Date().toISOString() }); applied.push(`Caught "${text}"`); break; }
        case 'inbox.remove': { const it = find(s.inbox, a.id); if (!it) throw 0; s.inbox = s.inbox.filter(x => x.id !== a.id); applied.push(`Dropped "${it.text}"`); break; }
        case 'plan.add': { const title = str(a.title); if (!title) throw 0; const date = dateOr(a.date); const time = timeOk(str(a.time)) ? str(a.time) : ''; s.plan.push({ id: uid('p'), done: false, title, date, time, kind: PLAN_KINDS.includes(a.kind) ? a.kind : 'task', repeat: a.repeat === 'weekly' ? 'weekly' : 'none' }); applied.push(`Planned ${title} for ${date}${time ? ' at ' + time : ''}`); break; }
        case 'plan.update': { const it = find(s.plan, a.id); if (!it) throw 0; if (str(a.title)) it.title = str(a.title); if (isoOk(a.date)) it.date = a.date; if (a.time !== undefined && timeOk(str(a.time))) it.time = str(a.time); if (PLAN_KINDS.includes(a.kind)) it.kind = a.kind; applied.push(`Changed ${it.title}: ${it.date}${it.time ? ' ' + it.time : ''}`); break; }
        case 'plan.done': { const it = find(s.plan, a.id); if (!it) throw 0; it.done = flag(a.done); applied.push(`${it.done ? 'Ticked' : 'Unticked'} ${it.title}`); break; }
        case 'plan.remove': { const it = find(s.plan, a.id); if (!it) throw 0; s.plan = s.plan.filter(x => x.id !== a.id); applied.push(`Removed ${it.title}`); break; }
        case 'grocery.add': { const items = Array.isArray(a.items) ? a.items.map(str).filter(Boolean) : splitItems(str(a.name || a.text)); if (!items.length) throw 0; for (const name of items) s.grocery.push({ id: uid('gr'), name, qty: items.length === 1 ? str(a.qty) : '', got: false, emoji: '🛒' }); applied.push(`Added ${items.join(', ')} to the grocery list`); break; }
        case 'grocery.got': { const it = find(s.grocery, a.id); if (!it) throw 0; it.got = flag(a.got); applied.push(`${it.got ? 'Got' : 'Still need'} ${it.name}`); break; }
        case 'grocery.remove': { const it = find(s.grocery, a.id); if (!it) throw 0; s.grocery = s.grocery.filter(x => x.id !== a.id); applied.push(`Removed ${it.name} from the grocery list`); break; }
        case 'note.add': { const body = str(a.body || a.text); if (!body) throw 0; s.notes.push({ id: uid('n'), at: todayIso, title: str(a.title), body, color: NOTE_COLORS.includes(a.color) ? a.color : 'yellow', pinned: false }); applied.push(`Noted "${str(a.title) || body.slice(0, 40)}"`); break; }
        case 'note.remove': { const it = find(s.notes, a.id); if (!it) throw 0; s.notes = s.notes.filter(x => x.id !== a.id); applied.push(`Removed the note "${it.title || it.body.slice(0, 30)}"`); break; }
        case 'habit.tick': { const h = find(s.habits, a.id); if (!h) throw 0; const date = dateOr(a.date); if (date > todayIso) throw 0; const on = flag(a.on); const has = h.days.includes(date); if (on && !has) h.days.push(date); if (!on && has) h.days = h.days.filter(d => d !== date); applied.push(`${on ? 'Ticked' : 'Unticked'} ${h.name}`); break; }
        case 'chore.done': { const c = find(s.chores, a.id); if (!c) throw 0; c.lastDone = dateOr(a.date); applied.push(`${c.name}: done`); break; }
        case 'bill.paid': { const b = find(s.money.bills, a.id); if (!b) throw 0; b.paid = flag(a.paid); applied.push(`${b.name} marked ${b.paid ? 'paid' : 'unpaid'}`); break; }
        case 'spending.add': { const amount = Number(a.amount); if (!(amount > 0)) throw 0; const date = dateOr(a.date); const cats = s.money.categories; const cat = cats.some(c => c.id === a.category) ? a.category : (cats.find(c => c.name.toLowerCase() === str(a.category).toLowerCase()) || cats[0] || { id: 'other' }).id; s.money.spending.push({ id: uid('sp'), amount, what: str(a.what), category: cat, date, month: date.slice(0, 7) }); applied.push(`Spent ${money(amount, cur)}${str(a.what) ? ' on ' + str(a.what) : ''}`); break; }
        case 'goal.step': { const g = find(s.goals, a.goalId || a.id); const st = g && find(g.steps, a.stepId); if (!st) throw 0; st.done = flag(a.done); applied.push(`${st.done ? 'Done' : 'Undone'}: ${st.text}`); break; }
        case 'goal.progress': { const g = find(s.goals, a.id); const n = Number(a.current); if (!g || g.kind !== 'number' || !Number.isFinite(n) || n < 0) throw 0; g.current = n; applied.push(`${g.title}: ${n} ${g.unit || ''}`.trim()); break; }
        case 'routine.step': { const r = find(s.routines, a.routineId || a.id); const st = r && find(r.steps, a.stepId); if (!st) throw 0; const date = dateOr(a.date); const want = flag(a.done); if (routineDone(r, date).includes(st.id) !== want) r.log = toggleRoutineStep(r, date, st.id); applied.push(`${r.name}: ${st.text} ${want ? 'done' : 'undone'}`); break; }
        case 'meal.set': { const title = str(a.title); if (!title) throw 0; const date = dateOr(a.date); const slot = MEAL_SLOTS.includes(a.slot) ? a.slot : 'dinner'; const m = mealFor(s.meals, date, slot); if (m) m.title = title; else s.meals.push({ id: uid('m'), date, slot, title, note: '' }); applied.push(`${slot[0].toUpperCase() + slot.slice(1)} on ${date}: ${title}`); break; }
        case 'project.task': { const p = find(s.projects, a.projectId || a.id); const text = str(a.text); if (!p || !text) throw 0; (p.tasks = p.tasks || []).push({ id: uid('pt'), text, done: false }); applied.push(`${p.name}: added ${text}`); break; }
        case 'project.task.done': { const p = find(s.projects, a.projectId || a.id); const tk = p && find(p.tasks, a.taskId); if (!tk) throw 0; tk.done = flag(a.done); applied.push(`${tk.done ? 'Done' : 'Undone'}: ${tk.text}`); break; }
        case 'person.contact': { const p = find(s.people, a.id); if (!p) throw 0; p.lastContact = dateOr(a.date); applied.push(`Spoke to ${p.name}`); break; }
        case 'workout.done': { const w = find(s.workouts, a.id); if (!w) throw 0; w.done = flag(a.done); applied.push(`${w.done ? 'Done' : 'Undone'}: ${w.title}`); break; }
        case 'challenge.tick': { const c = find(s.challenges, a.id); if (!c) throw 0; const date = dateOr(a.date); if (date > todayIso) throw 0; const on = flag(a.on); c.done = on ? (c.done.includes(date) ? c.done : [...c.done, date]) : c.done.filter(d => d !== date); applied.push(`${c.name}: ${on ? 'ticked' : 'unticked'}`); break; }
        default: throw 0;
      }
    } catch { skipped.push(op || 'unknown'); }
  }
  return { state: s, applied, skipped };
}

/** Check the bridge's reply. Returns { say, actions } or throws a readable error. */
export function parseAssistantReply(payload) {
  if (!payload || typeof payload !== 'object') throw new Error('The assistant bridge did not return JSON');
  if (payload.ok !== true) throw new Error(payload.error || 'The assistant could not answer');
  return { say: String(payload.say || '').trim(), actions: Array.isArray(payload.actions) ? payload.actions : [] };
}
