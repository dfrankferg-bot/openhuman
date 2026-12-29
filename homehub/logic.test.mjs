import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from './logic.js';
import { seedState, emptyState } from './seed.js';

const D = (y, m, d) => new Date(y, m - 1, d);

test('isoDate and fromIso round-trip in local time', () => {
  const d = D(2026, 12, 25);
  assert.equal(L.isoDate(d), '2026-12-25');
  assert.equal(L.fromIso('2026-12-25').getTime(), d.getTime());
  assert.equal(L.isoDate(D(2026, 1, 5)), '2026-01-05');
});

test('week starts on Monday and labels across month boundaries', () => {
  // 2026-12-25 is a Friday → week Mon 21 … Sun 27
  const days = L.weekDays(D(2026, 12, 25)).map(L.isoDate);
  assert.deepEqual(days, ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27']);
  assert.equal(L.weekLabel(D(2026, 12, 25)), '21 - 27 December');
  assert.equal(L.weekLabel(D(2026, 12, 30)), '28 December - 3 January');
  // A Sunday belongs to the week that started the previous Monday
  assert.equal(L.isoDate(L.startOfWeek(D(2026, 12, 27))), '2026-12-21');
  // A Monday is its own start
  assert.equal(L.isoDate(L.startOfWeek(D(2026, 12, 21))), '2026-12-21');
});

test('addDays survives DST and month ends', () => {
  assert.equal(L.isoDate(L.addDays(D(2026, 3, 28), 2)), '2026-03-30');
  assert.equal(L.isoDate(L.addDays(D(2026, 1, 31), 1)), '2026-02-01');
  assert.equal(L.isoDate(L.addDays(D(2026, 3, 1), -1)), '2026-02-28');
});

test('month helpers', () => {
  assert.equal(L.monthKey(D(2026, 2, 3)), '2026-02');
  assert.equal(L.monthLabel('2026-02'), 'February 2026');
  assert.equal(L.shiftMonth('2026-01', -1), '2025-12');
  assert.equal(L.shiftMonth('2026-12', 1), '2027-01');
  assert.equal(L.daysInMonth('2028-02'), 29);
  assert.equal(L.daysInMonth('2026-02'), 28);
});

test('daysUntil and relativeDays', () => {
  const from = D(2026, 12, 25);
  assert.equal(L.daysUntil('2026-12-25', from), 0);
  assert.equal(L.daysUntil('2027-01-01', from), 7);
  assert.equal(L.daysUntil('2026-12-20', from), -5);
  assert.equal(L.relativeDays(0), 'Today');
  assert.equal(L.relativeDays(1), 'Tomorrow');
  assert.equal(L.relativeDays(-1), 'Yesterday');
  assert.equal(L.relativeDays(5), 'In 5 days');
  assert.equal(L.relativeDays(-3), '3 days ago');
});

test('money formatting', () => {
  assert.equal(L.money(1277.05), '$1,277.05');
  assert.equal(L.money(2850), '$2,850');
  assert.equal(L.money(-42.5, '£'), '-£42.50');
  assert.equal(L.money(0), '$0');
  assert.equal(L.money(1234567.891), '$1,234,567.89');
});

test('pct clamps and handles zero', () => {
  assert.equal(L.pct(5, 0), 0);
  assert.equal(L.pct(5, 10), 50);
  assert.equal(L.pct(15, 10), 100);
  assert.equal(L.pct(-1, 10), 0);
});

test('plan items sort by time, untimed next, done last', () => {
  const items = [
    { id: 'a', done: true, time: '08:00', title: 'done early' },
    { id: 'b', done: false, title: 'untimed' },
    { id: 'c', done: false, time: '12:30', title: 'noon' },
    { id: 'd', done: false, time: '09:00', title: 'morning' },
  ];
  assert.deepEqual(L.sortPlanItems(items).map(i => i.id), ['d', 'c', 'b', 'a']);
  assert.deepEqual(L.itemsOn([{ date: '2026-12-25', id: 'x' }, { date: '2026-12-26', id: 'y' }], '2026-12-25').map(i => i.id), ['x']);
});

test('habit counts, streaks and toggles', () => {
  const h = { days: ['2026-12-25', '2026-12-24', '2026-12-23', '2026-12-20'] };
  assert.equal(L.habitCount(h, '2026-12-25', 30), 4);
  assert.equal(L.habitCount(h, '2026-12-25', 3), 3);
  assert.equal(L.habitStreak(h, '2026-12-25'), 3);
  // today not ticked yet: streak counts from yesterday
  assert.equal(L.habitStreak({ days: ['2026-12-24', '2026-12-23'] }, '2026-12-25'), 2);
  assert.equal(L.habitStreak({ days: [] }, '2026-12-25'), 0);
  assert.deepEqual(L.toggleInList(['a'], 'a'), []);
  assert.deepEqual(L.toggleInList(['a'], 'b'), ['a', 'b']);
  const w = L.dateWindow('2026-12-25', 3);
  assert.deepEqual(w, ['2026-12-23', '2026-12-24', '2026-12-25']);
});

test('goal progress for steps and numbers', () => {
  const steps = { kind: 'steps', steps: [{ done: true }, { done: false }, { done: true }, { done: false }] };
  assert.deepEqual(L.goalProgress(steps), { done: 2, total: 4, pct: 50, label: '2 of 4 steps done' });
  const num = { kind: 'number', current: 28, target: 50, unit: 'sales' };
  assert.equal(L.goalProgress(num).pct, 56);
  assert.equal(L.goalProgress(num).label, '28 of 50 sales');
  assert.equal(L.goalProgress({ kind: 'steps', steps: [] }).pct, 0);
});

test('challenge days, progress and per-day tasks', () => {
  const ch = { start: '2026-12-20', length: 7, done: ['2026-12-20', '2026-12-21', '2026-12-23'], tasks: ['A', 'B', 'C'] };
  assert.equal(L.challengeDays(ch).length, 7);
  assert.equal(L.challengeDays(ch)[6], '2026-12-26');
  const p = L.challengeProgress(ch, '2026-12-23');
  assert.deepEqual(p, { done: 3, elapsed: 4, total: 7, pct: 43, active: true });
  assert.equal(L.challengeProgress(ch, '2026-12-27').active, false);
  assert.equal(L.challengeProgress(ch, '2026-12-19').active, false);
  assert.equal(L.challengeTaskFor(ch, '2026-12-20'), 'A');
  assert.equal(L.challengeTaskFor(ch, '2026-12-23'), 'A'); // wraps after 3
  assert.equal(L.challengeTaskFor(ch, '2026-12-19'), null);
  assert.equal(L.challengeTaskFor({ start: '2026-12-20', length: 3, done: [], task: 'Same' }, '2026-12-21'), 'Same');
  assert.equal(L.challengeTaskFor({ start: '2026-12-20', length: 3, done: [], name: 'Named' }, '2026-12-21'), 'Named');
});

test('meals and grocery', () => {
  const meals = [{ date: '2026-12-25', slot: 'dinner', title: 'Soup' }];
  assert.equal(L.mealFor(meals, '2026-12-25', 'dinner').title, 'Soup');
  assert.equal(L.mealFor(meals, '2026-12-25', 'lunch'), null);
  assert.deepEqual(L.groceryProgress([{ got: true }, { got: false }, { got: true }]), { got: 2, total: 3, pct: 67 });
  assert.deepEqual(L.groceryProgress([]), { got: 0, total: 0, pct: 0 });
});

test('money month summary, categories and safe-to-spend', () => {
  const m = {
    categories: [{ id: 'g', budget: 100 }, { id: 'f', budget: 50 }],
    income: [{ month: '2026-12', amount: 1000, received: true }, { month: '2026-12', amount: 200, received: false }, { month: '2026-11', amount: 999, received: true }],
    spending: [{ month: '2026-12', category: 'g', amount: 60 }, { month: '2026-12', category: 'x', amount: 10 }, { month: '2026-11', amount: 500, category: 'g' }],
    bills: [{ month: '2026-12', amount: 40, paid: false }, { month: '2026-12', amount: 30, paid: true }],
  };
  const s = L.monthSummary(m, '2026-12');
  assert.deepEqual(s, { incomeTotal: 1000, incomeExpected: 1200, spent: 70, billsLeft: 40, left: 890 });
  const cats = L.categorySpend(m, '2026-12');
  assert.deepEqual(cats, { g: { budget: 100, spent: 60 }, f: { budget: 50, spent: 0 }, x: { budget: 0, spent: 10 } });
  // 7 days left in December from the 25th inclusive → 890 / 7 = 127
  assert.equal(L.safeToSpendToday(890, '2026-12-25', '2026-12'), 127);
  assert.equal(L.safeToSpendToday(890, '2026-12-25', '2026-11'), null);
  assert.equal(L.safeToSpendToday(-50, '2026-12-25', '2026-12'), 0);
  const by = L.spendByMonth(m, '2026-12', 3);
  assert.deepEqual(by.map(x => x.key), ['2026-10', '2026-11', '2026-12']);
  assert.deepEqual(by.map(x => x.spent), [0, 500, 70]);
});

test('trip summary and category spend', () => {
  const trip = { start: '2027-01-10', end: '2027-01-14', budget: 1080, spending: [{ category: 'stay', amount: 120 }, { category: 'fun', amount: 35 }], packing: [{ packed: true }, { packed: false }], todo: [{ done: false }, { done: true }], categories: [{ id: 'stay', budget: 420 }] };
  const s = L.tripSummary(trip, '2026-12-25');
  assert.equal(s.spent, 155);
  assert.equal(s.left, 925);
  assert.equal(s.days, 16);
  assert.equal(s.nights, 4);
  assert.equal(s.packed, 1);
  assert.equal(s.packTotal, 2);
  assert.equal(s.todo, 1);
  assert.deepEqual(L.tripCategorySpend(trip), { stay: { budget: 420, spent: 120 }, fun: { budget: 0, spent: 35 } });
});

test('wedge path is a closed SVG path', () => {
  const p = L.wedgePath(100, 100, 20, 80, 0, 60);
  assert.ok(p.startsWith('M'));
  assert.ok(p.endsWith('Z'));
  assert.ok(p.includes('A80 80 0 0 1'));
  assert.ok(L.wedgePath(100, 100, 20, 80, 0, 200).includes('A80 80 0 1 1'));
});

test('backup parsing accepts a seed and rejects junk', () => {
  const seed = seedState(D(2026, 12, 25));
  const text = JSON.stringify(seed);
  assert.equal(L.parseBackup(text).version, L.STATE_VERSION);
  assert.throws(() => L.parseBackup('nope'), /not valid JSON/);
  assert.throws(() => L.parseBackup('[]'), /not look like/);
  assert.throws(() => L.parseBackup(JSON.stringify({ version: 99 })), /version 99/);
  assert.throws(() => L.parseBackup(JSON.stringify({ ...seed, habits: 'x' })), /"habits"/);
  assert.throws(() => L.parseBackup(JSON.stringify({ ...seed, money: null })), /money/);
});

test('seed state is consistent for any date and empty state keeps the shape', () => {
  for (const d of [D(2026, 1, 1), D(2026, 12, 25), D(2027, 2, 28)]) {
    const s = seedState(d);
    assert.equal(s.version, L.STATE_VERSION);
    assert.ok(s.plan.length > 10);
    assert.ok(s.habits.every(h => h.days.every(x => /^\d{4}-\d{2}-\d{2}$/.test(x))));
    // the sample trip is in the future relative to the seed date
    assert.ok(s.trips[0].start > L.isoDate(d));
    // the sample month has income so "left to spend" is a sensible positive number
    const ms = L.monthSummary(s.money, L.monthKey(d));
    assert.ok(ms.left > 0, `left to spend should be positive, got ${ms.left}`);
    // a challenge is active on the seed date
    assert.ok(s.challenges.some(c => L.challengeProgress(c, L.isoDate(d)).active));
  }
  const e = emptyState(D(2026, 12, 25));
  assert.deepEqual(e.plan, []);
  assert.deepEqual(e.trips, []);
  assert.equal(e.money.categories.length, 8);
  assert.equal(L.parseBackup(JSON.stringify(e)).version, L.STATE_VERSION);
});

test('routine progress and step toggling per day', () => {
  const r = { steps: [{ id: 'a' }, { id: 'b' }, { id: 'c' }], log: { '2026-12-25': ['a', 'zombie'] } };
  assert.deepEqual(L.routineProgress(r, '2026-12-25'), { done: 1, total: 3, pct: 33, complete: false });
  assert.deepEqual(L.routineProgress(r, '2026-12-24'), { done: 0, total: 3, pct: 0, complete: false });
  const log = L.toggleRoutineStep(r, '2026-12-25', 'b');
  assert.deepEqual(log['2026-12-25'], ['a', 'zombie', 'b']);
  const log2 = L.toggleRoutineStep({ ...r, log }, '2026-12-25', 'a');
  assert.deepEqual(log2['2026-12-25'], ['zombie', 'b']);
  // removing the last tick deletes the day key
  const log3 = L.toggleRoutineStep({ steps: [{ id: 'a' }], log: { '2026-12-25': ['a'] } }, '2026-12-25', 'a');
  assert.equal('2026-12-25' in log3, false);
  assert.equal(L.routineProgress({ steps: [{ id: 'a' }], log: { '2026-12-25': ['a'] } }, '2026-12-25').complete, true);
  assert.equal(L.routineProgress({ steps: [], log: {} }, '2026-12-25').complete, false);
});

test('chore status: overdue, due today, upcoming, never done', () => {
  assert.deepEqual(L.choreStatus({ every: 7, lastDone: '2026-12-10' }, '2026-12-25'), { nextDue: '2026-12-17', daysOver: 8, state: 'overdue', label: '8 days overdue' });
  assert.deepEqual(L.choreStatus({ every: 7, lastDone: '2026-12-18' }, '2026-12-25'), { nextDue: '2026-12-25', daysOver: 0, state: 'due', label: 'Due today' });
  assert.equal(L.choreStatus({ every: 7, lastDone: '2026-12-24' }, '2026-12-25').state, 'ok');
  assert.equal(L.choreStatus({ every: 7, lastDone: '2026-12-24' }, '2026-12-25').label, 'Due in 6 days');
  assert.equal(L.choreStatus({ every: 1, lastDone: '2026-12-24' }, '2026-12-25').label, 'Due today');
  assert.equal(L.choreStatus({ every: 2, lastDone: '2026-12-24' }, '2026-12-25').label, 'Due tomorrow');
  assert.equal(L.choreStatus({ every: 8, lastDone: '2026-12-16' }, '2026-12-25').label, '1 day overdue');
  assert.deepEqual(L.choreStatus({ every: 7, lastDone: null }, '2026-12-25'), { nextDue: '2026-12-25', daysOver: 0, state: 'due', label: 'Not done yet' });
  assert.equal(L.everyLabel(7), 'Every week');
  assert.equal(L.everyLabel(11), 'Every 11 days');
});

test('birthdays, ages and contact rhythm', () => {
  const from = D(2026, 12, 25);
  assert.equal(L.nextBirthday('1990-12-25', from), 0);
  assert.equal(L.nextBirthday('12-26', from), 1);
  assert.equal(L.nextBirthday('1990-01-01', from), 7);
  assert.equal(L.nextBirthday('1990-12-24', from), 364);
  assert.equal(L.nextBirthday('', from), null);
  assert.equal(L.nextBirthday('nonsense', from), null);
  assert.equal(L.turningAge('1990-12-25', from), 36);
  assert.equal(L.turningAge('1990-12-24', from), 37);
  assert.equal(L.turningAge('12-24', from), null);
  assert.equal(L.daysSince('2026-12-20', from), 5);
  assert.equal(L.daysSince(null, from), null);
  assert.deepEqual(L.contactStatus({ lastContact: '2026-12-10', every: 7 }, from), { since: 15, over: 8, label: '8 days overdue' });
  assert.equal(L.contactStatus({ lastContact: '2026-12-25', every: 7 }, from).label, 'Today');
  assert.equal(L.contactStatus({ lastContact: '2026-12-23', every: 0 }, from).label, '2 days ago');
  assert.equal(L.contactStatus({ lastContact: null, every: 7 }, from).label, 'No catch-up logged');
});

test('library counts, learning progress, workout week stats', () => {
  const items = [
    { type: 'Book', status: 'done', finished: '2026-03-01' }, { type: 'Book', status: 'done', finished: '2026-08-09' }, { type: 'Film', status: 'done', finished: '2025-12-31' },
    { type: 'Show', status: 'now' }, { type: 'Podcast', status: 'queue' }, { type: 'Book', status: 'queue' },
  ];
  assert.deepEqual(L.libraryCounts(items, 2026), { finishedThisYear: 2, byType: { Book: 2 }, now: 1, queue: 2 });
  assert.deepEqual(L.learningProgress({ done: 11, total: 30 }), { done: 11, total: 30, pct: 37 });
  assert.deepEqual(L.learningProgress({}), { done: 0, total: 0, pct: 0 });
  const w = [
    { date: '2026-12-21', done: true, minutes: 50 }, { date: '2026-12-23', done: true, minutes: 40 }, { date: '2026-12-26', done: false, minutes: 45 },
    { date: '2026-12-20', done: true, minutes: 30 }, // previous week (Sunday)
  ];
  assert.equal(L.workoutsInWeek(w, D(2026, 12, 25)).length, 3);
  assert.deepEqual(L.workoutWeekStats(w, D(2026, 12, 25), 3), { planned: 3, done: 2, minutes: 90, target: 3, pct: 67 });
  assert.equal(L.workoutWeekStats(w, D(2026, 12, 18), 3).done, 1);
});

test('reset progress and finishing a reset archives it', () => {
  const r = { items: [{ id: 'a', done: true }, { id: 'b', done: false }], wins: 'Built the bed', drop: 'Late emails', lastReset: '2026-12-18', history: [] };
  assert.deepEqual(L.resetProgress(r), { done: 1, total: 2, pct: 50 });
  const next = L.finishReset(r, '2026-12-25');
  assert.equal(next.lastReset, '2026-12-25');
  assert.equal(next.wins, '');
  assert.ok(next.items.every(i => !i.done));
  assert.deepEqual(next.history[0], { date: '2026-12-25', wins: 'Built the bed', drop: 'Late emails', done: 1, total: 2 });
  // history is capped at 26 entries
  const big = { items: [], history: Array.from({ length: 30 }, (_, i) => ({ date: `h${i}` })) };
  assert.equal(L.finishReset(big, '2026-12-25').history.length, 26);
  assert.equal(L.resetProgress({}).total, 0);
});

test('normalizeState fills missing lists and parseBackup accepts an old v1 backup', () => {
  const old = { version: 1, plan: [], habits: [], goals: [], challenges: [], meals: [], grocery: [], trips: [], money: { currency: '£' }, year: { areas: [] } };
  const n = L.normalizeState(old);
  for (const k of ['routines', 'projects', 'notes', 'bucket', 'workouts', 'library', 'learning', 'chores', 'people', 'inbox']) assert.deepEqual(n[k], [], k);
  assert.deepEqual(n.money.bills, []);
  assert.equal(n.money.currency, '£');
  assert.deepEqual(n.reset.items, []);
  assert.equal(n.settings.workoutTarget, 3);
  assert.equal(n.settings.nightStart, '22:30');
  const restored = L.parseBackup(JSON.stringify(old));
  assert.deepEqual(restored.people, []);
  // keeps what is there
  const keep = L.normalizeState({ people: [{ id: 'x' }], settings: { name: 'Fergs' } });
  assert.equal(keep.people.length, 1);
  assert.equal(keep.settings.name, 'Fergs');
  assert.equal(keep.settings.nightDim, true);
});

test('seed has every page populated and empty state has every list', () => {
  const s = seedState(D(2026, 12, 25));
  for (const k of ['routines', 'projects', 'notes', 'bucket', 'workouts', 'library', 'learning', 'chores', 'people']) assert.ok(s[k].length > 0, k);
  assert.ok(s.reset.items.length > 0);
  assert.ok(s.chores.some(c => L.choreStatus(c, '2026-12-25').state === 'overdue'));
  assert.ok(s.people.some(p => L.nextBirthday(p.birthday, D(2026, 12, 25)) === 12));
  assert.ok(s.routines[0].log[L.isoDate(L.addDays(D(2026, 12, 25), -1))].length === s.routines[0].steps.length);
  const e = emptyState(D(2026, 12, 25));
  for (const k of ['routines', 'projects', 'notes', 'bucket', 'workouts', 'library', 'learning', 'chores', 'people']) assert.deepEqual(e[k], [], k);
  assert.ok(e.reset.items.length > 0 && e.reset.items.every(i => !i.done));
});

test('theme setting defaults to graphite and rejects unknown ids', () => {
  assert.equal(L.normalizeState({}).settings.theme, 'graphite');
  assert.equal(L.normalizeState({ settings: { theme: 'frost' } }).settings.theme, 'frost');
  assert.equal(L.normalizeState({ settings: { theme: 'neon' } }).settings.theme, 'graphite');
  assert.deepEqual(L.THEMES.map(t => t.id), ['graphite', 'frost', 'mono', 'cream']);
  assert.ok(L.THEMES.every(t => t.sw.length === 4 && t.name && t.blurb));
});

test('plural and habit grid columns', () => {
  assert.equal(L.plural(1, 'thing'), '1 thing');
  assert.equal(L.plural(0, 'thing'), '0 things');
  assert.equal(L.plural(2, 'day'), '2 days');
  assert.equal(L.habitColumns(1280), 14);
  assert.equal(L.habitColumns(1499), 14);
  assert.equal(L.habitColumns(1500), 21);
  assert.equal(L.habitColumns(1920), 30);
  assert.equal(L.normalizeState({}).settings.hourCycle, 'auto');
  assert.equal(L.normalizeState({}).settings.showSeed, false);
  assert.equal(L.normalizeState({ settings: { showSeed: true } }).settings.showSeed, true);
});

test('appearance helpers: glass, wallpaper, photos, overlay mode', () => {
  assert.equal(L.glassLevel('heavy').alpha, 0.56);
  assert.equal(L.glassLevel('nope').id, 'medium');
  assert.equal(L.wallpaperById('aurora').name, 'Aurora');
  assert.equal(L.wallpaperById('x').id, 'none');
  const s = { year: { board: ['a', 'b'] }, goals: [{ photo: 'c' }, {}], habits: [{ photo: 'a' }], trips: [], people: [{ photo: 'd' }], settings: { wallpaperPhoto: 'w' } };
  assert.deepEqual(L.collectPhotos(s), ['a', 'b', 'c', 'd', 'w']);
  assert.deepEqual(L.collectPhotos({}), []);
  const base = { nightDim: true, screensaverAfter: 5, screensaverMode: 'photos' };
  assert.equal(L.overlayMode(base, { inNight: true, idleMs: 0, awake: false }), 'night');
  assert.equal(L.overlayMode(base, { inNight: true, idleMs: 0, awake: true }), null);
  assert.equal(L.overlayMode(base, { inNight: false, idleMs: 4 * 60000, awake: false }), null);
  assert.equal(L.overlayMode(base, { inNight: false, idleMs: 5 * 60000, awake: false }), 'photos');
  assert.equal(L.overlayMode({ ...base, screensaverAfter: 0 }, { inNight: false, idleMs: 99 * 60000, awake: false }), null);
  assert.equal(L.overlayMode({ ...base, nightDim: false, screensaverMode: undefined }, { inNight: true, idleMs: 6 * 60000, awake: false }), 'clock');
  const n = L.normalizeState({});
  assert.equal(n.settings.glass, 'medium'); assert.equal(n.settings.wallpaper, 'none'); assert.equal(n.settings.screensaverAfter, 0);
});

test('seed leaves the water habit unticked today so the demo matches the morning story', () => {
  const s = seedState(D(2026, 12, 25));
  const water = s.habits.find(h => h.name.startsWith('Drink'));
  assert.equal(water.days.includes('2026-12-25'), false);
  assert.equal(water.days.includes('2026-12-24'), true);
  assert.ok(s.routines.some(r => r.name === 'Sunday wind-down'));
});

test('google bridge: parse, expand all-day, merge with plan, validate url, status', () => {
  const payload = { ok: true, events: [
    { id: 'a', title: 'Dentist', start: '2026-12-25T14:30:00', end: '2026-12-25T15:00:00', allDay: false, calendar: 'Family', color: '#9fc6e7' },
    { id: 'b', title: 'Half term', start: '2026-12-24T00:00:00', end: '2026-12-27T00:00:00', allDay: true, calendar: 'School', color: 'nope' },
    { id: 'c', title: 'bad', start: 'x', end: 'y' },
  ] };
  const ev = L.parseBridgeEvents(payload);
  assert.equal(ev.filter(e => e.gid === 'a').length, 1);
  assert.equal(ev.find(e => e.gid === 'a').time, '14:30');
  assert.equal(ev.find(e => e.gid === 'a').endTime, '15:00');
  assert.equal(ev.find(e => e.gid === 'a').color, '#9fc6e7');
  const half = ev.filter(e => e.gid === 'b').map(e => e.date);
  assert.deepEqual(half, ['2026-12-24', '2026-12-25', '2026-12-26']);
  assert.equal(ev.find(e => e.gid === 'b').color, '');
  assert.ok(ev.every(e => e.kind === 'gcal' && e.readonly));
  const merged = L.itemsWithCalendar([{ id: 'p', date: '2026-12-25', time: '09:00', title: 'Run' }, { id: 'q', date: '2026-12-25', title: 'Call Mum' }], ev, '2026-12-25');
  assert.deepEqual(merged.map(i => i.title), ['Run', 'Dentist', 'Call Mum', 'Half term']);
  assert.throws(() => L.parseBridgeEvents({ error: 'bad key' }), /bad key/);
  assert.throws(() => L.parseBridgeEvents(null), /Unexpected/);
  assert.equal(L.validBridgeUrl('https://script.google.com/macros/s/AKfycbx_abc-123/exec'), true);
  assert.equal(L.validBridgeUrl('https://script.google.com/macros/s/AKfycbx/dev'), false);
  assert.equal(L.validBridgeUrl('http://evil.example/exec'), false);
  assert.equal(L.syncStatus({ url: '' }).state, 'off');
  assert.equal(L.syncStatus({ url: 'x', error: 'bad key' }).state, 'error');
  assert.equal(L.syncStatus({ url: 'x', fetchedAt: null }).state, 'pending');
  assert.equal(L.syncStatus({ url: 'x', fetchedAt: new Date(D(2026, 12, 25).getTime()).toISOString() }, new Date(D(2026, 12, 25).getTime() + 5 * 60000)).label, 'Synced 5 min ago');
  assert.equal(L.syncStatus({ url: 'x', fetchedAt: new Date(D(2026, 12, 25).getTime()).toISOString() }, new Date(D(2026, 12, 25).getTime() + 3 * 3600000)).state, 'stale');
  const n = L.normalizeState({});
  assert.deepEqual(n.settings.google, { url: '', key: '', every: 15 });
  assert.deepEqual(n.gcal.events, []);
});

test('wallpaper tone: the fade is raised only when the wallpaper fights the look', () => {
  const at = (theme, wallpaper, dim = 45, extra = {}) => L.effectiveFade({ theme, wallpaper, wallpaperDim: dim, ...extra });
  assert.deepEqual(at('mono', 'ocean'), { fade: 55, floor: 55, chosen: 45, raised: true });
  assert.deepEqual(at('cream', 'paper'), { fade: 45, floor: 0, chosen: 45, raised: false });
  assert.deepEqual(at('graphite', 'mist'), { fade: 65, floor: 65, chosen: 45, raised: true });
  assert.deepEqual(at('graphite', 'aurora'), { fade: 45, floor: 0, chosen: 45, raised: false });
  assert.equal(at('mono', 'ocean', 80).fade, 80, 'a fade above the floor is kept');
  assert.equal(at('cream', 'none', 0).fade, 0, 'no wallpaper, no floor');
  assert.equal(at('cream', 'photo', 10, { wallpaperPhoto: '' }).floor, 0, 'photo chosen but none loaded: nothing to protect');
  assert.equal(at('cream', 'photo', 10, { wallpaperPhoto: 'data:x' }).floor, 55, 'an unmeasured photo is treated as opposed');
  assert.equal(at('cream', 'photo', 10, { wallpaperPhoto: 'data:x', wallpaperLum: [0.6, 0.9] }).floor, 0, 'a measured light photo under a light look needs no floor');
  assert.equal(at('graphite', 'photo', 10, { wallpaperPhoto: 'data:x', wallpaperLum: [0.6, 0.9] }).floor, 65);
});

test('lumRange: trims the extremes and reads black and white correctly', () => {
  const px = []; for (let i = 0; i < 100; i++) px.push(i < 50 ? 0 : 255, i < 50 ? 0 : 255, i < 50 ? 0 : 255, 255);
  assert.deepEqual(L.lumRange(px), [0, 1]);
  const speck = []; for (let i = 0; i < 100; i++) { const v = i === 0 ? 255 : 30; speck.push(v, v, v, 255); }
  assert.ok(L.lumRange(speck)[1] < 0.05, 'one white speck does not count as a light area');
  assert.equal(L.lumRange([]), null);
  assert.equal(+L.luminance(255, 255, 255).toFixed(3), 1);
});
