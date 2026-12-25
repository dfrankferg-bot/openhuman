// Home Hub — app shell, rendering and interactions. Pure helpers live in logic.js, starter data in seed.js.
import * as L from './logic.js';
import { seedState, emptyState } from './seed.js';

const STORAGE_KEY = 'homehub.v1';
const log = (...a) => { try { if (localStorage.getItem('homehub.debug')) console.debug('[homehub]', ...a); } catch { /* ignore */ } };

// ---------- State ----------
let state = loadState();
const ui = {
  route: 'home',
  anchor: new Date(),            // plan / meals week anchor
  planView: 'week',
  habitsEnd: L.isoDate(new Date()),
  moneyMonth: L.monthKey(new Date()),
  moneyTab: 'overview',
  goalId: null,
  tripId: null,
  yearArea: null,
  challengeFilter: 'all',
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.version === L.STATE_VERSION) { log('loaded state', Object.keys(parsed)); return parsed; }
      log('ignoring state with version', parsed && parsed.version);
    }
  } catch (e) { log('load failed', e); }
  const hot = window.claude?.hot?.data;
  if (hot && hot.version === L.STATE_VERSION) return hot;
  return seedState(new Date());
}
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { log('save failed', e); toast('Could not save on this device'); }
  log('saved');
}
try { window.claude?.hot?.snapshot?.(() => state); } catch { /* not hosted on claude.ai */ }

const today = () => L.isoDate(new Date());
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const byId = (list, id) => list.find(x => x.id === id);
const fmtTime = t => t || '';
const cur = () => state.money.currency || '$';
const $money = n => L.money(n, cur());

// ---------- Navigation ----------
const NAV = [
  { group: null, items: [['home', '⌂', 'Home']] },
  { group: 'Productivity', items: [['plan', '▦', 'Plan'], ['habits', '↻', 'Habits']] },
  { group: 'Vision', items: [['year', '◎', 'Your year'], ['goals', '⚑', 'Goals']] },
  { group: 'Self-care', items: [['challenges', '☷', 'Challenges'], ['meals', '☕', 'Meals']] },
  { group: 'Lifestyle', items: [['money', '▭', 'Money'], ['travel', '✈', 'Travel']] },
];
const ROUTES = ['home', 'plan', 'habits', 'year', 'goals', 'challenges', 'meals', 'money', 'travel', 'settings'];

function routeFromHash() {
  const h = (location.hash || '').replace('#', '');
  return ROUTES.includes(h) ? h : 'home';
}
function go(route) {
  ui.route = route;
  if (location.hash !== '#' + route) { try { location.hash = route; } catch { /* ignore */ } }
  render();
  document.getElementById('main').scrollTop = 0;
}
window.addEventListener('hashchange', () => { const r = routeFromHash(); if (r !== ui.route) { ui.route = r; render(); } });

// ---------- Rendering ----------
function render() {
  log('render', ui.route);
  renderSide();
  const main = document.getElementById('main');
  const page = PAGES[ui.route] || PAGES.home;
  main.innerHTML = `
    <div class="topbar">
      <form class="capture" data-form="capture"><span>✎</span><input id="capture-input" placeholder="Catch a thought - sort it later" autocomplete="off"></form>
      ${state.inbox.length ? `<button class="btn ghost small" data-act="go" data-route="home">Inbox ${state.inbox.length}</button>` : ''}
    </div>
    ${page()}`;
}
function renderSide() {
  const now = new Date();
  const side = document.getElementById('side');
  side.innerHTML = `
    <div class="brand"><span class="logo">⌂</span><span>Home Hub</span></div>
    ${NAV.map(g => `${g.group ? `<div class="group">${g.group}</div>` : ''}${g.items.map(([r, ico, label]) => `<button class="nav ${ui.route === r ? 'active' : ''}" data-act="go" data-route="${r}"><span class="ico">${ico}</span>${label}</button>`).join('')}`).join('')}
    <div class="spacer"></div>
    <div class="clock"><div class="time" id="side-time">${clockText(now)}</div><div class="date">${now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</div></div>
    <button class="nav ${ui.route === 'settings' ? 'active' : ''}" data-act="go" data-route="settings"><span class="ico">⚙</span>Settings</button>`;
}
const clockText = d => d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

function pageHead(title, sub, actions = '') {
  return `<div class="page-head"><div><h1>${title}</h1><p>${sub}</p></div><div>${actions}</div></div>`;
}
function bar(p, over = false) { return `<div class="bar ${over ? 'over' : ''}"><i style="width:${L.clamp(p, 0, 100)}%"></i></div>`; }
function check(on, act, data) { return `<button class="check ${on ? 'on' : ''}" data-act="${act}" ${data} aria-label="${on ? 'Done' : 'Not done'}">✓</button>`; }
const KIND_COLOR = { event: 'blue', task: 'sand', meal: 'green', bill: 'yellow', fun: 'rose' };

const PAGES = {
  // ----- Home -----
  home() {
    const t = today();
    const now = new Date();
    const hour = now.getHours();
    const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    const items = L.itemsOn(state.plan, t);
    const dinner = L.mealFor(state.meals, t, 'dinner');
    const ms = L.monthSummary(state.money, L.monthKey(now));
    const billsSoon = state.money.bills.filter(b => !b.paid && L.daysUntil(b.due, now) <= 10).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 4);
    const activeCh = state.challenges.filter(c => L.challengeProgress(c, t).active);
    const groceries = L.groceryProgress(state.grocery);
    const nextTrip = [...state.trips].filter(x => x.end >= t).sort((a, b) => a.start.localeCompare(b.start))[0];
    return `
      <div class="home-hero">
        <div class="card"><div class="greet">${greet},<br>${esc(state.settings.name || 'home')}.</div>
          <p class="muted" style="margin:10px 0 0">${items.filter(i => !i.done).length} things on today · ${state.habits.filter(h => h.days.includes(t)).length} of ${state.habits.length} habits ticked${dinner ? ` · ${esc(dinner.title)} tonight` : ''}</p></div>
        <div class="card"><div class="label">Left to spend</div><div class="big" style="margin-top:8px">${$money(ms.left)}</div><div class="muted" style="margin-top:6px">${L.monthLabel(L.monthKey(now))} · ${$money(ms.billsLeft)} in bills still to pay</div></div>
        <div class="card">${nextTrip ? `<div class="label">Next trip</div><div class="big" style="margin-top:8px">${Math.max(0, L.daysUntil(nextTrip.start, now))}</div><div class="muted" style="margin-top:6px">days to ${esc(nextTrip.name)} ${nextTrip.emoji || ''}</div>` : `<div class="label">Grocery list</div><div class="big" style="margin-top:8px">${groceries.total - groceries.got}</div><div class="muted" style="margin-top:6px">still to buy</div>`}</div>
      </div>
      <div class="home-grid">
        <div class="card">
          <div class="row between"><div class="label">Today</div><button class="btn ghost small" data-act="add-plan" data-date="${t}">+ Add</button></div>
          <div class="stack" style="margin-top:12px">${items.length ? items.map(planTile).join('') : '<div class="empty">Nothing planned. Enjoy it, or add something.</div>'}</div>
          ${state.inbox.length ? `<div class="label" style="margin-top:20px">Inbox · sort it</div><div class="stack" style="margin-top:10px">${state.inbox.map(i => `<div class="tile"><span class="title">${esc(i.text)}</span><button class="btn ghost small" data-act="inbox-plan" data-id="${i.id}">Plan it</button><button class="icon-btn" data-act="inbox-drop" data-id="${i.id}">✕</button></div>`).join('')}</div>` : ''}
        </div>
        <div class="stack">
          <div class="card"><div class="label">Habits today</div><div class="habit-quick" style="margin-top:12px">${state.habits.length ? state.habits.map(h => `<button class="${h.days.includes(t) ? 'on' : ''}" data-act="habit-toggle" data-id="${h.id}" data-date="${t}"><span class="emoji">${h.emoji || '✓'}</span><span style="flex:1">${esc(h.name)}</span><span class="muted">${L.habitStreak(h, t)}🔥</span></button>`).join('') : '<div class="empty">No habits yet</div>'}</div></div>
          ${activeCh.length ? `<div class="card"><div class="label">Challenges today</div><div class="stack" style="margin-top:12px">${activeCh.map(c => `<div class="tile ${c.done.includes(t) ? 'done' : ''}">${check(c.done.includes(t), 'ch-toggle', `data-id="${c.id}" data-date="${t}"`)}<div class="title"><div>${esc(L.challengeTaskFor(c, t))}</div><div class="sub muted">${esc(c.name)}</div></div></div>`).join('')}</div></div>` : ''}
        </div>
        <div class="stack">
          <div class="card"><div class="row between"><div class="label">Tonight</div><button class="btn ghost small" data-act="go" data-route="meals">Meals</button></div>
            ${dinner ? `<div style="margin-top:12px;font-family:var(--serif);font-size:26px">${esc(dinner.title)}</div><div class="muted">Dinner${dinner.note ? ` · ${esc(dinner.note)}` : ''}</div>` : '<div class="empty" style="margin-top:12px">No dinner planned yet</div>'}
            <div class="row between" style="margin-top:14px"><span class="muted">Grocery list</span><span class="chip sand">${groceries.got} of ${groceries.total}</span></div>${bar(groceries.pct)}</div>
          <div class="card"><div class="row between"><div class="label">Bills coming up</div><button class="btn ghost small" data-act="go" data-route="money">Money</button></div>
            <div class="list" style="margin-top:6px">${billsSoon.length ? billsSoon.map(b => `<div class="item">${check(false, 'bill-toggle', `data-id="${b.id}"`)}<span class="emoji">${b.emoji || '🧾'}</span><div class="grow"><div>${esc(b.name)}</div><div class="sub">${L.relativeDays(L.daysUntil(b.due, now))}</div></div><b>${$money(b.amount)}</b></div>`).join('') : '<div class="empty">Nothing due in the next 10 days</div>'}</div></div>
          <div class="card"><div class="row between"><div class="label">Goals</div><button class="btn ghost small" data-act="go" data-route="goals">All</button></div>
            <div class="stack" style="margin-top:12px">${state.goals.slice(0, 3).map(g => { const p = L.goalProgress(g); return `<button class="tile" data-act="open-goal" data-id="${g.id}"><span class="emoji">${g.emoji || '⚑'}</span><div class="title"><div class="row between"><span>${esc(g.title)}</span><span class="muted">${p.pct}%</span></div>${bar(p.pct)}</div></button>`; }).join('') || '<div class="empty">No goals yet</div>'}</div></div>
        </div>
      </div>`;
  },

  // ----- Plan -----
  plan() {
    const t = today();
    const days = L.weekDays(ui.anchor);
    const head = pageHead('Plan', 'Everything for the week in one place. Tap a day to add to it.', `<button class="btn" data-act="add-plan" data-date="${ui.planView === 'day' ? L.isoDate(ui.anchor) : t}">+ Add</button>`);
    const tools = `<div class="toolbar"><div class="nav-range"><button data-act="plan-shift" data-n="-1">‹</button><span>${ui.planView === 'day' ? ui.anchor.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }) : L.weekLabel(ui.anchor)}</span><button data-act="plan-shift" data-n="1">›</button><button class="btn ghost small" data-act="plan-today">Today</button></div>
      <div class="seg"><button class="${ui.planView === 'day' ? 'on' : ''}" data-act="plan-view" data-v="day">Day</button><button class="${ui.planView === 'week' ? 'on' : ''}" data-act="plan-view" data-v="week">Week</button></div></div>`;
    if (ui.planView === 'day') {
      const iso = L.isoDate(ui.anchor);
      const items = L.itemsOn(state.plan, iso);
      const meals = L.MEAL_SLOTS.map(s => [s, L.mealFor(state.meals, iso, s)]);
      return head + tools + `<div class="day-view"><div class="card"><div class="stack">${items.length ? items.map(planTile).join('') : '<div class="empty">Nothing on this day yet</div>'}<button class="add-link" data-act="add-plan" data-date="${iso}">+ Add</button></div></div>
        <div class="card"><div class="label">Meals</div><div class="stack" style="margin-top:12px">${meals.map(([s, m]) => `<button class="tile ${m ? 'green' : ''}" data-act="edit-meal" data-date="${iso}" data-slot="${s}"><div class="title"><div class="sub muted" style="text-transform:capitalize">${s}</div><div>${m ? esc(m.title) : '<span class="faint">Add…</span>'}</div></div></button>`).join('')}</div></div></div>`;
    }
    return head + tools + `<div class="week">${days.map(d => {
      const iso = L.isoDate(d);
      const items = L.itemsOn(state.plan, iso);
      const dinner = L.mealFor(state.meals, iso, 'dinner');
      return `<div class="day ${iso === t ? 'today' : ''}"><div class="day-head"><span class="wd">${L.WEEKDAYS[(d.getDay() + 6) % 7]}</span><span class="num">${d.getDate()}</span></div>
        ${items.map(planTile).join('')}
        ${dinner ? `<button class="tile green" data-act="edit-meal" data-date="${iso}" data-slot="dinner"><span>🍲</span><span class="title">${esc(dinner.title)}</span></button>` : ''}
        <button class="add-link" data-act="add-plan" data-date="${iso}">+ Add</button></div>`; }).join('')}</div>`;
  },

  // ----- Habits -----
  habits() {
    const t = today();
    const window = L.dateWindow(ui.habitsEnd, 30);
    const first = L.fromIso(window[0]); const last = L.fromIso(window[29]);
    const label = `${first.getDate()} ${L.MONTHS[first.getMonth()]} - ${last.getDate()} ${L.MONTHS[last.getMonth()]}`;
    return pageHead('Habits', 'Tap a day when you did it. A missed day is just a gap.', `<button class="btn" data-act="edit-habit">+ Add a habit</button>`) +
      `<div class="toolbar"><div class="nav-range"><button data-act="habits-shift" data-n="-30">‹</button><span>${label}</span><button data-act="habits-shift" data-n="30">›</button></div></div>
      <div class="card habit-grid">${state.habits.length ? `<table><thead><tr><th></th>${window.map(d => `<th class="${d === t ? 'today' : ''}">${L.fromIso(d).getDate()}</th>`).join('')}<th></th></tr></thead><tbody>
        ${state.habits.map(h => `<tr><td class="name"><button data-act="edit-habit" data-id="${h.id}">${h.emoji || ''} ${esc(h.name)}</button></td>${window.map(d => `<td class="cell"><button class="${h.days.includes(d) ? 'on' : ''}" data-act="habit-toggle" data-id="${h.id}" data-date="${d}" aria-label="${d}"></button></td>`).join('')}<td class="count">${L.habitCount(h, ui.habitsEnd, 30)} days</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Add your first habit to start the grid.</div>'}</div>
      ${state.habits.length ? `<div class="label" style="margin:22px 0 10px">How it's going</div><div class="grid cols-4">${state.habits.map(h => { const weeks = [5, 4, 3, 2, 1, 0].map(w => L.habitCount(h, L.isoDate(L.addDays(L.fromIso(t), -7 * w)), 7)); return `<div class="card habit-card"><div class="row"><span class="emoji">${h.emoji || '✓'}</span><h3 style="font-size:18px">${esc(h.name)}</h3></div><div style="margin-top:10px"><span class="chip">${esc(h.cadence || 'Every day')}</span> <span class="chip sand">${L.habitStreak(h, t)} day streak</span></div><p class="muted" style="margin:10px 0 0">${esc(h.why || '')}</p><div class="mini">${weeks.map(n => n ? `<i style="height:${Math.max(8, n / 7 * 100)}%"></i>` : '<i class="off"></i>').join('')}</div><div class="row between faint" style="font-size:11px;margin-top:4px"><span>6 weeks ago</span><span>this week</span></div></div>`; }).join('')}</div>` : ''}`;
  },

  // ----- Goals -----
  goals() {
    const sel = byId(state.goals, ui.goalId) || state.goals[0];
    const detail = sel ? goalDetail(sel) : '';
    return pageHead('Goals', 'Three to five is plenty. Small steps count.', `<button class="btn" data-act="edit-goal">+ Add a goal</button>`) +
      (state.goals.length ? `<div class="card" style="margin-bottom:16px"><div class="pill-row">${state.goals.map(g => `<button class="pill ${sel && g.id === sel.id ? 'on' : ''}" data-act="open-goal" data-id="${g.id}">${esc(g.title)}</button>`).join('')}</div>${detail}</div>` : '<div class="empty">No goals yet. Add one to see it here.</div>') +
      `<div class="grid cols-4">${state.goals.map(g => { const p = L.goalProgress(g); return `<button class="card goal-card" data-act="open-goal" data-id="${g.id}"><div class="cover" style="background:var(--tag-${['blue', 'yellow', 'green', 'rose', 'sand'][g.title.length % 5]})">${g.emoji || '⚑'}</div><h3>${esc(g.title)}</h3><div class="pill-row"><span class="chip outline">${esc(g.area || 'Life')}</span><span class="chip">By ${esc(g.by || 'someday')}</span></div><p class="muted" style="margin:0">${esc(g.note || '')}</p><div class="row between"><div style="flex:1">${bar(p.pct)}</div><b>${p.pct}%</b></div><div class="muted">${p.label}</div></button>`; }).join('')}</div>`;
  },

  // ----- Challenges -----
  challenges() {
    const t = today();
    const list = ui.challengeFilter === 'all' ? state.challenges : state.challenges.filter(c => c.id === ui.challengeFilter);
    const active = state.challenges.filter(c => L.challengeProgress(c, t).active);
    return pageHead('Challenges', 'A little something every day, for a week or a month.', `<button class="btn" data-act="edit-challenge">+ New challenge</button>`) +
      `<div class="toolbar"><div class="seg"><button class="${ui.challengeFilter === 'all' ? 'on' : ''}" data-act="ch-filter" data-id="all">All</button>${state.challenges.map(c => `<button class="${ui.challengeFilter === c.id ? 'on' : ''}" data-act="ch-filter" data-id="${c.id}">${esc(c.name)}</button>`).join('')}</div></div>
      <div class="grid cols-3" style="margin-bottom:16px"><div class="card"><div class="row between"><span class="label">Today</span><span class="muted">${new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</span></div><div class="stack" style="margin-top:12px">${active.length ? active.map(c => `<div class="tile ${c.done.includes(t) ? 'done' : ''}">${check(c.done.includes(t), 'ch-toggle', `data-id="${c.id}" data-date="${t}"`)}<div class="title"><div>${esc(L.challengeTaskFor(c, t))}</div><div class="sub muted">${esc(c.name)}</div></div></div>`).join('') : '<div class="empty">No challenge running today</div>'}</div></div>
      ${list.map(c => { const p = L.challengeProgress(c, t); const week = L.weekDays(new Date()).map(d => L.isoDate(d)); const days = L.challengeDays(c); return `<div class="card"><div class="row between"><button class="label" data-act="edit-challenge" data-id="${c.id}" style="text-align:left">${esc(c.name)} ✎</button><span class="muted">${p.done} of ${p.total} days</span></div>
        <div class="ch-days" style="margin:14px 0 10px">${week.map((d, i) => { const inRange = days.includes(d); const on = c.done.includes(d); const future = d > t; return `<button class="${!inRange ? 'future' : on ? '' : future ? 'future' : 'off'}" data-act="ch-toggle" data-id="${c.id}" data-date="${d}" ${!inRange ? 'disabled' : ''}><span>${L.WEEKDAYS[i][0]}</span><b>${on ? '1/1' : '0/1'}</b></button>`; }).join('')}</div>${bar(p.pct)}<div class="muted" style="margin-top:8px">${L.fromIso(c.start).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} → ${L.fromIso(days[days.length - 1]).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}${p.active ? '' : (t < c.start ? ' · starts soon' : ' · finished')}</div></div>`; }).join('')}</div>
      ${list.length ? `<div class="card"><div class="label">Every day of the challenge</div><div class="grid cols-4" style="margin-top:12px">${list.flatMap(c => L.challengeDays(c).filter(d => d <= t || L.daysUntil(d, new Date()) <= 6).map(d => `<div class="tile ${c.done.includes(d) ? 'done' : ''} ${d === t ? 'blue' : ''}">${check(c.done.includes(d), 'ch-toggle', `data-id="${c.id}" data-date="${d}"`)}<div class="title"><div class="sub muted">${L.fromIso(d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} · ${esc(c.name)}</div><div>${esc(L.challengeTaskFor(c, d))}</div></div></div>`)).join('')}</div></div>` : ''}`;
  },

  // ----- Meals -----
  meals() {
    const t = today();
    const days = L.weekDays(ui.anchor);
    const dinner = L.mealFor(state.meals, t, 'dinner');
    const gp = L.groceryProgress(state.grocery);
    return pageHead('Meals', 'Plan a few meals - the grocery list writes itself.', `<button class="btn" data-act="add-grocery">+ Grocery item</button>`) +
      `<div class="toolbar"><div class="nav-range"><button data-act="plan-shift" data-n="-1">‹</button><span>${L.weekLabel(ui.anchor)}</span><button data-act="plan-shift" data-n="1">›</button><button class="btn ghost small" data-act="plan-today">This week</button></div></div>
      <div class="card"><div class="meal-grid"><div></div>${days.map(d => `<div class="mhead ${L.isoDate(d) === t ? 'today' : ''}">${L.WEEKDAYS[(d.getDay() + 6) % 7]}<b>${d.getDate()}</b></div>`).join('')}
        ${L.MEAL_SLOTS.map(slot => `<div class="slot">${slot}</div>${days.map(d => { const iso = L.isoDate(d); const m = L.mealFor(state.meals, iso, slot); const color = m ? ['blue', 'yellow', 'green', 'sand', 'taupe', 'rose'][m.title.length % 6] : ''; return m ? `<button class="tile ${color}" data-act="edit-meal" data-date="${iso}" data-slot="${slot}"><span class="title">${esc(m.title)}</span>${m.note ? `<span class="chip sand">${esc(m.note)}</span>` : ''}</button>` : `<button class="tile empty-slot" data-act="edit-meal" data-date="${iso}" data-slot="${slot}">+</button>`; }).join('')}`).join('')}</div></div>
      <div class="grid" style="grid-template-columns:1fr 2fr;margin-top:16px">
        <div class="card"><div class="row between"><span class="label">Tonight</span><span class="muted">${new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' })}</span></div>${dinner ? `<div style="font-family:var(--serif);font-size:30px;margin-top:12px">${esc(dinner.title)}</div><div class="muted">Dinner${dinner.note ? ` · ${esc(dinner.note)}` : ''}</div>` : '<div class="empty" style="margin-top:12px">Nothing planned. Tap a dinner slot above.</div>'}</div>
        <div class="card"><div class="row between"><span class="label">Grocery list</span><span class="row"><span style="width:120px">${bar(gp.pct)}</span><span class="muted">${gp.got} of ${gp.total}</span></span></div>
          <div class="grid cols-2" style="gap:0 24px;margin-top:6px">${state.grocery.map(g => `<div class="list"><div class="item ${g.got ? 'done' : ''}">${check(g.got, 'grocery-toggle', `data-id="${g.id}"`)}<span class="emoji">${g.emoji || '🛒'}</span><div class="grow"><span class="title">${esc(g.name)}</span></div><span class="muted">${esc(g.qty || '')}</span><button class="icon-btn" data-act="grocery-drop" data-id="${g.id}">✕</button></div></div>`).join('') || '<div class="empty">List is empty</div>'}</div>
          <div class="row" style="margin-top:10px"><button class="add-link" data-act="add-grocery">+ Add item</button>${gp.got ? `<button class="btn ghost small" data-act="grocery-clear-got">Clear bought</button>` : ''}</div></div></div>`;
  },

  // ----- Money -----
  money() {
    const key = ui.moneyMonth;
    const t = today();
    const ms = L.monthSummary(state.money, key);
    const cats = L.categorySpend(state.money, key);
    const safe = L.safeToSpendToday(ms.left, t, key);
    const months = L.spendByMonth(state.money, key, 6);
    const maxSpend = Math.max(1, ...months.map(m => m.spent));
    const incomes = state.money.income.filter(i => i.month === key);
    const bills = state.money.bills.filter(b => b.month === key).sort((a, b) => a.due.localeCompare(b.due));
    const spending = state.money.spending.filter(s => s.month === key).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const dim = L.daysInMonth(key); const dayOfMonth = L.monthKey(new Date()) === key ? new Date().getDate() : dim;
    const budgetTotal = state.money.categories.reduce((a, c) => a + c.budget, 0);
    const budgetSpent = Object.values(cats).reduce((a, c) => a + c.spent, 0);
    const head = pageHead('Money', "What came in, what went out, what's left.", `<button class="btn" data-act="add-spending">+ Add spending</button>`);
    const tools = `<div class="toolbar"><div class="nav-range"><button data-act="money-shift" data-n="-1">‹</button><span>${L.monthLabel(key)}</span><button data-act="money-shift" data-n="1">›</button></div><div class="seg"><button class="${ui.moneyTab === 'overview' ? 'on' : ''}" data-act="money-tab" data-v="overview">Overview</button><button class="${ui.moneyTab === 'spending' ? 'on' : ''}" data-act="money-tab" data-v="spending">Spending</button></div></div>`;
    if (ui.moneyTab === 'spending') {
      return head + tools + `<div class="card"><div class="row between"><span class="label">Spending · ${L.monthLabel(key)}</span><b>${$money(ms.spent)}</b></div><div class="list" style="margin-top:6px">${spending.map(s => { const c = byId(state.money.categories, s.category); return `<button class="item" data-act="edit-spending" data-id="${s.id}" style="width:100%;text-align:left"><span class="emoji">${c?.emoji || '🧾'}</span><div class="grow"><div>${esc(s.what || c?.name || 'Spending')}</div><div class="sub">${c?.name || ''}${s.date ? ` · ${L.fromIso(s.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : ''}</div></div><b>${$money(s.amount)}</b></button>`; }).join('') || '<div class="empty">Nothing logged this month</div>'}</div></div>`;
    }
    return head + tools + `<div class="money-grid">
      <div class="card"><div class="grid cols-2"><div><div class="row between"><span class="label">Left to spend</span><span class="serif muted" style="font-size:20px">${ms.left >= 0 ? "You're doing fine" : 'Over this month'}</span></div><div class="big" style="margin-top:10px">${$money(ms.left)}</div><div class="muted" style="margin-top:4px">of the ${$money(ms.incomeTotal)} that came in this month</div>
          <div class="grid cols-2" style="margin-top:22px"><div><div style="font-size:22px">${$money(ms.spent)}</div><div class="muted">Spent so far</div></div><div><div style="font-size:22px">${$money(ms.billsLeft)}</div><div class="muted">Bills still to pay</div></div></div>
          <div class="ticks" style="margin-top:22px">${Array.from({ length: dim }, (_, i) => `<i class="${i < dayOfMonth ? 'on' : ''}"></i>`).join('')}</div><div class="row between muted" style="margin-top:8px"><span>${dim - dayOfMonth} days to go</span><span>${safe === null ? '' : `Safe to spend today: <b>${$money(safe)}</b>`}</span></div></div>
        <div><div class="label">Spent each month</div><div class="spend-bars" style="margin-top:14px">${months.map(m => `<div class="col ${m.key === key ? 'now' : ''}"><i style="height:${Math.max(4, m.spent / maxSpend * 100)}%"></i><b>${$money(Math.round(m.spent))}</b><small>${L.monthLabel(m.key).slice(0, 3).toUpperCase()}</small></div>`).join('')}</div></div></div></div>
      <div class="card"><div class="row between"><span class="label">Money in</span><button class="icon-btn" data-act="edit-income">+</button></div><div class="big" style="margin-top:10px">${$money(ms.incomeTotal)}</div><div class="muted">of about ${$money(ms.incomeExpected)} this month</div>
        <div class="list" style="margin-top:10px">${incomes.map(i => `<div class="item">${check(i.received, 'income-toggle', `data-id="${i.id}"`)}<span class="emoji">${i.emoji || '💼'}</span><button class="grow" data-act="edit-income" data-id="${i.id}" style="text-align:left"><div>${esc(i.name)}</div><div class="sub">${esc(i.note || '')}</div></button><span class="chip ${i.received ? 'green' : 'sand'}">${i.received ? 'Received' : 'Expected'}</span><b>+${$money(i.amount)}</b></div>`).join('') || '<div class="empty">Add what comes in</div>'}</div></div>
      <div class="card"><div class="row between"><span class="label">Budget</span><span class="row"><span class="muted">${$money(budgetTotal - budgetSpent)} left of ${$money(budgetTotal)}</span><button class="icon-btn" data-act="edit-category">+</button></span></div>
        <div class="grid cols-2" style="gap:0 24px">${state.money.categories.map(c => { const s = cats[c.id] || { budget: c.budget, spent: 0 }; const left = s.budget - s.spent; return `<button class="cat-row" data-act="edit-category" data-id="${c.id}" style="text-align:left"><span class="emoji">${c.emoji || '•'}</span><span>${esc(c.name)}</span><span class="chip ${left < 0 ? 'rose' : 'green'}">${left < 0 ? `${$money(-left)} over` : `${$money(left)} left`}</span>${bar(L.pct(s.spent, s.budget), left < 0)}</button>`; }).join('')}</div></div>
      <div class="card"><div class="row between"><span class="label">Bills</span><span class="row"><span class="muted">${$money(ms.billsLeft)} to pay</span><button class="icon-btn" data-act="edit-bill">+</button></span></div>
        <div class="list">${bills.map(b => `<div class="item ${b.paid ? 'done' : ''}">${check(b.paid, 'bill-toggle', `data-id="${b.id}"`)}<span class="emoji">${b.emoji || '🧾'}</span><button class="grow" data-act="edit-bill" data-id="${b.id}" style="text-align:left"><div class="title">${esc(b.name)}</div></button><span class="chip ${b.paid ? 'green' : L.daysUntil(b.due, new Date()) < 0 ? 'rose' : 'sand'}">${b.paid ? 'Paid' : L.relativeDays(L.daysUntil(b.due, new Date()))}</span><b>${$money(b.amount)}</b></div>`).join('') || '<div class="empty">No bills this month</div>'}</div></div></div>`;
  },

  // ----- Travel -----
  travel() {
    const t = today();
    const trips = [...state.trips].sort((a, b) => a.start.localeCompare(b.start));
    const trip = byId(state.trips, ui.tripId) || trips.find(x => x.end >= t) || trips[0];
    const head = pageHead('Travel', "Your trips, the places you'd love to go, and where you've been.", `<button class="btn" data-act="edit-trip">+ Add a trip</button>`);
    if (!trip) return head + '<div class="empty">No trips yet. Add one and count the days.</div>';
    const s = L.tripSummary(trip, t);
    const cats = L.tripCategorySpend(trip);
    const fmt = iso => L.fromIso(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'long' });
    return head + `<div class="toolbar"><div class="seg">${trips.map(x => `<button class="${x.id === trip.id ? 'on' : ''}" data-act="open-trip" data-id="${x.id}">${esc(x.name)}</button>`).join('')}</div><button class="btn ghost small" data-act="edit-trip" data-id="${trip.id}">Edit trip</button></div>
      <div class="grid cols-2"><div class="trip-hero"><div><div class="label" style="color:#b5a79a">${s.days > 0 ? 'Upcoming' : s.days <= 0 && t <= trip.end ? 'Happening now' : 'Past trip'}</div><div class="serif" style="font-size:40px;margin-top:10px">${trip.emoji || ''} ${esc(trip.name)}</div><div style="opacity:0.85">${esc(trip.country || '')} · ${fmt(trip.start)} - ${fmt(trip.end)} · ${s.nights} nights</div>
          <div class="grid cols-2" style="margin-top:16px"><div class="box"><div class="label" style="color:#b5a79a">Out</div><div style="font-size:26px">${esc(trip.out?.time || '—')}</div><div style="opacity:0.8">✈ ${fmt(trip.start)}${trip.out?.ref ? ` · ${esc(trip.out.ref)}` : ''}</div></div><div class="box"><div class="label" style="color:#b5a79a">Home</div><div style="font-size:26px">${esc(trip.home?.time || '—')}</div><div style="opacity:0.8">✈ ${fmt(trip.end)}${trip.home?.ref ? ` · ${esc(trip.home.ref)}` : ''}</div></div></div>
          ${trip.stay ? `<div style="margin-top:14px">🛏️ ${esc(trip.stay)}</div>` : ''}<div style="margin-top:8px">🧾 ${$money(trip.budget || 0)} budget · ${$money(s.spent)} spent so far</div></div>
          <div style="border-left:1px dashed rgba(255,255,255,0.3);padding-left:20px"><div class="big">${Math.max(0, s.days)}</div><div style="opacity:0.8;margin-top:6px">${s.days > 0 ? 'days to go' : t <= trip.end ? 'days in' : 'days ago'}</div></div></div>
        <div class="card"><div class="row between"><span class="label">Budget</span><span class="muted">${$money(s.spent)} spent of ${$money(trip.budget || 0)}</span></div><div class="big" style="margin-top:10px">${$money(s.left)}</div><div class="muted">left of the ${$money(trip.budget || 0)} you planned</div>
          <div class="ticks" style="margin-top:16px">${Array.from({ length: 36 }, (_, i) => `<i class="${i < Math.round(L.pct(s.spent, trip.budget) / 100 * 36) ? 'on' : ''}"></i>`).join('')}</div>
          <div class="grid cols-2" style="gap:0 24px;margin-top:8px">${(trip.categories || []).map(c => { const x = cats[c.id] || { budget: c.budget, spent: 0 }; const left = x.budget - x.spent; return `<div class="cat-row"><span class="emoji">${c.emoji || '•'}</span><span>${esc(c.name)}</span><span class="chip ${left < 0 ? 'rose' : 'green'}">${left < 0 ? `${$money(-left)} over` : `${$money(left)} left`}</span>${bar(L.pct(x.spent, x.budget), left < 0)}</div>`; }).join('')}</div></div></div>
      <div class="grid cols-3" style="margin-top:16px">
        <div class="card"><div class="row between"><span class="label">Spending</span><span class="row"><span class="muted">${$money(s.spent)} so far</span><button class="icon-btn" data-act="trip-add-spend" data-id="${trip.id}">+</button></span></div><div class="list">${(trip.spending || []).map(x => { const c = byId(trip.categories || [], x.category); return `<div class="item"><span class="emoji">${c?.emoji || '🧾'}</span><div class="grow"><div>${esc(x.what)}</div><div class="sub">${c?.name || ''}</div></div><b>${$money(x.amount)}</b><button class="icon-btn" data-act="trip-drop-spend" data-id="${trip.id}" data-sid="${x.id}">✕</button></div>`; }).join('') || '<div class="empty">Nothing spent yet</div>'}</div></div>
        <div class="card"><div class="row between"><span class="label">To do</span><span class="muted">${s.todo} to do</span></div><div class="list">${(trip.todo || []).map(x => `<div class="item ${x.done ? 'done' : ''}">${check(x.done, 'trip-todo-toggle', `data-id="${trip.id}" data-sid="${x.id}"`)}<div class="grow"><span class="title">${esc(x.text)}</span></div><button class="icon-btn" data-act="trip-todo-drop" data-id="${trip.id}" data-sid="${x.id}">✕</button></div>`).join('')}</div><form class="row" data-form="trip-todo" data-id="${trip.id}" style="margin-top:8px"><input class="field-inline" name="text" placeholder="+ Add a task" style="flex:1;background:var(--card-2);border:1px solid var(--line);border-radius:10px;padding:10px 12px"></form></div>
        <div class="card"><div class="row between"><span class="label">Packing</span><span class="muted">${s.packed} of ${s.packTotal} packed</span></div>${bar(L.pct(s.packed, s.packTotal))}<div class="list" style="margin-top:6px">${(trip.packing || []).map(x => `<div class="item ${x.packed ? 'done' : ''}">${check(x.packed, 'trip-pack-toggle', `data-id="${trip.id}" data-sid="${x.id}"`)}<div class="grow"><span class="title">${esc(x.text)}</span></div><button class="icon-btn" data-act="trip-pack-drop" data-id="${trip.id}" data-sid="${x.id}">✕</button></div>`).join('')}</div><form class="row" data-form="trip-pack" data-id="${trip.id}" style="margin-top:8px"><input name="text" placeholder="+ Add to pack" style="flex:1;background:var(--card-2);border:1px solid var(--line);border-radius:10px;padding:10px 12px"></form></div></div>`;
  },

  // ----- Year -----
  year() {
    const areas = state.year.areas;
    const sel = byId(areas, ui.yearArea) || areas[0];
    const n = areas.length; const cx = 240, cy = 240, R = 150, r0 = 34; const step = 360 / n;
    const wedges = areas.map((a, i) => { const a0 = i * step + 1.5, a1 = (i + 1) * step - 1.5; const r = r0 + (R - r0) * ((a.rating + 1) / 5); const rw = R + 10 + 12 * (a.weight - 1); const lab = (i + 0.5) * step; const rad = ((lab - 90) * Math.PI) / 180; const lx = cx + (R + 48) * Math.cos(rad), ly = cy + (R + 48) * Math.sin(rad); return `<path class="area ${a.id === sel.id ? 'sel' : ''}" d="${L.wedgePath(cx, cy, r0, r, a0, a1)}" data-act="year-area" data-id="${a.id}"/><path class="ring" d="${L.wedgePath(cx, cy, rw, rw, a0, a1).split('L')[0]}"/><text x="${lx}" y="${ly}" text-anchor="middle" data-act="year-area" data-id="${a.id}">${a.emoji}${a.focus ? ' 📌' : ''}</text><text x="${lx}" y="${ly + 18}" text-anchor="middle" data-act="year-area" data-id="${a.id}">${esc(a.name)}</text>`; }).join('');
    return pageHead('Your year', 'Rate how each area of life is going, and pick what matters most this year.', `<div class="row"><span class="muted">Word of the year</span><button class="btn ghost" data-act="year-word">${esc(state.year.word || 'Pick one')}</button></div>`) +
      `<div class="year-grid"><div class="card"><div class="label">Life wheel</div><svg class="wheel" viewBox="0 0 480 480"><circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="var(--line)"/><circle cx="${cx}" cy="${cy}" r="${(R + r0) / 2}" fill="none" stroke="var(--line)"/>${wedges}</svg><div class="row muted" style="justify-content:center;gap:20px;font-size:13px"><span>▇ How it is now</span><span>- - How much it matters</span><span>📌 Focus this year</span></div></div>
      <div class="card"><div class="year-area-btns" style="margin-bottom:14px">${areas.map(a => `<button class="pill ${a.id === sel.id ? 'on' : ''}" data-act="year-area" data-id="${a.id}">${a.emoji} ${esc(a.name)}</button>`).join('')}</div>
        <div class="row between"><h2 class="serif" style="font-size:36px">${sel.emoji} ${esc(sel.name)}</h2><button class="btn ghost small ${sel.focus ? 'on' : ''}" data-act="year-focus" data-id="${sel.id}">${sel.focus ? '📌 Focus this year' : 'Make it a focus'}</button></div>
        <button class="add-link" data-act="year-want" data-id="${sel.id}" style="font-size:17px;padding-left:0">${sel.want ? esc(sel.want) : '<span class="faint">What would make this great? Tap to write it.</span>'}</button>
        <div class="label" style="margin:16px 0 8px">How is it right now?</div><div class="rating">${L.WHEEL_RATINGS.map((r, i) => `<button class="${sel.rating === i ? 'on' : ''}" data-act="year-rate" data-id="${sel.id}" data-v="${i}">${['☹', '😐', '🙂', '😊', '😄'][i]}<div>${r}</div></button>`).join('')}</div>
        <div class="label" style="margin:16px 0 8px">How much does it matter this year?</div><div class="rating">${L.WHEEL_WEIGHTS.map((w, i) => `<button class="${sel.weight === i + 1 ? 'on' : ''}" data-act="year-weight" data-id="${sel.id}" data-v="${i + 1}">${w}</button>`).join('')}</div>
        <div class="label" style="margin:16px 0 8px">What isn't working?</div><button class="tile" data-act="year-blocker" data-id="${sel.id}" style="min-height:80px;align-items:flex-start">${sel.blocker ? esc(sel.blocker) : '<span class="faint">Tap to note it</span>'}</button></div></div>`;
  },

  // ----- Settings -----
  settings() {
    const s = state.settings;
    const size = (() => { try { return Math.round((localStorage.getItem(STORAGE_KEY) || '').length / 1024); } catch { return 0; } })();
    return pageHead('Settings', 'This hub lives on this tablet. Back it up now and then.') + `<div class="settings-grid">
      <div class="card"><div class="label">Household</div><div class="kv"><span>Greeting name</span><button class="btn ghost small" data-act="set-name">${esc(s.name || 'our home')}</button></div><div class="kv"><span>Currency symbol</span><button class="btn ghost small" data-act="set-currency">${esc(cur())}</button></div>
        <div class="kv"><span>Dim the screen at night<br><span class="sub muted">Shows a big clock from ${esc(s.nightStart)} to ${esc(s.nightEnd)}. Tap to wake.</span></span><button class="switch ${s.nightDim ? 'on' : ''}" data-act="toggle-night" aria-label="Night dim"></button></div><div class="kv"><span>Night hours</span><button class="btn ghost small" data-act="set-night">${esc(s.nightStart)} – ${esc(s.nightEnd)}</button></div>
        <div class="kv"><span>Full screen</span><button class="btn ghost small" data-act="fullscreen">Enter</button></div></div>
      <div class="card"><div class="label">Your data</div><div class="kv"><span>Saved on this device<br><span class="sub muted">About ${size} KB in the browser's storage</span></span><span class="chip green">Local only</span></div>
        <div class="kv"><span>Back up<br><span class="sub muted">Copies everything as text you can paste into a file or message.</span></span><button class="btn ghost small" data-act="export">Copy backup</button></div>
        <div class="kv"><span>Restore<br><span class="sub muted">Paste a backup to replace what is here.</span></span><button class="btn ghost small" data-act="import">Paste backup</button></div>
        <div class="kv"><span>Start fresh<br><span class="sub muted">Clears the sample data and leaves empty pages.</span></span><button class="btn ghost small" data-act="reset-empty">Clear all</button></div>
        <div class="kv"><span>Reload the sample</span><button class="btn ghost small" data-act="reset-seed">Load sample</button></div></div></div>`;
  },
};

function planTile(i) {
  return `<div class="tile ${KIND_COLOR[i.kind] || 'sand'} ${i.done ? 'done' : ''}">${i.kind === 'task' || i.kind === 'bill' ? check(i.done, 'plan-toggle', `data-id="${i.id}"`) : `<span>${{ event: '📅', meal: '🍽️', fun: '🎉' }[i.kind] || '•'}</span>`}<button class="title" data-act="edit-plan" data-id="${i.id}" style="text-align:left">${i.time ? `<span class="time">${fmtTime(i.time)}</span>` : ''}${esc(i.title)}${i.repeat && i.repeat !== 'none' ? ' <span class="faint">↻</span>' : ''}</button></div>`;
}

function goalDetail(g) {
  const p = L.goalProgress(g);
  const steps = g.steps || [];
  return `<div class="goal-detail" style="margin-top:18px"><div><div class="row"><span class="emoji" style="width:72px;height:72px;font-size:36px;border-radius:16px">${g.emoji || '⚑'}</span><div><h3 style="font-size:22px">${esc(g.title)}</h3><div class="muted">${esc(g.area || 'Life')} · By ${esc(g.by || 'someday')}</div></div></div>
      <div class="row" style="margin-top:18px;align-items:baseline;gap:12px"><span class="big">${g.kind === 'number' ? g.current || 0 : p.done}</span><span class="muted">${g.kind === 'number' ? `of ${g.target || 0} ${esc(g.unit || '')}` : `of ${p.total} steps`}</span></div>${bar(p.pct)}
      <p class="muted">${esc(g.note || '')}</p><div class="row"><button class="btn ghost small" data-act="edit-goal" data-id="${g.id}">Edit goal</button>${g.kind === 'number' ? `<button class="btn small" data-act="goal-add-progress" data-id="${g.id}">+ Add progress</button>` : ''}<button class="btn ghost small danger-text" data-act="goal-drop" data-id="${g.id}">Remove</button></div></div>
    <div><div class="label">Next steps</div><div class="list">${steps.map(s => `<div class="item ${s.done ? 'done' : ''}">${check(s.done, 'step-toggle', `data-id="${g.id}" data-sid="${s.id}"`)}<div class="grow"><span class="title">${esc(s.text)}</span></div><button class="icon-btn" data-act="step-drop" data-id="${g.id}" data-sid="${s.id}">✕</button></div>`).join('') || '<div class="empty">Break it into a few steps</div>'}</div><form class="row" data-form="goal-step" data-id="${g.id}" style="margin-top:8px"><input name="text" placeholder="+ Add a step" style="flex:1;background:var(--card-2);border:1px solid var(--line);border-radius:10px;padding:10px 12px"></form></div></div>`;
}

// ---------- Modal form builder ----------
function openForm({ title, fields, onSave, onDelete, saveLabel = 'Save' }) {
  const root = document.getElementById('modal-root');
  root.innerHTML = `<div class="modal-back" data-act="modal-close-back"><form class="modal" data-form="modal"><h2>${title}</h2>
    ${fields.map(f => f.type === 'row' ? `<div class="field-row">${f.fields.map(fieldHtml).join('')}</div>` : fieldHtml(f)).join('')}
    <div class="actions">${onDelete ? '<button type="button" class="btn ghost" data-act="modal-delete">Delete</button>' : ''}<div class="right"><button type="button" class="btn ghost" data-act="modal-close">Cancel</button><button type="submit" class="btn">${saveLabel}</button></div></div></form></div>`;
  const form = root.querySelector('form');
  form.addEventListener('submit', e => {
    e.preventDefault();
    const fd = new FormData(form); const out = {};
    const all = fields.flatMap(f => f.type === 'row' ? f.fields : [f]);
    for (const f of all) { let v = fd.get(f.k); if (f.type === 'number') v = v === '' || v === null ? null : Number(v); if (f.type === 'checkbox') v = form.elements[f.k].checked; out[f.k] = typeof v === 'string' ? v.trim() : v; }
    log('form save', title, out);
    onSave(out); closeModal(); save(); render();
  });
  root.querySelector('[data-act="modal-delete"]')?.addEventListener('click', () => { if (confirmInline(root, 'Delete this? It cannot be undone.', () => { onDelete(); closeModal(); save(); render(); })) return; });
  const first = form.querySelector('input:not([type=checkbox]),textarea'); if (first && !('ontouchstart' in window)) first.focus();
}
function fieldHtml(f) {
  const v = f.value ?? '';
  if (f.type === 'select') return `<div class="field"><label>${f.label}</label><select name="${f.k}">${f.options.map(o => { const [val, lab] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(lab)}</option>`; }).join('')}</select></div>`;
  if (f.type === 'textarea') return `<div class="field"><label>${f.label}</label><textarea name="${f.k}" placeholder="${esc(f.placeholder || '')}">${esc(v)}</textarea></div>`;
  if (f.type === 'checkbox') return `<div class="field"><label class="row"><input type="checkbox" name="${f.k}" ${v ? 'checked' : ''} style="width:22px;height:22px;min-height:0"> ${f.label}</label></div>`;
  return `<div class="field"><label>${f.label}</label><input name="${f.k}" type="${f.type || 'text'}" value="${esc(v)}" placeholder="${esc(f.placeholder || '')}" ${f.step ? `step="${f.step}"` : ''} ${f.required ? 'required' : ''} autocomplete="off"></div>`;
}
function confirmInline(root, text, yes) {
  const bar = document.createElement('div');
  bar.className = 'card flat'; bar.style.cssText = 'margin-top:12px;display:flex;gap:10px;align-items:center;justify-content:space-between';
  bar.innerHTML = `<span>${text}</span><span class="row"><button type="button" class="btn ghost small" data-x="no">Keep</button><button type="button" class="btn danger small" data-x="yes">Delete</button></span>`;
  root.querySelector('.modal').appendChild(bar);
  bar.querySelector('[data-x=no]').onclick = () => bar.remove();
  bar.querySelector('[data-x=yes]').onclick = yes;
  return true;
}
function closeModal() { document.getElementById('modal-root').innerHTML = ''; }
function textPrompt(title, label, value, onSave, type = 'text') { openForm({ title, fields: [{ k: 'v', label, value, type }], onSave: o => onSave(o.v) }); }

// ---------- Forms per entity ----------
const F = {
  plan(item, date) {
    const isNew = !item; const it = item || { date, title: '', time: '', kind: 'task', repeat: 'none' };
    openForm({ title: isNew ? 'Add to the plan' : 'Edit', fields: [
      { k: 'title', label: 'What', value: it.title, required: true, placeholder: 'Dentist, call Mum, run club…' },
      { type: 'row', fields: [{ k: 'date', label: 'Day', type: 'date', value: it.date }, { k: 'time', label: 'Time (optional)', type: 'time', value: it.time || '' }] },
      { type: 'row', fields: [{ k: 'kind', label: 'Kind', type: 'select', value: it.kind, options: [['task', 'Task'], ['event', 'Appointment'], ['fun', 'Fun'], ['bill', 'Bill']] }, { k: 'repeat', label: 'Repeats', type: 'select', value: it.repeat || 'none', options: [['none', 'No'], ['weekly', 'Every week']] }] },
    ], onSave: o => { if (isNew) state.plan.push({ id: L.uid('p'), done: false, ...o }); else Object.assign(it, o); }, onDelete: isNew ? null : () => { state.plan = state.plan.filter(x => x.id !== it.id); } });
  },
  habit(h) {
    const isNew = !h; const it = h || { name: '', emoji: '✓', cadence: 'Every day', why: '' };
    openForm({ title: isNew ? 'Add a habit' : 'Edit habit', fields: [
      { type: 'row', fields: [{ k: 'name', label: 'Habit', value: it.name, required: true }, { k: 'emoji', label: 'Emoji', value: it.emoji }] },
      { k: 'cadence', label: 'How often', type: 'select', value: it.cadence, options: ['Every day', 'A few times a week', 'Once a week'] },
      { k: 'why', label: 'Why it matters', value: it.why, placeholder: 'Clear skin and steady energy' },
    ], onSave: o => { if (isNew) state.habits.push({ id: L.uid('h'), days: [], ...o }); else Object.assign(it, o); }, onDelete: isNew ? null : () => { state.habits = state.habits.filter(x => x.id !== it.id); } });
  },
  goal(g) {
    const isNew = !g; const it = g || { title: '', area: 'Life', by: '', emoji: '⚑', kind: 'steps', note: '', current: 0, target: 10, unit: '' };
    openForm({ title: isNew ? 'Add a goal' : 'Edit goal', fields: [
      { type: 'row', fields: [{ k: 'title', label: 'Goal', value: it.title, required: true }, { k: 'emoji', label: 'Emoji', value: it.emoji }] },
      { type: 'row', fields: [{ k: 'area', label: 'Area', type: 'select', value: it.area, options: ['Health', 'Money', 'Home', 'People', 'Work', 'Learning', 'Travel', 'Life'] }, { k: 'by', label: 'By when', value: it.by, placeholder: 'June 2027' }] },
      { k: 'kind', label: 'Track it by', type: 'select', value: it.kind, options: [['steps', 'Ticking off steps'], ['number', 'A number (saved, books, km…)']] },
      { type: 'row', fields: [{ k: 'target', label: 'Target (number goals)', type: 'number', value: it.target }, { k: 'unit', label: 'Unit', value: it.unit, placeholder: 'saved, books, km' }] },
      { k: 'note', label: 'Why this goal', type: 'textarea', value: it.note },
    ], onSave: o => { if (isNew) { const id = L.uid('g'); state.goals.push({ id, steps: [], current: 0, ...o }); ui.goalId = id; } else Object.assign(it, o); }, onDelete: isNew ? null : () => { state.goals = state.goals.filter(x => x.id !== it.id); ui.goalId = null; } });
  },
  challenge(c) {
    const isNew = !c; const it = c || { name: '', start: today(), length: 30, task: '', tasks: [] };
    openForm({ title: isNew ? 'New challenge' : 'Edit challenge', fields: [
      { k: 'name', label: 'Name', value: it.name, required: true, placeholder: '30-day glow up' },
      { type: 'row', fields: [{ k: 'start', label: 'Starts', type: 'date', value: it.start }, { k: 'length', label: 'Days', type: 'number', value: it.length }] },
      { k: 'task', label: 'Same task every day (optional)', value: it.task || '', placeholder: 'Spend nothing today' },
      { k: 'tasksText', label: 'Or one task per line, repeating in order', type: 'textarea', value: (it.tasks || []).join('\n'), placeholder: 'Face mask night\nMorning sunlight walk\nDeclutter one drawer' },
    ], onSave: o => { const tasks = (o.tasksText || '').split('\n').map(s => s.trim()).filter(Boolean); const data = { name: o.name, start: o.start, length: Math.max(1, o.length || 7), task: o.task, tasks }; if (isNew) state.challenges.push({ id: L.uid('c'), done: [], ...data }); else Object.assign(it, data); }, onDelete: isNew ? null : () => { state.challenges = state.challenges.filter(x => x.id !== it.id); ui.challengeFilter = 'all'; } });
  },
  meal(date, slot) {
    const m = L.mealFor(state.meals, date, slot);
    openForm({ title: `${slot[0].toUpperCase() + slot.slice(1)} · ${L.fromIso(date).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric' })}`, fields: [
      { k: 'title', label: 'Meal', value: m?.title || '', required: true, placeholder: 'Red lentil soup' },
      { k: 'note', label: 'Note', type: 'select', value: m?.note || '', options: [['', 'None'], 'Leftovers', 'Some left', 'Eating out', 'Need to shop'] },
      { k: 'ingredients', label: 'Add to grocery list (one per line, optional)', type: 'textarea', value: '', placeholder: 'Red lentils 500 g\nLemons 3' },
    ], onSave: o => { if (m) Object.assign(m, { title: o.title, note: o.note }); else state.meals.push({ id: L.uid('m'), date, slot, title: o.title, note: o.note }); for (const line of (o.ingredients || '').split('\n').map(s => s.trim()).filter(Boolean)) state.grocery.push({ id: L.uid('gr'), name: line, qty: '', got: false, emoji: '🛒' }); }, onDelete: m ? () => { state.meals = state.meals.filter(x => x.id !== m.id); } : null });
  },
  grocery() { openForm({ title: 'Grocery item', fields: [{ type: 'row', fields: [{ k: 'name', label: 'Item', required: true }, { k: 'qty', label: 'How much', placeholder: '2, 500 g, 1 bag' }] }, { k: 'emoji', label: 'Emoji', value: '🛒' }], onSave: o => state.grocery.push({ id: L.uid('gr'), got: false, ...o }) }); },
  spending(s) {
    const isNew = !s; const it = s || { month: ui.moneyMonth, category: state.money.categories[0]?.id, amount: null, what: '', date: today() };
    openForm({ title: isNew ? 'Add spending' : 'Edit spending', fields: [
      { type: 'row', fields: [{ k: 'amount', label: `Amount (${cur()})`, type: 'number', step: '0.01', value: it.amount ?? '', required: true }, { k: 'date', label: 'Day', type: 'date', value: it.date }] },
      { k: 'category', label: 'Category', type: 'select', value: it.category, options: state.money.categories.map(c => [c.id, `${c.emoji || ''} ${c.name}`]) },
      { k: 'what', label: 'What was it', value: it.what, placeholder: 'Weekly shop' },
    ], onSave: o => { const data = { ...o, month: o.date ? o.date.slice(0, 7) : it.month }; if (isNew) state.money.spending.push({ id: L.uid('sp'), ...data }); else Object.assign(it, data); }, onDelete: isNew ? null : () => { state.money.spending = state.money.spending.filter(x => x.id !== it.id); } });
  },
  income(i) {
    const isNew = !i; const it = i || { month: ui.moneyMonth, name: '', note: '', amount: null, received: false, emoji: '💼' };
    openForm({ title: isNew ? 'Money in' : 'Edit money in', fields: [
      { type: 'row', fields: [{ k: 'name', label: 'From', value: it.name, required: true }, { k: 'amount', label: `Amount (${cur()})`, type: 'number', step: '0.01', value: it.amount ?? '', required: true }] },
      { type: 'row', fields: [{ k: 'note', label: 'Note', value: it.note, placeholder: '1st of the month' }, { k: 'emoji', label: 'Emoji', value: it.emoji }] },
      { k: 'received', label: 'Already received', type: 'checkbox', value: it.received },
    ], onSave: o => { if (isNew) state.money.income.push({ id: L.uid('in'), month: ui.moneyMonth, ...o }); else Object.assign(it, o); }, onDelete: isNew ? null : () => { state.money.income = state.money.income.filter(x => x.id !== it.id); } });
  },
  bill(b) {
    const isNew = !b; const it = b || { month: ui.moneyMonth, name: '', amount: null, due: today(), paid: false, emoji: '🧾' };
    openForm({ title: isNew ? 'Add a bill' : 'Edit bill', fields: [
      { type: 'row', fields: [{ k: 'name', label: 'Bill', value: it.name, required: true }, { k: 'amount', label: `Amount (${cur()})`, type: 'number', step: '0.01', value: it.amount ?? '', required: true }] },
      { type: 'row', fields: [{ k: 'due', label: 'Due', type: 'date', value: it.due }, { k: 'emoji', label: 'Emoji', value: it.emoji }] },
      { k: 'paid', label: 'Paid', type: 'checkbox', value: it.paid },
    ], onSave: o => { const data = { ...o, month: o.due ? o.due.slice(0, 7) : it.month }; if (isNew) state.money.bills.push({ id: L.uid('b'), ...data }); else Object.assign(it, data); }, onDelete: isNew ? null : () => { state.money.bills = state.money.bills.filter(x => x.id !== it.id); } });
  },
  category(c) {
    const isNew = !c; const it = c || { name: '', emoji: '•', budget: null };
    openForm({ title: isNew ? 'Budget category' : 'Edit category', fields: [{ type: 'row', fields: [{ k: 'name', label: 'Name', value: it.name, required: true }, { k: 'emoji', label: 'Emoji', value: it.emoji }] }, { k: 'budget', label: `Monthly budget (${cur()})`, type: 'number', step: '1', value: it.budget ?? '', required: true }],
      onSave: o => { if (isNew) state.money.categories.push({ id: L.uid('cat'), ...o }); else Object.assign(it, o); }, onDelete: isNew ? null : () => { state.money.categories = state.money.categories.filter(x => x.id !== it.id); } });
  },
  trip(tr) {
    const isNew = !tr; const it = tr || { name: '', country: '', emoji: '✈️', start: today(), end: today(), budget: null, out: { time: '', ref: '' }, home: { time: '', ref: '' }, stay: '' };
    openForm({ title: isNew ? 'Add a trip' : 'Edit trip', fields: [
      { type: 'row', fields: [{ k: 'name', label: 'Where', value: it.name, required: true }, { k: 'emoji', label: 'Emoji', value: it.emoji }] },
      { type: 'row', fields: [{ k: 'country', label: 'Country', value: it.country, placeholder: '🇵🇹 Portugal' }, { k: 'budget', label: `Budget (${cur()})`, type: 'number', value: it.budget ?? '' }] },
      { type: 'row', fields: [{ k: 'start', label: 'Leave', type: 'date', value: it.start }, { k: 'end', label: 'Back', type: 'date', value: it.end }] },
      { type: 'row', fields: [{ k: 'outTime', label: 'Out: time', type: 'time', value: it.out?.time || '' }, { k: 'outRef', label: 'Out: flight / ref', value: it.out?.ref || '' }] },
      { type: 'row', fields: [{ k: 'homeTime', label: 'Home: time', type: 'time', value: it.home?.time || '' }, { k: 'homeRef', label: 'Home: flight / ref', value: it.home?.ref || '' }] },
      { k: 'stay', label: 'Where you are staying', value: it.stay, placeholder: 'Casa Alfama guesthouse · check in 15:00' },
    ], onSave: o => { const data = { name: o.name, emoji: o.emoji, country: o.country, budget: o.budget || 0, start: o.start, end: o.end < o.start ? o.start : o.end, out: { time: o.outTime, ref: o.outRef }, home: { time: o.homeTime, ref: o.homeRef }, stay: o.stay }; if (isNew) { const id = L.uid('t'); state.trips.push({ id, categories: [{ id: 'stay', name: 'Stay', emoji: '🛏️', budget: Math.round(data.budget * 0.4) }, { id: 'getting', name: 'Getting there', emoji: '✈️', budget: Math.round(data.budget * 0.2) }, { id: 'food', name: 'Food', emoji: '🍽️', budget: Math.round(data.budget * 0.25) }, { id: 'fun', name: 'Fun', emoji: '🎟️', budget: Math.round(data.budget * 0.15) }], spending: [], todo: [], packing: [], ...data }); ui.tripId = id; } else Object.assign(it, data); }, onDelete: isNew ? null : () => { state.trips = state.trips.filter(x => x.id !== it.id); ui.tripId = null; } });
  },
  tripSpend(trip) {
    openForm({ title: `Spent on ${trip.name}`, fields: [{ type: 'row', fields: [{ k: 'amount', label: `Amount (${cur()})`, type: 'number', step: '0.01', required: true }, { k: 'category', label: 'Category', type: 'select', options: (trip.categories || []).map(c => [c.id, `${c.emoji || ''} ${c.name}`]) }] }, { k: 'what', label: 'What', required: true, placeholder: 'Flights' }], onSave: o => { trip.spending = trip.spending || []; trip.spending.push({ id: L.uid('ts'), ...o }); } });
  },
};

// ---------- Actions ----------
const ACT = {
  go: d => go(d.route),
  'plan-shift': d => { ui.anchor = L.addDays(ui.anchor, (ui.planView === 'day' && ui.route === 'plan' ? 1 : 7) * Number(d.n)); render(); },
  'plan-today': () => { ui.anchor = new Date(); render(); },
  'plan-view': d => { ui.planView = d.v; render(); },
  'add-plan': d => F.plan(null, d.date || today()),
  'edit-plan': d => F.plan(byId(state.plan, d.id)),
  'plan-toggle': d => { const it = byId(state.plan, d.id); it.done = !it.done; if (it.done && it.repeat === 'weekly') { const next = L.isoDate(L.addDays(L.fromIso(it.date), 7)); if (!state.plan.some(x => x.title === it.title && x.date === next)) state.plan.push({ ...it, id: L.uid('p'), date: next, done: false }); } save(); render(); },
  'inbox-plan': d => { const it = byId(state.inbox, d.id); state.inbox = state.inbox.filter(x => x.id !== d.id); save(); F.plan(null, today()); setTimeout(() => { const inp = document.querySelector('.modal input[name=title]'); if (inp) inp.value = it.text; }, 0); },
  'inbox-drop': d => { state.inbox = state.inbox.filter(x => x.id !== d.id); save(); render(); },
  'habits-shift': d => { const next = L.isoDate(L.addDays(L.fromIso(ui.habitsEnd), Number(d.n))); ui.habitsEnd = next > today() ? today() : next; render(); },
  'edit-habit': d => F.habit(d.id ? byId(state.habits, d.id) : null),
  'habit-toggle': d => { const h = byId(state.habits, d.id); if (d.date > today()) return toast("That day hasn't happened yet"); h.days = L.toggleInList(h.days, d.date); save(); render(); },
  'open-goal': d => { ui.goalId = d.id; if (ui.route !== 'goals') go('goals'); else render(); },
  'edit-goal': d => F.goal(d.id ? byId(state.goals, d.id) : null),
  'goal-drop': d => { state.goals = state.goals.filter(g => g.id !== d.id); ui.goalId = null; save(); render(); toast('Goal removed'); },
  'goal-add-progress': d => { const g = byId(state.goals, d.id); textPrompt('Add progress', `How much to add (${g.unit || 'units'})`, '', v => { g.current = (g.current || 0) + Number(v || 0); }, 'number'); },
  'step-toggle': d => { const g = byId(state.goals, d.id); const s = byId(g.steps, d.sid); s.done = !s.done; save(); render(); },
  'step-drop': d => { const g = byId(state.goals, d.id); g.steps = g.steps.filter(s => s.id !== d.sid); save(); render(); },
  'ch-filter': d => { ui.challengeFilter = d.id; render(); },
  'edit-challenge': d => F.challenge(d.id ? byId(state.challenges, d.id) : null),
  'ch-toggle': d => { const c = byId(state.challenges, d.id); if (d.date > today()) return toast("That day hasn't happened yet"); c.done = L.toggleInList(c.done, d.date); save(); render(); },
  'edit-meal': d => F.meal(d.date, d.slot),
  'add-grocery': () => F.grocery(),
  'grocery-toggle': d => { const g = byId(state.grocery, d.id); g.got = !g.got; save(); render(); },
  'grocery-drop': d => { state.grocery = state.grocery.filter(g => g.id !== d.id); save(); render(); },
  'grocery-clear-got': () => { state.grocery = state.grocery.filter(g => !g.got); save(); render(); },
  'money-shift': d => { ui.moneyMonth = L.shiftMonth(ui.moneyMonth, Number(d.n)); render(); },
  'money-tab': d => { ui.moneyTab = d.v; render(); },
  'add-spending': () => F.spending(null),
  'edit-spending': d => F.spending(byId(state.money.spending, d.id)),
  'edit-income': d => F.income(d.id ? byId(state.money.income, d.id) : null),
  'income-toggle': d => { const i = byId(state.money.income, d.id); i.received = !i.received; save(); render(); },
  'edit-bill': d => F.bill(d.id ? byId(state.money.bills, d.id) : null),
  'bill-toggle': d => { const b = byId(state.money.bills, d.id); b.paid = !b.paid; save(); render(); },
  'edit-category': d => F.category(d.id ? byId(state.money.categories, d.id) : null),
  'open-trip': d => { ui.tripId = d.id; render(); },
  'edit-trip': d => F.trip(d.id ? byId(state.trips, d.id) : null),
  'trip-add-spend': d => F.tripSpend(byId(state.trips, d.id)),
  'trip-drop-spend': d => { const t = byId(state.trips, d.id); t.spending = t.spending.filter(x => x.id !== d.sid); save(); render(); },
  'trip-todo-toggle': d => { const t = byId(state.trips, d.id); const x = byId(t.todo, d.sid); x.done = !x.done; save(); render(); },
  'trip-todo-drop': d => { const t = byId(state.trips, d.id); t.todo = t.todo.filter(x => x.id !== d.sid); save(); render(); },
  'trip-pack-toggle': d => { const t = byId(state.trips, d.id); const x = byId(t.packing, d.sid); x.packed = !x.packed; save(); render(); },
  'trip-pack-drop': d => { const t = byId(state.trips, d.id); t.packing = t.packing.filter(x => x.id !== d.sid); save(); render(); },
  'year-area': d => { ui.yearArea = d.id; render(); },
  'year-rate': d => { byId(state.year.areas, d.id).rating = Number(d.v); save(); render(); },
  'year-weight': d => { byId(state.year.areas, d.id).weight = Number(d.v); save(); render(); },
  'year-focus': d => { const a = byId(state.year.areas, d.id); a.focus = !a.focus; save(); render(); },
  'year-want': d => { const a = byId(state.year.areas, d.id); textPrompt(`${a.emoji} ${a.name}`, 'What would make this great this year?', a.want, v => { a.want = v; }); },
  'year-blocker': d => { const a = byId(state.year.areas, d.id); textPrompt(`${a.emoji} ${a.name}`, "What isn't working?", a.blocker, v => { a.blocker = v; }); },
  'year-word': () => textPrompt('Word of the year', 'One word to steer by', state.year.word, v => { state.year.word = v; }),
  'set-name': () => textPrompt('Greeting name', 'Shown on the home page', state.settings.name, v => { state.settings.name = v; }),
  'set-currency': () => textPrompt('Currency symbol', '$, £, €…', cur(), v => { state.money.currency = v || '$'; }),
  'set-night': () => openForm({ title: 'Night hours', fields: [{ type: 'row', fields: [{ k: 'a', label: 'Dim from', type: 'time', value: state.settings.nightStart }, { k: 'b', label: 'Wake at', type: 'time', value: state.settings.nightEnd }] }], onSave: o => { state.settings.nightStart = o.a; state.settings.nightEnd = o.b; } }),
  'toggle-night': () => { state.settings.nightDim = !state.settings.nightDim; save(); render(); nightTick(); },
  fullscreen: () => { const el = document.documentElement; (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el)?.catch?.(() => toast('Full screen is not allowed here')); },
  export: () => { const text = JSON.stringify(state); const done = () => toast('Backup copied. Paste it somewhere safe.'); navigator.clipboard?.writeText(text).then(done).catch(() => showBackupText(text)); },
  import: () => openForm({ title: 'Restore a backup', fields: [{ k: 'text', label: 'Paste the backup text', type: 'textarea' }], saveLabel: 'Restore', onSave: o => { try { state = L.parseBackup(o.text); toast('Restored'); } catch (e) { toast(e.message); } } }),
  'reset-empty': () => openForm({ title: 'Clear everything?', fields: [{ k: 'ok', label: 'Yes, clear all data on this tablet', type: 'checkbox' }], saveLabel: 'Clear', onSave: o => { if (o.ok) { state = emptyState(new Date()); toast('Cleared'); } } }),
  'reset-seed': () => openForm({ title: 'Load the sample data?', fields: [{ k: 'ok', label: 'Yes, replace what is here with the sample', type: 'checkbox' }], saveLabel: 'Load', onSave: o => { if (o.ok) { state = seedState(new Date()); toast('Sample loaded'); } } }),
  'modal-close': () => closeModal(),
  'modal-close-back': (d, el, ev) => { if (ev.target === el) closeModal(); },
};
function showBackupText(text) { openForm({ title: 'Your backup', fields: [{ k: 'text', label: 'Select all and copy this text', type: 'textarea', value: text }], saveLabel: 'Done', onSave: () => {} }); }

document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  if (!ACT[act]) return;
  if (el.closest('.modal') && !act.startsWith('modal')) return; // modal buttons handle themselves
  if (act === 'modal-close-back' && ev.target !== el) return; // a click inside the dialog, let it through
  log('act', act, el.dataset);
  ev.preventDefault();
  ACT[act](el.dataset, el, ev);
});
document.addEventListener('submit', ev => {
  const form = ev.target.closest('[data-form]');
  if (!form || form.dataset.form === 'modal') return;
  ev.preventDefault();
  const kind = form.dataset.form;
  const text = (form.querySelector('input')?.value || '').trim();
  if (!text) return;
  if (kind === 'capture') { state.inbox.push({ id: L.uid('ib'), text, at: new Date().toISOString() }); toast('Caught. Sort it from the Home page.'); }
  if (kind === 'goal-step') byId(state.goals, form.dataset.id).steps.push({ id: L.uid('s'), text, done: false });
  if (kind === 'trip-todo') { const t = byId(state.trips, form.dataset.id); (t.todo = t.todo || []).push({ id: L.uid('tt'), text, done: false }); }
  if (kind === 'trip-pack') { const t = byId(state.trips, form.dataset.id); (t.packing = t.packing || []).push({ id: L.uid('pk'), text, packed: false }); }
  log('submit', kind, text);
  save(); render();
});
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') closeModal(); });

// ---------- Toast, clock, night mode ----------
let toastTimer;
function toast(msg) { const el = document.getElementById('toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2600); }

let lastDay = today();
function tick() {
  const now = new Date();
  const el = document.getElementById('side-time'); if (el) el.textContent = clockText(now);
  if (L.isoDate(now) !== lastDay) { lastDay = L.isoDate(now); ui.anchor = new Date(); ui.habitsEnd = lastDay; ui.moneyMonth = L.monthKey(now); render(); }
  nightTick();
}
let awakeUntil = 0;
function inNight(now) {
  const { nightStart, nightEnd } = state.settings; const hm = now.toTimeString().slice(0, 5);
  return nightStart > nightEnd ? hm >= nightStart || hm < nightEnd : hm >= nightStart && hm < nightEnd;
}
function nightTick() {
  const now = new Date(); const dim = document.getElementById('dim');
  const on = state.settings.nightDim && inNight(now) && Date.now() > awakeUntil;
  dim.classList.toggle('on', on);
  if (on) { document.getElementById('night-time').textContent = clockText(now); document.getElementById('night-date').textContent = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }); }
}
document.getElementById('dim').addEventListener('click', () => { awakeUntil = Date.now() + 5 * 60 * 1000; nightTick(); });
setInterval(tick, 10000);

// ---------- Boot ----------
function boot() {
  ui.route = routeFromHash();
  try { if (!localStorage.getItem(STORAGE_KEY)) save(); } catch { /* ignore */ }
  render();
  tick();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http') && window.top === window) {
    navigator.serviceWorker.register('./sw.js').then(() => log('sw registered')).catch(e => log('sw failed', e));
  }
  log('boot ok', state.version);
}
if (window.claude?.hot?.ready) window.claude.hot.ready(() => boot()); else boot();
