// Home Hub — app shell, rendering and interactions. Pure helpers live in logic.js, starter data in seed.js.
import * as L from './logic.js';
import { seedState, emptyState } from './seed.js';
import { icon } from './icons.js';
import * as V from './voice.js';

const STORAGE_KEY = 'homehub.v1';
const log = (...a) => { try { if (localStorage.getItem('homehub.debug')) console.debug('[homehub]', ...a); } catch { /* ignore */ } };

// ---------- State ----------
let state = loadState();
function applyTheme() {
  const root = document.documentElement; const st = state.settings;
  root.dataset.theme = st.theme || 'graphite';
  // Glass: card opacity and blur. Themes default to their own values when the level is "medium".
  const g = L.glassLevel(st.glass);
  root.dataset.glass = g.id;
  if (g.id === 'medium') { root.style.removeProperty('--glass-alpha'); root.style.removeProperty('--glass-blur'); }
  else { root.style.setProperty('--glass-alpha', String(g.alpha)); root.style.setProperty('--glass-blur', `${g.blur}px`); }
  // Wallpaper: a built-in gradient or the household's own photo, under a scrim in the theme's page colour.
  const wp = L.wallpaperById(st.wallpaper);
  const wall = wp.id === 'photo' ? (st.wallpaperPhoto ? `url(${st.wallpaperPhoto})` : '') : wp.css;
  if (wall) {
    const f = L.effectiveFade(st);
    root.dataset.wallpaper = 'on'; root.dataset.wallTone = f.floor ? 'opposed' : 'kin'; root.style.setProperty('--wall', wall); root.style.setProperty('--wall-dim', String(f.fade / 100));
    if (wp.id === 'photo' && !L.wallpaperLum(st)) measureWallpaper(st.wallpaperPhoto);
    log('applyTheme fade', f);
  } else { delete root.dataset.wallpaper; delete root.dataset.wallTone; root.style.removeProperty('--wall'); }
  log('applyTheme', root.dataset.theme, g.id, wp.id);
  try { const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = getComputedStyle(document.documentElement).getPropertyValue('--side').trim() || '#0b0d10'; } catch { /* ignore */ }
}
applyTheme();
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
      if (parsed && parsed.version === L.STATE_VERSION) { log('loaded state', Object.keys(parsed)); return L.normalizeState(parsed); }
      log('ignoring state with version', parsed && parsed.version);
    }
  } catch (e) { log('load failed', e); }
  const hot = window.claude?.hot?.data;
  if (hot && hot.version === L.STATE_VERSION) return L.normalizeState(hot);
  return L.normalizeState(seedState(new Date()));
}
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { log('save failed', e); toast(/quota/i.test(String(e && e.name)) ? 'Storage is full: remove a photo or two in Settings' : 'Could not save on this device'); }
  log('saved');
}
try { window.claude?.hot?.snapshot?.(() => state); } catch { /* not hosted on claude.ai */ }

const today = () => L.isoDate(new Date());
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const byId = (list, id) => list.find(x => x.id === id);
const fmtTime = t => { if (!t) return ''; const m = /^(\d{1,2}):(\d{2})$/.exec(String(t)); if (!m) return t; return clockText(new Date(2000, 0, 1, Number(m[1]), Number(m[2]))); };
const cur = () => state.money.currency || '$';
const $money = n => L.money(n, cur());

// ---------- Navigation ----------
const NAV = [
  { group: null, items: [['home', 'Home']] },
  { group: 'Productivity', items: [['plan', 'Plan'], ['habits', 'Habits'], ['routines', 'Routines'], ['projects', 'Projects'], ['notes', 'Notes'], ['reset', 'Weekly reset']] },
  { group: 'Vision', items: [['year', 'Your year'], ['goals', 'Goals'], ['bucket', 'Bucket list']] },
  { group: 'Self-care', items: [['challenges', 'Challenges'], ['workouts', 'Workouts'], ['meals', 'Meals']] },
  { group: 'Lifestyle', items: [['money', 'Money'], ['library', 'Library'], ['learning', 'Learning'], ['travel', 'Travel'], ['household', 'Household'], ['people', 'People']] },
];
const ROUTES = ['home', 'plan', 'habits', 'routines', 'projects', 'notes', 'reset', 'year', 'goals', 'bucket', 'challenges', 'workouts', 'meals', 'money', 'library', 'learning', 'travel', 'household', 'people', 'settings'];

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
let lastRoute = null;
const reducedMotion = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
function render() {
  log('render', ui.route);
  renderSide();
  const main = document.getElementById('main');
  const page = PAGES[ui.route] || PAGES.home;
  const entering = lastRoute !== ui.route; lastRoute = ui.route;
  main.innerHTML = `
    <header class="topbar">
      <form class="capture" data-form="capture"><span class="muted">${icon('pencil', 18)}</span><input id="capture-input" placeholder="Catch a thought - sort it later" aria-label="Catch a thought" autocomplete="off" enterkeyhint="done"></form>
      <button type="button" class="icon-btn mic" data-act="voice" aria-label="Speak to the hub" aria-pressed="false" title="Speak: say what to add, or dictate into a field">${icon('mic', 20)}</button>
      ${state.inbox.length ? `<a class="btn ghost small" href="#home" data-act="go" data-route="home">${icon('inbox', 16)} Inbox ${state.inbox.length}</a>` : ''}
      <div class="topclock"><b id="side-time">${clockText(new Date())}</b><span>${new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</span></div>
    </header>
    <div class="page ${entering && !reducedMotion() ? 'enter' : ''}">${page()}</div>`;
  if (entering) { main.scrollTop = 0; log('route enter: scroll reset', ui.route); }
  if (ui.route === 'settings') refreshVoiceStatus();
  if (entering && !reducedMotion()) {
    // Staggered rise (open-ui: Eimi / Duolingo stat cards) and rolling numbers (Duolingo streak counter).
    main.querySelectorAll('.page.enter .card, .page.enter .day, .page.enter .sticky, .page.enter .trip-hero, .page.enter .home-hero > *').forEach((el, i) => { el.style.animationDelay = `${Math.min(i, 6) * 24}ms`; });
    main.querySelectorAll('.big').forEach(rollNumber);
  }
}
function rollNumber(el) {
  const m = el.textContent.trim().match(/^(-?)([^\d-]*)([\d,]+)(\.\d+)?(.*)$/);
  if (!m || el.children.length) return;
  const [, sign, prefix, whole, frac = '', suffix] = m;
  const original = el.textContent;
  const target = Number(whole.replace(/,/g, ''));
  if (!Number.isFinite(target) || target === 0) return;
  const start = performance.now(); const dur = 520 + Math.min(400, target / 10);
  el.classList.add('rolling');
  const step = now => {
    const t = Math.min(1, (now - start) / dur); const e = 1 - Math.pow(1 - t, 3);
    const v = Math.round(target * e);
    if (t < 1) { el.textContent = `${sign}${prefix}${v.toLocaleString('en-US')}${suffix}`; requestAnimationFrame(step); }
    else { el.textContent = original; el.classList.remove('rolling'); }
  };
  requestAnimationFrame(step);
}
function celebrate() {
  if (reducedMotion()) return;
  try { navigator.vibrate?.([12, 40, 18]); } catch { /* ignore */ }
  let c = document.getElementById('confetti');
  if (!c) { c = document.createElement('canvas'); c.id = 'confetti'; document.body.appendChild(c); }
  c.width = innerWidth; c.height = innerHeight;
  const ctx = c.getContext('2d'); const colors = (getComputedStyle(document.documentElement).getPropertyValue('--confetti') || '#b9cfe2, #e8ac9c').split(',').map(x => x.trim()).filter(Boolean);
  const parts = Array.from({ length: 70 }, () => ({ x: c.width / 2 + (Math.random() - 0.5) * 120, y: c.height * 0.55, vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 14 - 6, r: 4 + Math.random() * 5, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, col: colors[Math.floor(Math.random() * colors.length)] }));
  const t0 = performance.now();
  const tick = now => {
    const t = (now - t0) / 1000; ctx.clearRect(0, 0, c.width, c.height);
    for (const p of parts) { p.vy += 0.45; p.x += p.vx; p.y += p.vy; p.rot += p.vr; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = Math.max(0, 1 - t / 1.4); ctx.fillStyle = p.col; ctx.fillRect(-p.r / 2, -p.r / 2, p.r, p.r * 0.6); ctx.restore(); }
    if (t < 1.5) requestAnimationFrame(tick); else ctx.clearRect(0, 0, c.width, c.height);
  };
  requestAnimationFrame(tick);
}
function renderSide() {
  const side = document.getElementById('side');
  const navBtn = (r, label) => `<a class="nav ${ui.route === r ? 'active' : ''}" href="#${r}" data-act="go" data-route="${r}" ${ui.route === r ? 'aria-current="page"' : ''}><span class="ico">${icon(r)}</span><span class="nav-label">${label}</span></a>`;
  side.innerHTML = `
    <div class="brand"><span class="logo">${icon('home', 18)}</span><span>Home Hub</span></div>
    <div class="side-scroll">${NAV.map(g => `${g.group ? `<div class="group">${g.group}</div>` : ''}${g.items.map(([r, label]) => navBtn(r, label)).join('')}`).join('')}</div>
    <div class="side-foot">${navBtn('settings', 'Settings')}</div>`;
}
const clockText = d => { const hc = state.settings.hourCycle; return d.toLocaleTimeString(undefined, hc === '12' ? { hour: 'numeric', minute: '2-digit', hour12: true } : hc === '24' ? { hour: '2-digit', minute: '2-digit', hour12: false } : { hour: '2-digit', minute: '2-digit' }); };

function pageHead(title, sub, actions = '') {
  return `<header class="page-head"><div><h1>${title}</h1><p>${sub}</p></div><div>${actions}</div></header>`;
}
function ring(p, size = 40) { const r = (size - 6) / 2; const c = 2 * Math.PI * r; return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--line)" stroke-width="4"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${p >= 100 ? 'var(--good)' : 'var(--accent-ink)'}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(c * L.clamp(p, 0, 100) / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg>`; }
function bar(p, over = false) { return `<div class="bar ${over ? 'over' : ''}"><i style="width:${L.clamp(p, 0, 100)}%"></i></div>`; }
const CHECK_SVG = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3L13 4.5"/></svg>';
function check(on, act, data) { return `<button class="check ${on ? 'on' : ''}" data-act="${act}" ${data} aria-label="${on ? 'Done' : 'Not done'}" aria-pressed="${!!on}">${CHECK_SVG}</button>`; }
const KIND_COLOR = { event: 'blue', task: 'sand', meal: 'green', bill: 'yellow', fun: 'rose' };

const PAGES = {
  // ----- Home -----
  home() {
    const t = today();
    const now = new Date();
    const hour = now.getHours();
    const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    const items = L.itemsWithCalendar(state.plan, state.gcal.events, t);
    const dinner = L.mealFor(state.meals, t, 'dinner');
    const ms = L.monthSummary(state.money, L.monthKey(now));
    const billsSoon = state.money.bills.filter(b => !b.paid && L.daysUntil(b.due, now) <= 10).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 4);
    const choresDue = state.chores.map(c => ({ c, s: L.choreStatus(c, t) })).filter(x => x.s.state !== 'ok').sort((a, b) => b.s.daysOver - a.s.daysOver);
    const overdueChores = choresDue.filter(x => x.s.state === 'overdue');
    const overdueBills = billsSoon.filter(b => L.daysUntil(b.due, now) < 0);
    const activeCh = state.challenges.filter(c => L.challengeProgress(c, t).active);
    const groceries = L.groceryProgress(state.grocery);
    const nextTrip = [...state.trips].filter(x => x.end >= t).sort((a, b) => a.start.localeCompare(b.start))[0];
    return `
      <div class="home-hero">
        <div class="card"><button data-act="set-name" style="text-align:left;display:block"><h1 class="greet">${greet},<br>${esc(state.settings.name || 'home')}.</h1><span class="vh">Tap to change the greeting name</span></button>
          ${state.year.word ? `<div class="hand" style="margin-top:8px">${esc(state.year.word)}, remember?</div>` : ''}<p class="hero-note">${[L.plural(items.filter(i => !i.done).length, 'thing') + ' on today', state.habits.length ? `${state.habits.filter(h => h.days.includes(t)).length} of ${state.habits.length} habits ticked` : null, dinner ? `${esc(dinner.title)} tonight` : null, (overdueBills.length || overdueChores.length) ? `<b class="overdue-note">${L.plural(overdueBills.length + overdueChores.length, 'thing')} overdue</b>` : billsSoon.length ? `${L.plural(billsSoon.length, 'bill')} due soon` : null].filter(Boolean).join(' · ')}</p>${state.settings.showSeed ? `<div class="sample-chip"><span class="chip">Sample data</span><a class="btn ghost small" href="#settings" data-act="go" data-route="settings">Clear it in Settings</a></div>` : ''}</div>
        <div class="card stat"><h2 class="label">Left to spend</h2><div class="big" style="margin-top:8px">${$money(ms.left)}</div><div class="muted" style="margin-top:6px">${(() => { const safe = L.safeToSpendToday(ms.left, t, L.monthKey(now)); return safe === null ? '' : `<b>${$money(safe)}</b> safe to spend today · `; })()}${$money(ms.billsLeft)} in bills to pay</div></div>
        <div class="card stat">${nextTrip ? `<h2 class="label">Next trip</h2><div class="big" style="margin-top:8px">${Math.max(0, L.daysUntil(nextTrip.start, now))}</div><div class="muted" style="margin-top:6px">days to ${esc(nextTrip.name)}</div>` : `<h2 class="label">Grocery list</h2><div class="big" style="margin-top:8px">${groceries.total - groceries.got}</div><div class="muted" style="margin-top:6px">still to buy</div>`}</div>
      </div>
      <div class="home-grid">
        <div class="card">
          <div class="row between"><h2 class="label">Today</h2><button class="btn ghost small" data-act="add-plan" data-date="${t}">+ Add</button></div>
          <div class="stack" style="margin-top:12px">${items.length ? items.map(planTile).join('') : empty('plan', 'Nothing planned today. Enjoy it, or add something.', `<button class="btn ghost small" data-act="add-plan" data-date="${t}">+ Add to today</button>`)}</div>
            ${(() => { const due = choresDue; return due.length ? `<a class="tile ${overdueChores.length ? 'rose' : 'yellow'}" style="margin-top:14px" href="#household" data-act="go" data-route="household"><span>🧹</span><span class="title">${overdueChores.length ? `<b>${overdueChores.length} overdue</b> · ${esc(overdueChores.slice(0, 2).map(x => x.c.name).join(', '))}${due.length > overdueChores.length ? ` · ${due.length - overdueChores.length} more due` : ''}` : `${due.length} chore${due.length === 1 ? '' : 's'} due today · ${esc(due.slice(0, 2).map(x => x.c.name).join(', '))}`}</span></a>` : ''; })()}

          ${state.inbox.length ? `<h2 class="label" style="margin-top:20px">Inbox · sort it</h2><div class="stack" style="margin-top:10px">${state.inbox.map(i => `<div class="tile"><span class="title">${esc(i.text)}</span><button class="btn ghost small" data-act="inbox-plan" data-id="${i.id}">Plan it</button><button class="icon-btn" data-act="inbox-drop" data-id="${i.id}" aria-label="Discard thought">${icon('x', 20)}</button></div>`).join('')}</div>` : ''}
        </div>
        <div class="stack">
          <div class="card"><h2 class="label">Habits today</h2><div class="habit-quick" style="margin-top:12px">${state.habits.length ? state.habits.map(h => `<button class="${h.days.includes(t) ? 'on' : ''}" data-act="habit-toggle" data-id="${h.id}" data-date="${t}" aria-pressed="${h.days.includes(t)}"><span class="emoji" aria-hidden="true">${h.emoji || '✓'}</span><span style="flex:1" class="${h.days.includes(t) ? 'done-text' : ''}">${esc(h.name)}</span>${h.days.includes(t) ? `<span class="done-mark" aria-hidden="true">${CHECK_SVG}</span>` : `<span class="streak">${L.habitStreak(h, t)}d</span>`}</button>`).join('') : empty('habits', 'No habits yet.', `<button class="btn ghost small" data-act="edit-habit">+ Add a habit</button>`, true)}</div></div>
          ${state.routines.length ? `<div class="card"><div class="row between"><h2 class="label">Routines</h2><a class="btn ghost small" href="#routines" data-act="go" data-route="routines">Open</a></div><div class="stack" style="margin-top:12px">${[0, 6].includes(new Date().getDay()) ? `<a class="tile yellow" href="#reset" data-act="go" data-route="reset"><span>🧺</span><span class="title">Weekend: do the weekly reset</span></a>` : ''}${state.routines.filter(r => r.when !== 'weekly').map(r => { const p = L.routineProgress(r, t); return `<a class="tile ${p.complete ? 'green' : ''}" href="#routines" data-act="go" data-route="routines"><span>${r.emoji || '☀'}</span><div class="title"><div class="row between"><span>${esc(r.name)}</span><span class="muted">${p.done}/${p.total}</span></div>${bar(p.pct)}</div></a>`; }).join('')}</div></div>` : ''}
          ${activeCh.length ? `<div class="card"><h2 class="label">Challenges today</h2><div class="stack" style="margin-top:12px">${activeCh.map(c => `<div class="tile ${c.done.includes(t) ? 'done' : ''}">${check(c.done.includes(t), 'ch-toggle', `data-id="${c.id}" data-date="${t}"`)}<div class="title"><div>${esc(L.challengeTaskFor(c, t))}</div><div class="sub muted">${esc(c.name)}</div></div></div>`).join('')}</div></div>` : ''}
        </div>
        <div class="stack">
          <!--TONIGHT--><div class="card"><div class="row between"><h2 class="label">Tonight</h2><a class="btn ghost small" href="#meals" data-act="go" data-route="meals">Meals</a></div>
            ${dinner ? `<div style="margin-top:12px;font-family:var(--display);font-size:26px">${esc(dinner.title)}</div><div class="muted">Dinner${dinner.note ? ` · ${esc(dinner.note)}` : ''}</div>` : '<div class="empty" style="margin-top:12px">No dinner planned yet</div>'}
            <div class="row between" style="margin-top:14px"><span class="muted">Grocery list</span><span class="chip sand">${groceries.got} of ${groceries.total}</span></div>${bar(groceries.pct)}

</div>
          <div class="card"><div class="row between"><h2 class="label">Bills coming up</h2><a class="btn ghost small" href="#money" data-act="go" data-route="money">Money</a></div>
            <ul class="list" style="margin-top:6px">${billsSoon.length ? billsSoon.map(b => `<li class="item">${check(false, 'bill-toggle', `data-id="${b.id}"`)}<span class="emoji" aria-hidden="true">${b.emoji || '🧾'}</span><div class="grow"><div>${esc(b.name)}</div><div class="sub">${L.relativeDays(L.daysUntil(b.due, now))}</div></div>${L.daysUntil(b.due, now) < 0 ? '<span class="chip rose">Overdue</span>' : ''}<b>${$money(b.amount)}</b></li>`).join('') : '<li class="empty">Nothing due in the next 10 days</li>'}</ul></div>
          <div class="card"><div class="row between"><h2 class="label">Goals</h2><a class="btn ghost small" href="#goals" data-act="go" data-route="goals">All</a></div>
            <div class="stack" style="margin-top:12px">${state.goals.slice(0, 3).map(g => { const p = L.goalProgress(g); return `<button class="tile" data-act="open-goal" data-id="${g.id}"><span class="emoji" aria-hidden="true">${g.emoji || '⚑'}</span><div class="title"><div class="row between"><span>${esc(g.title)}</span><span class="muted">${p.pct}%</span></div>${bar(p.pct)}</div></button>`; }).join('') || empty('goals', 'No goals yet.', `<a class="btn ghost small" href="#goals" data-act="go" data-route="goals">Set one</a>`, true)}</div></div>
        </div>
      </div>`;
  },

  // ----- Plan -----
  plan() {
    const t = today();
    const days = L.weekDays(ui.anchor);
    const head = pageHead('Plan', 'Everything for the week in one place. Tap a day to add to it.', `<button class="btn" data-act="add-plan" data-date="${ui.planView === 'day' ? L.isoDate(ui.anchor) : t}">+ Add</button>`);
    const tools = `<div class="toolbar"><div class="nav-range"><button data-act="plan-shift" data-n="-1" aria-label="Previous">${icon('chevron-left', 22)}</button><span>${ui.planView === 'day' ? ui.anchor.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }) : L.weekLabel(ui.anchor)}</span><button data-act="plan-shift" data-n="1" aria-label="Next">${icon('chevron-right', 22)}</button>${ui.planView === 'day' && L.isoDate(ui.anchor) === today() ? '<span class="chip accent">Today</span>' : ui.planView === 'week' && L.isoDate(L.startOfWeek(ui.anchor)) === L.isoDate(L.startOfWeek(new Date())) ? '<span class="chip accent">This week</span>' : '<button class="btn ghost small" data-act="plan-today">Back to today</button>'}</div>
      <div class="seg"><button class="${ui.planView === 'day' ? 'on' : ''}" data-act="plan-view" data-v="day" aria-pressed="${ui.planView === 'day'}">Day</button><button class="${ui.planView === 'week' ? 'on' : ''}" data-act="plan-view" data-v="week" aria-pressed="${ui.planView === 'week'}">Week</button></div></div>`;
    if (ui.planView === 'day') {
      const iso = L.isoDate(ui.anchor);
      const items = L.itemsWithCalendar(state.plan, state.gcal.events, iso);
      const meals = L.MEAL_SLOTS.map(s => [s, L.mealFor(state.meals, iso, s)]);
      return head + tools + `<div class="day-view"><div class="card"><div class="stack">${items.length ? items.map(planTile).join('') : '<div class="empty">Nothing on this day yet</div>'}<button class="add-link" data-act="add-plan" data-date="${iso}">+ Add</button></div></div>
        <div class="card"><h2 class="label">Meals</h2><div class="stack" style="margin-top:12px">${meals.map(([s, m]) => `<button class="tile ${m ? 'green' : ''}" data-act="edit-meal" data-date="${iso}" data-slot="${s}"><div class="title"><div class="sub muted" style="text-transform:capitalize">${s}</div><div>${m ? esc(m.title) : '<span class="faint">Add…</span>'}</div></div></button>`).join('')}</div></div></div>`;
    }
    return head + tools + `<div class="week">${days.map(d => {
      const iso = L.isoDate(d);
      const items = L.itemsWithCalendar(state.plan, state.gcal.events, iso);
      const dinner = L.mealFor(state.meals, iso, 'dinner');
      return `<div class="day ${iso === t ? 'today' : ''}"><div class="day-head"><span class="wd">${L.WEEKDAYS[(d.getDay() + 6) % 7]}</span><span class="num">${d.getDate()}</span></div>
        ${items.map(planTile).join('')}
        ${dinner ? `<button class="tile green" data-act="edit-meal" data-date="${iso}" data-slot="dinner"><span>🍲</span><span class="title">${esc(dinner.title)}</span></button>` : ''}
        <button class="add-link" data-act="add-plan" data-date="${iso}">+ Add</button></div>`; }).join('')}</div>`;
  },

  // ----- Habits -----
  habits() {
    const t = today();
    const cols = L.habitColumns(innerWidth);
    const window = L.dateWindow(ui.habitsEnd, cols);
    const first = L.fromIso(window[0]); const last = L.fromIso(window[cols - 1]);
    const label = `${first.getDate()} ${L.MONTHS[first.getMonth()]} - ${last.getDate()} ${L.MONTHS[last.getMonth()]}`;
    return pageHead('Habits', 'Tap a day when you did it. A missed day is just a gap.', `<button class="btn" data-act="edit-habit">+ Add a habit</button>`) +
      `<div class="toolbar"><div class="nav-range"><button data-act="habits-shift" data-n="${-cols}" aria-label="Previous ${cols} days">${icon('chevron-left', 22)}</button><span>${label}</span><button data-act="habits-shift" data-n="${cols}" aria-label="Next ${cols} days">${icon('chevron-right', 22)}</button></div><span class="muted">${cols} days a page</span></div>
      <div class="card habit-grid">${state.habits.length ? `<table><thead><tr><th><span class="vh">Habit</span></th>${window.map(d => `<th class="${d === t ? 'today' : ''}">${L.fromIso(d).getDate()}</th>`).join('')}<th><span class="vh">Days done</span></th></tr></thead><tbody>
        ${state.habits.map(h => `<tr><td class="name"><button data-act="edit-habit" data-id="${h.id}">${h.emoji || ''} ${esc(h.name)}</button></td>${window.map(d => `<td class="cell"><button class="${h.days.includes(d) ? 'on' : ''}" data-act="habit-toggle" data-id="${h.id}" data-date="${d}" aria-label="${esc(h.name)}, ${L.fromIso(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}" aria-pressed="${h.days.includes(d)}"></button></td>`).join('')}<td class="count">${L.habitCount(h, ui.habitsEnd, cols)} of ${cols}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Add your first habit to start the grid.</div>'}</div>
      ${state.habits.length ? `<h2 class="label" style="margin:22px 0 10px">How it's going</h2><div class="grid cols-4">${state.habits.map(h => { const weeks = [5, 4, 3, 2, 1, 0].map(w => L.habitCount(h, L.isoDate(L.addDays(L.fromIso(t), -7 * w)), 7)); return `<div class="card habit-card">${h.photo ? `<div class="cover photo" style="background-image:url(${h.photo})">${photoBtn('habit-photo', `data-id="${h.id}"`, true)}</div>` : ''}<div class="head"><span class="emoji" aria-hidden="true">${h.emoji || '✓'}</span><h3 style="font-size:18px">${esc(h.name)}</h3>${h.photo ? '' : `<button class="icon-btn" data-act="habit-photo" data-id="${h.id}" aria-label="Add a photo">${icon('camera', 20)}</button>`}</div><div style="margin-top:10px"><span class="chip">${esc(h.cadence || 'Every day')}</span> <span class="chip">${L.habitStreak(h, t)} day streak</span></div><p class="muted" style="margin:10px 0 0">${esc(h.why || '')}</p><div class="mini">${weeks.map(n => n ? `<i style="height:${Math.max(8, n / 7 * 100)}%"></i>` : '<i class="off"></i>').join('')}</div><div class="row between faint" style="font-size:11px;margin-top:4px"><span>6 weeks ago</span><span>this week</span></div></div>`; }).join('')}</div>` : ''}`;
  },

  // ----- Goals -----
  goals() {
    const sel = byId(state.goals, ui.goalId) || state.goals[0];
    const detail = sel ? goalDetail(sel) : '';
    return pageHead('Goals', 'Three to five is plenty. Small steps count.', `<button class="btn" data-act="edit-goal">+ Add a goal</button>`) +
      (state.goals.length ? `<div class="card" style="margin-bottom:16px"><div class="pill-row">${state.goals.map(g => `<button class="pill ${sel && g.id === sel.id ? 'on' : ''}" data-act="open-goal" data-id="${g.id}" aria-pressed="${!!(sel && g.id === sel.id)}">${esc(g.title)}</button>`).join('')}</div>${detail}</div>` : empty('goals', 'No goals yet. Three to five is plenty; each one gets steps or a number to reach.', `<button class="btn small" data-act="edit-goal">+ Add a goal</button>`)) +
      `<div class="grid cols-4">${state.goals.map(g => { const p = L.goalProgress(g); return `<button class="card goal-card" data-act="open-goal" data-id="${g.id}">${g.photo ? `<div class="cover photo" style="background-image:url(${g.photo})"></div>` : ''}<div class="head"><span class="emoji" aria-hidden="true">${g.emoji || '⚑'}</span><h3>${esc(g.title)}</h3></div><div class="pill-row"><span class="chip outline">${esc(g.area || 'Life')}</span><span class="chip">By ${esc(g.by || 'someday')}</span></div><p class="muted" style="margin:0">${esc(g.note || '')}</p><div class="row between"><div style="flex:1">${bar(p.pct)}</div><b>${p.pct}%</b></div><div class="muted">${p.label}</div></button>`; }).join('')}</div>`;
  },

  // ----- Challenges -----
  challenges() {
    const t = today();
    const list = ui.challengeFilter === 'all' ? state.challenges : state.challenges.filter(c => c.id === ui.challengeFilter);
    const active = state.challenges.filter(c => L.challengeProgress(c, t).active);
    return pageHead('Challenges', 'A little something every day, for a week or a month.', `<button class="btn" data-act="edit-challenge">+ New challenge</button>`) +
      `<div class="toolbar"><div class="seg"><button class="${ui.challengeFilter === 'all' ? 'on' : ''}" data-act="ch-filter" data-id="all">All</button>${state.challenges.map(c => `<button class="${ui.challengeFilter === c.id ? 'on' : ''}" data-act="ch-filter" data-id="${c.id}">${esc(c.name)}</button>`).join('')}</div></div>
      <div class="grid cols-3" style="margin-bottom:16px"><div class="card"><div class="row between"><h2 class="label">Today</h2><span class="muted">${new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</span></div><div class="stack" style="margin-top:12px">${active.length ? active.map(c => `<div class="tile ${c.done.includes(t) ? 'done' : ''}">${check(c.done.includes(t), 'ch-toggle', `data-id="${c.id}" data-date="${t}"`)}<div class="title"><div>${esc(L.challengeTaskFor(c, t))}</div><div class="sub muted">${esc(c.name)}</div></div></div>`).join('') : '<div class="empty">No challenge running today</div>'}</div></div>
      ${list.map(c => { const p = L.challengeProgress(c, t); const week = L.weekDays(new Date()).map(d => L.isoDate(d)); const days = L.challengeDays(c); return `<div class="card"><div class="row between"><button class="label" data-act="edit-challenge" data-id="${c.id}" style="text-align:left">${esc(c.name)} ✎</button><span class="muted">${p.done} of ${p.total} days</span></div>
        <div class="ch-days" style="margin:14px 0 10px">${week.map((d, i) => { const inRange = days.includes(d); const on = c.done.includes(d); const future = d > t; return `<button class="${!inRange ? 'future' : on ? '' : future ? 'future' : 'off'}" data-act="ch-toggle" data-id="${c.id}" data-date="${d}" ${!inRange ? 'disabled' : ''}><span>${L.WEEKDAYS[i][0]}</span><b>${on ? '1/1' : '0/1'}</b></button>`; }).join('')}</div>${bar(p.pct)}<div class="muted" style="margin-top:8px">${L.fromIso(c.start).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} → ${L.fromIso(days[days.length - 1]).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}${p.active ? '' : (t < c.start ? ' · starts soon' : ' · finished')}</div></div>`; }).join('')}</div>
      ${list.length ? `<div class="card"><h2 class="label">Every day of the challenge</h2><div class="grid cols-4" style="margin-top:12px">${list.flatMap(c => L.challengeDays(c).filter(d => d <= t || L.daysUntil(d, new Date()) <= 6).map(d => `<div class="tile ${c.done.includes(d) ? 'done' : ''} ${d === t ? 'blue' : ''}">${check(c.done.includes(d), 'ch-toggle', `data-id="${c.id}" data-date="${d}"`)}<div class="title"><div class="sub muted">${L.fromIso(d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} · ${esc(c.name)}</div><div>${esc(L.challengeTaskFor(c, d))}</div></div></div>`)).join('')}</div></div>` : ''}`;
  },

  // ----- Meals -----
  meals() {
    const t = today();
    const days = L.weekDays(ui.anchor);
    const dinner = L.mealFor(state.meals, t, 'dinner');
    const gp = L.groceryProgress(state.grocery);
    return pageHead('Meals', 'Plan a few meals - the grocery list writes itself.', `<button class="btn" data-act="add-grocery">+ Grocery item</button>`) +
      `<div class="toolbar"><div class="nav-range"><button data-act="plan-shift" data-n="-1" aria-label="Previous">${icon('chevron-left', 22)}</button><span>${L.weekLabel(ui.anchor)}</span><button data-act="plan-shift" data-n="1" aria-label="Next">${icon('chevron-right', 22)}</button>${L.isoDate(L.startOfWeek(ui.anchor)) === L.isoDate(L.startOfWeek(new Date())) ? '<span class="chip accent">This week</span>' : '<button class="btn ghost small" data-act="plan-today">Back to this week</button>'}</div></div>
      <div class="card"><div class="meal-grid"><div></div>${days.map(d => `<div class="mhead ${L.isoDate(d) === t ? 'today' : ''}">${L.WEEKDAYS[(d.getDay() + 6) % 7]}<b>${d.getDate()}</b></div>`).join('')}
        ${L.MEAL_SLOTS.map(slot => `<div class="slot">${slot}</div>${days.map(d => { const iso = L.isoDate(d); const m = L.mealFor(state.meals, iso, slot); const color = m ? ['blue', 'yellow', 'green', 'sand', 'taupe', 'rose'][m.title.length % 6] : ''; return m ? `<button class="tile ${color}" data-act="edit-meal" data-date="${iso}" data-slot="${slot}"><span class="title">${esc(m.title)}</span>${m.note ? `<span class="chip sand">${esc(m.note)}</span>` : ''}</button>` : `<button class="tile empty-slot" data-act="edit-meal" data-date="${iso}" data-slot="${slot}">+</button>`; }).join('')}`).join('')}</div></div>
      <div class="grid" style="grid-template-columns:1fr 2fr;margin-top:16px">
        <div class="card"><div class="row between"><h2 class="label">Tonight</h2><span class="muted">${new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' })}</span></div>${dinner ? `<div style="font-family:var(--display);font-size:30px;margin-top:12px">${esc(dinner.title)}</div><div class="muted">Dinner${dinner.note ? ` · ${esc(dinner.note)}` : ''}</div>` : '<div class="empty" style="margin-top:12px">Nothing planned. Tap a dinner slot above.</div>'}</div>
        <div class="card"><div class="row between"><h2 class="label">Grocery list</h2><span class="row"><span style="width:120px">${bar(gp.pct)}</span><span class="muted">${gp.got} of ${gp.total}</span></span></div>
          <ul class="grid cols-2 plain-list" style="gap:0 24px;margin-top:6px">${state.grocery.map(g => `<li class="list"><div class="item ${g.got ? 'done' : ''}">${check(g.got, 'grocery-toggle', `data-id="${g.id}"`)}<span class="emoji" aria-hidden="true">${g.emoji || '🛒'}</span><div class="grow"><span class="title">${esc(g.name)}</span></div><span class="muted">${esc(g.qty || '')}</span><button class="icon-btn" data-act="grocery-drop" data-id="${g.id}" aria-label="Remove item">${icon('x', 20)}</button></div></li>`).join('') || '<li class="empty">List is empty</li>'}</ul>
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
    const nowKey = L.monthKey(new Date()); const monthPos = key < nowKey ? 'past' : key > nowKey ? 'future' : 'now';
    const dim = L.daysInMonth(key); const dayOfMonth = monthPos === 'now' ? new Date().getDate() : monthPos === 'past' ? dim : 0;
    const budgetTotal = state.money.categories.reduce((a, c) => a + c.budget, 0);
    const budgetSpent = Object.values(cats).reduce((a, c) => a + c.spent, 0);
    const head = pageHead('Money', "What came in, what went out, what's left.", `<button class="btn" data-act="add-spending">+ Add spending</button>`);
    const tools = `<div class="toolbar"><div class="nav-range"><button data-act="money-shift" data-n="-1" aria-label="Previous">${icon('chevron-left', 22)}</button><span>${L.monthLabel(key)}</span><button data-act="money-shift" data-n="1" aria-label="Next">${icon('chevron-right', 22)}</button></div><div class="seg"><button class="${ui.moneyTab === 'overview' ? 'on' : ''}" data-act="money-tab" data-v="overview" aria-pressed="${ui.moneyTab === 'overview'}">Overview</button><button class="${ui.moneyTab === 'spending' ? 'on' : ''}" data-act="money-tab" data-v="spending" aria-pressed="${ui.moneyTab === 'spending'}">Spending</button></div></div>`;
    if (ui.moneyTab === 'spending') {
      return head + tools + `<div class="card"><div class="row between"><h2 class="label">Spending · ${L.monthLabel(key)}</h2><b>${$money(ms.spent)}</b></div><ul class="list" style="margin-top:6px">${spending.map(s => { const c = byId(state.money.categories, s.category); return `<li class="item"><span class="emoji" aria-hidden="true">${c?.emoji || '🧾'}</span><button class="grow" data-act="edit-spending" data-id="${s.id}" style="text-align:left"><div>${esc(s.what || c?.name || 'Spending')}</div><div class="sub">${c?.name || ''}${s.date ? ` · ${L.fromIso(s.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : ''}</div></button><b>${$money(s.amount)}</b></li>`; }).join('') || '<li class="empty">Nothing logged this month</li>'}</ul></div>`;
    }
    return head + tools + `<div class="money-grid">
      <div class="card"><div class="grid cols-2"><div><div class="row between"><h2 class="label">Left to spend</h2>${ms.incomeTotal > 0 ? `<span class="hand">${ms.left >= 0 ? "You're doing fine" : 'Over this month'}</span>` : ''}</div><div class="big" style="margin-top:10px">${$money(ms.left)}</div><div class="muted" style="margin-top:4px">${monthPos === 'future' ? (ms.incomeTotal ? `of the ${$money(ms.incomeTotal)} expected` : `nothing in yet · ${$money(ms.billsLeft)} in bills due`) : monthPos === 'past' ? (ms.incomeTotal ? `of the ${$money(ms.incomeTotal)} that came in` : 'nothing was recorded for this month') : `of the ${$money(ms.incomeTotal)} that came in this month`}</div>
          <div class="grid cols-2" style="margin-top:22px"><div><div style="font-size:22px">${$money(ms.spent)}</div><div class="muted">Spent so far</div></div><div><div style="font-size:22px">${$money(ms.billsLeft)}</div><div class="muted">Bills still to pay</div></div></div>
          <div class="ticks" style="margin-top:22px">${Array.from({ length: dim }, (_, i) => `<i class="${i < dayOfMonth ? 'on' : ''}"></i>`).join('')}</div><div class="row between muted" style="margin-top:8px"><span>${monthPos === 'now' ? `${dim - dayOfMonth} days to go` : monthPos === 'past' ? 'Month finished' : 'Not started'}</span></div>
          ${safe === null ? '' : `<div class="safe-today" style="margin-top:14px"><div class="label">Safe to spend today</div><div class="big" style="font-size:34px;margin-top:4px">${$money(safe)}</div><div class="muted">what is left, spread over the days to go</div></div>`}</div>
        <div><h2 class="label">Spent each month</h2><div class="spend-bars" style="margin-top:14px">${months.map(m => `<div class="col ${m.key === key ? 'now' : ''}"><i style="height:${Math.max(4, m.spent / maxSpend * 100)}%"></i><b>${$money(Math.round(m.spent))}</b><small>${L.monthLabel(m.key).slice(0, 3).toUpperCase()}</small></div>`).join('')}</div></div></div></div>
      <div class="card"><div class="row between"><h2 class="label">Money in</h2><button class="icon-btn" data-act="edit-income" aria-label="Add money in">${icon('plus', 20)}</button></div><div class="big" style="margin-top:10px">${$money(ms.incomeTotal)}</div><div class="muted">of about ${$money(ms.incomeExpected)} this month</div>
        <ul class="list" style="margin-top:10px">${incomes.map(i => `<li class="item">${check(i.received, 'income-toggle', `data-id="${i.id}"`)}<span class="emoji" aria-hidden="true">${i.emoji || '💼'}</span><button class="grow" data-act="edit-income" data-id="${i.id}" style="text-align:left"><div>${esc(i.name)}</div><div class="sub">${esc(i.note || '')}</div></button><span class="chip ${i.received ? 'green' : 'sand'}">${i.received ? 'Received' : 'Expected'}</span><b>+${$money(i.amount)}</b></li>`).join('') || '<li class="empty">Add what comes in</li>'}</ul></div>
      <div class="card"><div class="row between"><h2 class="label">Budget</h2><span class="row"><span class="muted">${$money(budgetTotal - budgetSpent)} left of ${$money(budgetTotal)}</span><button class="icon-btn" data-act="edit-category" aria-label="Add a category">${icon('plus', 20)}</button></span></div>
        <div class="grid cols-2" style="gap:0 24px">${state.money.categories.map(c => { const s = cats[c.id] || { budget: c.budget, spent: 0 }; const left = s.budget - s.spent; return `<button class="cat-row" data-act="edit-category" data-id="${c.id}" style="text-align:left"><span class="emoji" aria-hidden="true">${c.emoji || '•'}</span><span>${esc(c.name)}</span><span class="chip ${left < 0 ? 'rose' : 'green'}">${left < 0 ? `${$money(-left)} over` : `${$money(left)} left`}</span>${bar(L.pct(s.spent, s.budget), left < 0)}</button>`; }).join('')}</div></div>
      <div class="card"><div class="row between"><h2 class="label">Bills</h2><span class="row"><span class="muted">${$money(ms.billsLeft)} to pay</span><button class="btn ghost small" data-act="edit-bill">${icon('plus', 16)} Add a bill</button></span></div>
        <ul class="list">${bills.map(b => `<li class="item ${b.paid ? 'done' : ''}">${check(b.paid, 'bill-toggle', `data-id="${b.id}"`)}<span class="emoji" aria-hidden="true">${b.emoji || '🧾'}</span><button class="grow" data-act="edit-bill" data-id="${b.id}" style="text-align:left"><div class="title">${esc(b.name)}</div></button><span class="chip ${b.paid ? 'green' : L.daysUntil(b.due, new Date()) < 0 ? 'rose' : 'sand'}">${b.paid ? 'Paid' : L.relativeDays(L.daysUntil(b.due, new Date()))}</span><b>${$money(b.amount)}</b></li>`).join('') || `<li class="empty compact">No bills this month <button class="btn ghost small" data-act="edit-bill">+ Add a bill</button></li>`}</ul></div></div>`;
  },

  // ----- Travel -----
  travel() {
    const t = today();
    const trips = [...state.trips].sort((a, b) => a.start.localeCompare(b.start));
    const trip = byId(state.trips, ui.tripId) || trips.find(x => x.end >= t) || trips[0];
    const head = pageHead('Travel', "Your trips, the places you'd love to go, and where you've been.", `<button class="btn" data-act="edit-trip">+ Add a trip</button>`);
    if (!trip) return head + empty('travel', 'No trips yet. Add one and count the days.', `<button class="btn small" data-act="edit-trip">+ Add a trip</button>`);
    const s = L.tripSummary(trip, t);
    const cats = L.tripCategorySpend(trip);
    const fmt = iso => L.fromIso(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'long' });
    return head + `<div class="toolbar"><div class="seg">${trips.map(x => `<button class="${x.id === trip.id ? 'on' : ''}" data-act="open-trip" data-id="${x.id}">${esc(x.name)}</button>`).join('')}</div><button class="btn ghost small" data-act="edit-trip" data-id="${trip.id}">Edit trip</button></div>
      <div class="grid cols-2"><div class="trip-hero"><div class="photo-col"><div><div class="cover" style="position:relative">${trip.photo ? `<img class="tripphoto" src="${trip.photo}" alt="">` : `<div class="tripphoto" style="display:grid;place-items:center;font-size:44px">${trip.emoji || '✈️'}</div>`}${photoBtn('trip-photo', `data-id="${trip.id}"`, !!trip.photo)}</div></div><div><div class="label" style="color:var(--side-ink-2)">${s.days > 0 ? 'Upcoming' : s.days <= 0 && t <= trip.end ? 'Happening now' : 'Past trip'}</div><div class="serif trip-name">${trip.emoji || ''} ${esc(trip.name)}</div><div style="opacity:0.85">${esc(trip.country || '')} · ${fmt(trip.start)} - ${fmt(trip.end)} · ${s.nights} nights</div>
          <div class="grid cols-2" style="margin-top:16px"><div class="box"><div class="label" style="color:var(--side-ink-2)">Out</div><div style="font-size:26px">${esc(trip.out?.time || '—')}</div><div style="opacity:0.8">✈ ${fmt(trip.start)}${trip.out?.ref ? ` · ${esc(trip.out.ref)}` : ''}</div></div><div class="box"><div class="label" style="color:var(--side-ink-2)">Home</div><div style="font-size:26px">${esc(trip.home?.time || '—')}</div><div style="opacity:0.8">✈ ${fmt(trip.end)}${trip.home?.ref ? ` · ${esc(trip.home.ref)}` : ''}</div></div></div>
          ${trip.stay ? `<div style="margin-top:14px">Stay: ${esc(trip.stay)}</div>` : ''}<div style="margin-top:8px">${$money(trip.budget || 0)} budget, ${$money(s.spent)} spent so far</div></div></div>
          <div class="countdown"><div class="big">${Math.max(0, s.days)}</div><div style="opacity:0.8;margin-top:6px">${s.days > 0 ? 'days to go' : t <= trip.end ? 'days in' : 'days ago'}</div></div></div>
        <div class="card"><div class="row between"><h2 class="label">Budget</h2><span class="muted">${$money(s.spent)} spent of ${$money(trip.budget || 0)}</span></div><div class="big" style="margin-top:10px">${$money(s.left)}</div><div class="muted">left of the ${$money(trip.budget || 0)} you planned</div>
          <div class="ticks" style="margin-top:16px">${Array.from({ length: 36 }, (_, i) => `<i class="${i < Math.round(L.pct(s.spent, trip.budget) / 100 * 36) ? 'on' : ''}"></i>`).join('')}</div>
          <div class="grid cols-2" style="gap:0 24px;margin-top:8px">${(trip.categories || []).map(c => { const x = cats[c.id] || { budget: c.budget, spent: 0 }; const left = x.budget - x.spent; return `<div class="cat-row"><span class="emoji" aria-hidden="true">${c.emoji || '•'}</span><span>${esc(c.name)}</span><span class="chip ${left < 0 ? 'rose' : 'green'}">${left < 0 ? `${$money(-left)} over` : `${$money(left)} left`}</span>${bar(L.pct(x.spent, x.budget), left < 0)}</div>`; }).join('')}</div></div></div>
      <div class="grid cols-3" style="margin-top:16px">
        <div class="card"><div class="row between"><h2 class="label">Spending</h2><span class="row"><span class="muted">${$money(s.spent)} so far</span><button class="icon-btn" data-act="trip-add-spend" data-id="${trip.id}" aria-label="Add spending">${icon('plus', 20)}</button></span></div><ul class="list">${(trip.spending || []).map(x => { const c = byId(trip.categories || [], x.category); return `<li class="item"><span class="emoji" aria-hidden="true">${c?.emoji || '🧾'}</span><div class="grow"><div>${esc(x.what)}</div><div class="sub">${c?.name || ''}</div></div><b>${$money(x.amount)}</b><button class="icon-btn" data-act="trip-drop-spend" data-id="${trip.id}" data-sid="${x.id}" aria-label="Remove spending">${icon('x', 20)}</button></li>`; }).join('') || '<li class="empty">Nothing spent yet</li>'}</ul></div>
        <div class="card"><div class="row between"><h2 class="label">To do</h2><span class="muted">${s.todo} to do</span></div><ul class="list">${(trip.todo || []).map(x => `<li class="item ${x.done ? 'done' : ''}">${check(x.done, 'trip-todo-toggle', `data-id="${trip.id}" data-sid="${x.id}"`)}<div class="grow"><span class="title">${esc(x.text)}</span></div><button class="icon-btn" data-act="trip-todo-drop" data-id="${trip.id}" data-sid="${x.id}" aria-label="Remove task">${icon('x', 20)}</button></li>`).join('')}</ul><form class="row" data-form="trip-todo" data-id="${trip.id}" style="margin-top:8px"><input class="field-inline" name="text" placeholder="+ Add a task" aria-label="Add a task" enterkeyhint="done" autocomplete="off"></form></div>
        <div class="card"><div class="row between"><h2 class="label">Packing</h2><span class="muted">${s.packed} of ${s.packTotal} packed</span></div>${bar(L.pct(s.packed, s.packTotal))}<ul class="list" style="margin-top:6px">${(trip.packing || []).map(x => `<li class="item ${x.packed ? 'done' : ''}">${check(x.packed, 'trip-pack-toggle', `data-id="${trip.id}" data-sid="${x.id}"`)}<div class="grow"><span class="title">${esc(x.text)}</span></div><button class="icon-btn" data-act="trip-pack-drop" data-id="${trip.id}" data-sid="${x.id}" aria-label="Remove packing item">${icon('x', 20)}</button></li>`).join('')}</ul><form class="row" data-form="trip-pack" data-id="${trip.id}" style="margin-top:8px"><input name="text" placeholder="+ Add to pack" aria-label="Add to pack" enterkeyhint="done" autocomplete="off" class="field-inline"></form></div></div>`;
  },

  // ----- Year -----
  year() {
    const areas = state.year.areas;
    const sel = byId(areas, ui.yearArea) || areas[0];
    const n = areas.length; const cx = 240, cy = 240, R = 150, r0 = 34; const step = 360 / n;
    const wedges = areas.map((a, i) => { const a0 = i * step + 1.5, a1 = (i + 1) * step - 1.5; const r = r0 + (R - r0) * ((a.rating + 1) / 5); const rw = R + 10 + 12 * (a.weight - 1); const lab = (i + 0.5) * step; const rad = ((lab - 90) * Math.PI) / 180; const lx = cx + (R + 48) * Math.cos(rad), ly = cy + (R + 48) * Math.sin(rad); return `<path class="area ${a.id === sel.id ? 'sel' : ''}" d="${L.wedgePath(cx, cy, r0, r, a0, a1)}" data-act="year-area" data-id="${a.id}"/><path class="ring" d="${L.wedgePath(cx, cy, rw, rw, a0, a1).split('L')[0]}"/><text x="${lx}" y="${ly}" text-anchor="middle" data-act="year-area" data-id="${a.id}" aria-hidden="true">${a.emoji}</text><text x="${lx}" y="${ly + 18}" text-anchor="middle" data-act="year-area" data-id="${a.id}">${esc(a.name)}</text>${a.focus ? `<text class="focus" x="${lx}" y="${ly + 32}" text-anchor="middle" data-act="year-area" data-id="${a.id}">FOCUS</text>` : ''}`; }).join('');
    return pageHead('Your year', 'Rate how each area of life is going, and pick what matters most this year.', `<div class="row"><span class="muted">Word of the year</span><button class="btn ghost" data-act="year-word">${esc(state.year.word || 'Pick one')}</button></div>`) +
      `<div class="year-grid"><div class="card"><h2 class="label">Life wheel</h2><svg class="wheel" viewBox="0 0 480 480"><circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="var(--line)"/><circle cx="${cx}" cy="${cy}" r="${(R + r0) / 2}" fill="none" stroke="var(--line)"/>${wedges}</svg><div class="row muted" style="justify-content:center;gap:20px;font-size:13px"><span>Filled: how it is now</span><span>Dashed: how much it matters</span><span>Focus: this year's priorities</span></div></div>
      <div class="card"><div class="year-area-btns" style="margin-bottom:14px">${areas.map(a => `<button class="pill ${a.id === sel.id ? 'on' : ''}" data-act="year-area" data-id="${a.id}">${a.emoji} ${esc(a.name)}</button>`).join('')}</div>
        <div class="row between"><h2 class="serif" style="font-size:36px">${sel.emoji} ${esc(sel.name)}</h2><button class="btn ghost small ${sel.focus ? 'on' : ''}" data-act="year-focus" data-id="${sel.id}">${sel.focus ? 'A focus this year' : 'Make it a focus'}</button></div>
        <button class="add-link" data-act="year-want" data-id="${sel.id}" style="font-size:17px;padding-left:0">${sel.want ? esc(sel.want) : '<span class="faint">What would make this great? Tap to write it.</span>'}</button>
        <h2 class="label" style="margin:16px 0 8px">How is it right now?</h2><div class="rating">${L.WHEEL_RATINGS.map((r, i) => `<button class="${sel.rating === i ? 'on' : ''}" data-act="year-rate" data-id="${sel.id}" data-v="${i}">${['☹', '😐', '🙂', '😊', '😄'][i]}<div>${r}</div></button>`).join('')}</div>
        <h2 class="label" style="margin:16px 0 8px">How much does it matter this year?</h2><div class="rating">${L.WHEEL_WEIGHTS.map((w, i) => `<button class="${sel.weight === i + 1 ? 'on' : ''}" data-act="year-weight" data-id="${sel.id}" data-v="${i + 1}">${w}</button>`).join('')}</div>
        <h2 class="label" style="margin:16px 0 8px">What isn't working?</h2><button class="tile" data-act="year-blocker" data-id="${sel.id}" style="min-height:80px;align-items:flex-start">${sel.blocker ? esc(sel.blocker) : '<span class="faint">Tap to note it</span>'}</button></div></div>
      <div class="card" style="margin-top:16px"><div class="row between"><h2 class="label">Vision board <span class="muted" style="letter-spacing:0;text-transform:none;font-size:14px;margin-left:8px">Photos of the year you want. Tap the empty tile to add one.</span></h2><span class="hand">${esc(state.year.word || '')}</span></div>
        <div class="board" style="margin-top:12px">${(state.year.board || []).map((src, i) => `<div class="shot"><img src="${src}" alt=""><button class="x" data-act="board-drop" data-i="${i}" aria-label="Remove photo">${icon('x', 18)}</button></div>`).join('')}${(state.year.board || []).length < 12 ? `<button class="add" data-act="board-add">${icon('camera', 22)}<span>Add a photo</span></button>` : ''}</div></div>`;
  },

  // ----- Routines -----
  routines() {
    const t = today();
    const groups = [['morning', 'Morning'], ['evening', 'Evening'], ['anytime', 'Any time'], ['weekly', 'Weekly']];
    return pageHead('Routines', 'The same few steps, most days. Tick them as you go, they reset tomorrow.', `<button class="btn" data-act="edit-routine">+ New routine</button>`) +
      (state.routines.length ? `<div class="grid cols-3">${groups.flatMap(([w, label]) => state.routines.filter(r => r.when === w).map(r => { const p = L.routineProgress(r, t); const done = L.routineDone(r, t); const streak = (() => { let n = 0; let c = L.fromIso(t); while (L.routineProgress(r, L.isoDate(c)).complete) { n++; c = L.addDays(c, -1); } return n; })(); return `<div class="card"><div class="row between"><h2 class="label">${label}</h2><span class="chip ${p.complete ? 'green' : 'sand'}">${p.complete ? 'Done today' : `${p.done} of ${p.total}`}</span></div>
        <div class="row" style="margin-top:10px"><span class="emoji" aria-hidden="true">${r.emoji || '☀'}</span><h3 style="font-size:20px;flex:1">${esc(r.name)}</h3><button class="icon-btn" data-act="edit-routine" data-id="${r.id}" aria-label="Edit routine">${icon('pencil', 20)}</button></div>${bar(p.pct)}
        <ul class="list" style="margin-top:6px">${(r.steps || []).map(st => `<li class="item ${done.includes(st.id) ? 'done' : ''}">${check(done.includes(st.id), 'routine-step', `data-id="${r.id}" data-sid="${st.id}"`)}<div class="grow"><span class="title">${esc(st.text)}</span></div></li>`).join('')}</ul>
        <form class="row" data-form="routine-step" data-id="${r.id}" style="margin-top:8px"><input name="text" placeholder="+ Add a step" aria-label="Add a step" enterkeyhint="done" autocomplete="off" class="field-inline"></form>
        ${streak ? `<div class="muted" style="margin-top:10px">${streak} day${streak === 1 ? '' : 's'} in a row</div>` : ''}</div>`; })).join('')}</div>` : empty('routines', 'No routines yet. A morning one is a good start.', `<button class="btn small" data-act="edit-routine">+ New routine</button>`));
  },

  // ----- Projects -----
  projects() {
    const cols = [['active', 'Doing'], ['idea', 'Someday'], ['done', 'Done']];
    return pageHead('Projects', 'Bigger than a task, smaller than a goal. One card each.', `<button class="btn" data-act="edit-project">+ New project</button>`) +
      `<div class="kanban">${cols.map(([st, label]) => { const list = state.projects.filter(p => p.status === st); return `<div><div class="col-head"><h2 class="label">${label}</h2><span class="muted">${list.length}</span></div><div class="stack">${list.map(p => { const done = p.tasks.filter(x => x.done).length; const open = p.tasks.filter(x => !x.done); return `<div class="card goal-card"><div class="row"><span class="emoji" aria-hidden="true">${p.emoji || '▣'}</span><h3 style="flex:1">${esc(p.name)}</h3>${ring(L.pct(done, p.tasks.length), 34)}<button class="icon-btn" data-act="edit-project" data-id="${p.id}" aria-label="Edit project">${icon('pencil', 20)}</button></div>
          <div class="pill-row">${p.area ? `<span class="chip outline">${esc(p.area)}</span>` : ''}${p.due ? `<span class="chip ${L.daysUntil(p.due, new Date()) < 0 && st !== 'done' ? 'rose' : ''}">${st === 'done' ? 'Finished' : L.relativeDays(L.daysUntil(p.due, new Date()))}</span>` : ''}</div>
          ${p.note ? `<p class="muted" style="margin:0">${esc(p.note)}</p>` : ''}<div class="row between"><div style="flex:1">${bar(L.pct(done, p.tasks.length))}</div><span class="muted">${done} of ${p.tasks.length}</span></div>
          <ul class="list">${p.tasks.map(x => `<li class="item ${x.done ? 'done' : ''}" style="min-height:40px;padding:6px 0">${check(x.done, 'project-task', `data-id="${p.id}" data-sid="${x.id}"`)}<div class="grow"><span class="title">${esc(x.text)}</span></div><button class="icon-btn" data-act="project-task-drop" data-id="${p.id}" data-sid="${x.id}" aria-label="Remove task">${icon('x', 20)}</button></li>`).join('')}</ul>
          <form class="row" data-form="project-task" data-id="${p.id}"><input class="field-inline" name="text" placeholder="+ Add a task" aria-label="Add a task" enterkeyhint="done" autocomplete="off"></form>
          <div class="row">${st !== 'done' ? `<button class="btn ghost small" data-act="project-status" data-id="${p.id}" data-v="done">Mark done</button>` : `<button class="btn ghost small" data-act="project-status" data-id="${p.id}" data-v="active">Reopen</button>`}${st === 'idea' ? `<button class="btn small" data-act="project-status" data-id="${p.id}" data-v="active">Start it</button>` : ''}${st === 'active' && open.length === 0 && p.tasks.length ? '<span class="chip green">All tasks done</span>' : ''}</div></div>`; }).join('') || '<div class="empty">Nothing here</div>'}</div></div>`; }).join('')}</div>`;
  },

  // ----- Notes -----
  notes() {
    const sorted = [...state.notes].sort((a, b) => (b.pinned - a.pinned) || (b.at || '').localeCompare(a.at || ''));
    return pageHead('Notes', 'The fridge door, without the magnets. Tap a note to edit it.', `<button class="btn" data-act="edit-note">+ New note</button>`) +
      (sorted.length ? `<div class="grid cols-4">${sorted.map(n => `<button class="sticky ${n.color || 'yellow'}" data-act="edit-note" data-id="${n.id}"><div class="row between"><h3>${esc(n.title || 'Untitled')}</h3>${n.pinned ? '<span>📌</span>' : ''}</div><div class="body">${esc(n.body || '')}</div><div class="faint" style="font-size:12px">${n.at ? L.fromIso(n.at.slice(0, 10)).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : ''}</div></button>`).join('')}</div>` : empty('notes', 'No notes yet. Wifi password, the plumber’s number, gift ideas.', `<button class="btn small" data-act="edit-note">+ New note</button>`));
  },

  // ----- Reset -----
  reset() {
    const r = state.reset; const p = L.resetProgress(r); const t = today();
    const groups = [...new Set(r.items.map(i => i.group || 'Reset'))];
    const since = r.lastReset ? L.daysSince(r.lastReset, new Date()) : null;
    return pageHead('Reset', 'Once a week: tidy the house, the admin and your head. Then start fresh.', `<button class="btn" data-act="edit-reset-item">+ Add to the list</button>`) +
      `<div class="grid" style="grid-template-columns:2fr 1fr"><div class="card"><div class="row between"><h2 class="label">This week's reset</h2><span class="row"><span style="width:140px">${bar(p.pct)}</span><span class="muted">${p.done} of ${p.total}</span></span></div>
        <div class="grid cols-3" style="margin-top:12px;align-items:start">${groups.map(g => `<div><h2 class="label" style="margin-bottom:6px">${esc(g)}</h2><ul class="list">${r.items.filter(i => (i.group || 'Reset') === g).map(i => `<li class="item ${i.done ? 'done' : ''}">${check(i.done, 'reset-toggle', `data-id="${i.id}"`)}<button class="grow" data-act="edit-reset-item" data-id="${i.id}" style="text-align:left"><span class="title">${esc(i.text)}</span></button></li>`).join('')}</ul></div>`).join('')}</div>
        <div class="row" style="margin-top:18px;justify-content:space-between"><span class="muted">${since === null ? 'No reset finished yet' : since === 0 ? 'Reset finished today' : `Last reset ${since} day${since === 1 ? '' : 's'} ago`}</span><button class="btn" data-act="reset-finish">Finish this reset ↺</button></div></div>
      <div class="stack"><div class="card"><h2 class="label">Wins this week</h2><button class="tile" data-act="reset-text" data-k="wins" style="margin-top:10px;min-height:70px">${r.wins ? esc(r.wins) : '<span class="faint">What went well? Tap to write.</span>'}</button><h2 class="label" style="margin-top:14px">One thing to drop</h2><button class="tile" data-act="reset-text" data-k="drop" style="margin-top:10px;min-height:70px">${r.drop ? esc(r.drop) : '<span class="faint">What is not earning its place?</span>'}</button></div>
        <div class="card"><h2 class="label">Past resets</h2><ul class="list" style="margin-top:4px">${(r.history || []).slice(0, 6).map(h => `<li class="item"><div class="grow"><div>${L.fromIso(h.date).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} · ${h.done} of ${h.total}</div>${h.wins ? `<div class="sub">Win: ${esc(h.wins)}</div>` : ''}${h.drop ? `<div class="sub">Dropped: ${esc(h.drop)}</div>` : ''}</div></li>`).join('') || '<li class="empty">Finish a reset to see it here</li>'}</ul></div></div></div>`;
  },

  // ----- Bucket list -----
  bucket() {
    const done = state.bucket.filter(b => b.done); const open = state.bucket.filter(b => !b.done);
    const card = b => `<div class="card goal-card"><div class="row">${check(b.done, 'bucket-toggle', `data-id="${b.id}"`)}<span class="emoji" aria-hidden="true" style="width:44px;height:44px;font-size:24px">${b.emoji || '☆'}</span><button data-act="edit-bucket" data-id="${b.id}" style="flex:1;text-align:left"><h3 class="${b.done ? 'title' : ''}">${esc(b.text)}</h3></button><button class="icon-btn" data-act="edit-bucket" data-id="${b.id}" aria-label="Edit">${icon('pencil', 20)}</button></div><div class="pill-row">${b.category ? `<span class="chip outline">${esc(b.category)}</span>` : ''}${b.done && b.when ? `<span class="chip green">Done ${L.fromIso(b.when).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}</span>` : ''}</div>${b.note ? `<p class="muted" style="margin:0">${esc(b.note)}</p>` : ''}</div>`;
    return pageHead('Bucket list', `Things to do once in this life. ${done.length} of ${state.bucket.length} ticked.`, `<button class="btn" data-act="edit-bucket">+ Add a dream</button>`) +
      `<div class="card flat" style="margin-bottom:16px;display:flex;align-items:center;gap:16px"><div class="big" style="font-size:40px">${done.length}</div><div style="flex:1"><div class="muted">of ${state.bucket.length} done</div>${bar(L.pct(done.length, state.bucket.length))}</div></div>
      ${state.bucket.length ? '' : empty('bucket', 'An empty list is a good start. Add the things you want to do once in this life.', `<button class="btn small" data-act="edit-bucket">+ Add a dream</button>`)}<div class="grid cols-3">${open.map(card).join('')}</div>${done.length ? `<h2 class="label" style="margin:22px 0 10px">Done</h2><div class="grid cols-3">${done.map(card).join('')}</div>` : ''}`;
  },

  // ----- Workouts -----
  workouts() {
    const t = today(); const days = L.weekDays(ui.anchor); const target = state.settings.workoutTarget || 3;
    const st = L.workoutWeekStats(state.workouts, ui.anchor, target);
    const weeks = [3, 2, 1, 0].map(n => L.workoutWeekStats(state.workouts, L.addDays(L.startOfWeek(new Date()), -7 * n), target));
    const types = {}; for (const w of state.workouts.filter(w => w.done)) types[w.type || 'Other'] = (types[w.type || 'Other'] || 0) + 1;
    return pageHead('Workouts', 'Plan the week, tick what you did. Minutes add up.', `<button class="btn" data-act="edit-workout" data-date="${t}">+ Add a workout</button>`) +
      `<div class="toolbar"><div class="nav-range"><button data-act="plan-shift" data-n="-1" aria-label="Previous">${icon('chevron-left', 22)}</button><span>${L.weekLabel(ui.anchor)}</span><button data-act="plan-shift" data-n="1" aria-label="Next">${icon('chevron-right', 22)}</button>${L.isoDate(L.startOfWeek(ui.anchor)) === L.isoDate(L.startOfWeek(new Date())) ? '<span class="chip accent">This week</span>' : '<button class="btn ghost small" data-act="plan-today">Back to this week</button>'}</div><div class="row"><span class="chip ${st.done >= target ? 'green' : 'sand'}">${st.done} of ${target} this week</span><span class="chip outline">${st.minutes} min</span></div></div>
      <div class="card"><div class="wk-strip">${days.map(d => { const iso = L.isoDate(d); const list = state.workouts.filter(w => w.date === iso); return `<div class="slot ${iso === t ? 'today' : ''}"><div class="wd"><span>${L.WEEKDAYS[(d.getDay() + 6) % 7]}</span><span>${d.getDate()}</span></div>${list.map(w => `<div class="tile ${w.done ? 'green done' : 'blue'}" style="padding:8px 10px">${check(w.done, 'workout-toggle', `data-id="${w.id}"`)}<button class="title" data-act="edit-workout" data-id="${w.id}" style="text-align:left;font-size:14px">${esc(w.title)}<div class="sub muted" style="font-size:12px">${esc(w.type || '')}${w.minutes ? ` · ${w.minutes} min` : ''}</div></button></div>`).join('')}<button class="add-link" data-act="edit-workout" data-date="${iso}" style="padding:6px 8px;font-size:13px">+ Add</button></div>`; }).join('')}</div></div>
      <div class="grid cols-2" style="margin-top:16px"><div class="card"><h2 class="label">Last four weeks</h2><div class="spend-bars" style="height:120px;margin-top:12px">${weeks.map((w, i) => `<div class="col ${i === 3 ? 'now' : ''}"><i style="height:${Math.max(6, L.pct(w.done, Math.max(target, w.done)))}%"></i><b>${w.done}</b><small>${i === 3 ? 'THIS' : `${3 - i} AGO`}</small></div>`).join('')}</div><div class="muted" style="margin-top:8px">Target ${target} a week · change it in Settings</div></div>
      <div class="card"><h2 class="label">What you do most</h2><ul class="list" style="margin-top:4px">${Object.entries(types).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<li class="item"><div class="grow">${esc(k)}</div><span class="chip sand">${n} session${n === 1 ? '' : 's'}</span></li>`).join('') || '<li class="empty">Tick a workout to see it here</li>'}</ul></div></div>`;
  },

  // ----- Library -----
  library() {
    const year = new Date().getFullYear(); const c = L.libraryCounts(state.library, year);
    const stars = n => `<span class="stars">${[1, 2, 3, 4, 5].map(i => `<span class="${i <= n ? '' : 'off'}">★</span>`).join('')}</span>`;
    return pageHead('Library', 'Books, shows, films and podcasts: up next, in progress, finished.', `<button class="btn" data-act="edit-library">+ Add</button>`) +
      `<div class="row" style="gap:10px;margin-bottom:14px"><span class="chip green">${c.finishedThisYear} finished in ${year}</span>${Object.entries(c.byType).map(([k, n]) => `<span class="chip outline">${n} ${esc(k.toLowerCase())}${n === 1 ? '' : 's'}</span>`).join('')}</div>
      <div class="kanban">${L.LIBRARY_STATUS.map(([st, label]) => { const list = state.library.filter(i => i.status === st).sort((a, b) => (b.finished || '').localeCompare(a.finished || '')); return `<div><div class="col-head"><h2 class="label">${label}</h2><span class="muted">${list.length}</span></div><div class="stack">${list.map(i => `<div class="card goal-card" style="padding:16px"><button class="row" data-act="edit-library" data-id="${i.id}" style="text-align:left;width:100%"><span class="emoji" aria-hidden="true">${{ Book: '📖', Show: '📺', Film: '🎬', Podcast: '🎧', Game: '🎮' }[i.type] || '📚'}</span><div style="flex:1;min-width:0"><h3 style="font-size:16px">${esc(i.title)}</h3><div class="muted" style="font-size:13px">${esc(i.by || '')}</div></div><span class="icon-btn" aria-hidden="true">${icon('pencil', 20)}</span></button>${i.status === 'done' ? `<div class="row between">${stars(i.rating || 0)}<span class="faint" style="font-size:12px">${i.finished ? L.fromIso(i.finished).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : ''}</span></div>` : i.note ? `<div class="chip sand">${esc(i.note)}</div>` : ''}${st !== 'done' ? `<div class="row"><button class="btn ghost small" data-act="library-status" data-id="${i.id}" data-v="${st === 'queue' ? 'now' : 'done'}">${st === 'queue' ? 'Start' : 'Finished ✓'}</button></div>` : ''}</div>`).join('') || '<div class="empty">Empty shelf</div>'}</div></div>`; }).join('')}</div>`;
  },

  // ----- Learning -----
  learning() {
    return pageHead('Learning', 'Courses, languages, skills. One lesson at a time.', `<button class="btn" data-act="edit-learning">+ Add something</button>`) +
      (state.learning.length ? `<div class="grid cols-3">${state.learning.map(c => { const p = L.learningProgress(c); return `<div class="card goal-card"><div class="row"><span class="emoji" aria-hidden="true" style="width:48px;height:48px;font-size:26px;border-radius:14px">${c.emoji || '✎'}</span><div style="flex:1"><h3>${esc(c.name)}</h3><div class="muted">${esc(c.kind || '')}</div></div>${ring(p.pct, 40)}<button class="icon-btn" data-act="edit-learning" data-id="${c.id}" aria-label="Edit">${icon('pencil', 20)}</button></div>
        <div class="row" style="align-items:baseline;gap:10px"><span class="big" style="font-size:40px">${p.done}</span><span class="muted">of ${p.total} ${c.kind === 'Language' ? 'lessons' : c.kind === 'Skill' ? 'sessions' : 'lessons'}</span><span style="margin-left:auto">${p.pct}%</span></div>${bar(p.pct)}
        ${c.next ? `<div class="tile blue"><span class="title">Next: ${esc(c.next)}</span></div>` : ''}${c.note ? `<p class="muted" style="margin:0">${esc(c.note)}</p>` : ''}
        <div class="row"><button class="btn small" data-act="learning-plus" data-id="${c.id}">+1 done</button>${p.done > 0 ? `<button class="btn ghost small" data-act="learning-minus" data-id="${c.id}">−1</button>` : ''}${p.total && p.done >= p.total ? '<span class="chip green">Complete 🎉</span>' : ''}</div></div>`; }).join('')}</div>` : empty('learning', 'Nothing on the go. Add a course or a skill.', `<button class="btn small" data-act="edit-learning">+ Add something</button>`));
  },

  // ----- Household -----
  household() {
    const t = today(); const rows = state.chores.map(c => ({ c, s: L.choreStatus(c, t) })).sort((a, b) => a.s.daysOver < b.s.daysOver ? 1 : -1);
    const due = rows.filter(r => r.s.state !== 'ok'); const ok = rows.filter(r => r.s.state === 'ok');
    const row = ({ c, s }) => `<li class="item">${check(false, 'chore-done', `data-id="${c.id}"`)}<span class="emoji" aria-hidden="true">${c.emoji || '🧹'}</span><button class="grow" data-act="edit-chore" data-id="${c.id}" style="text-align:left"><div>${esc(c.name)}</div><div class="sub">${L.everyLabel(c.every)}${c.who ? ` · ${esc(c.who)}` : ''}${c.lastDone ? ` · last ${L.fromIso(c.lastDone).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : ''}</div></button><span class="chip ${s.state === 'overdue' ? 'rose' : s.state === 'due' ? 'yellow' : 'green'}">${s.label}</span></li>`;
    return pageHead('Household', 'Chores and home upkeep on a rhythm. Tick the circle when it is done and the clock restarts.', `<button class="btn" data-act="edit-chore">+ Add a chore</button>`) +
      `<div class="grid" style="grid-template-columns:1fr 1fr"><div class="card"><div class="row between"><h2 class="label">Due now</h2><span class="chip ${due.length ? 'rose' : 'green'}">${due.length}</span></div><ul class="list">${due.map(row).join('') || '<li class="empty compact"><span>All caught up.</span></li>'}</ul></div>
      <div class="card"><div class="row between"><h2 class="label">Coming up</h2><span class="muted">${ok.length}</span></div><ul class="list">${ok.sort((a, b) => a.s.nextDue.localeCompare(b.s.nextDue)).map(row).join('') || '<li class="empty">Nothing scheduled</li>'}</ul></div></div>`;
  },

  // ----- People -----
  people() {
    const now = new Date();
    const list = [...state.people].map(p => ({ p, bd: L.nextBirthday(p.birthday, now), ct: L.contactStatus(p, now) }));
    const birthdays = list.filter(x => x.bd !== null && x.bd <= 60).sort((a, b) => a.bd - b.bd);
    const overdue = list.filter(x => x.ct.over !== null && x.ct.over > 0).sort((a, b) => b.ct.over - a.ct.over);
    return pageHead('People', 'The ones who matter. Birthdays, how long since you spoke, and what they would love.', `<button class="btn" data-act="edit-person">+ Add someone</button>`) +
      `<div class="grid cols-2" style="margin-bottom:16px"><div class="card"><h2 class="label">Birthdays coming up</h2><ul class="list">${birthdays.map(({ p, bd }) => { const age = L.turningAge(p.birthday, now); return `<li class="item"><span class="emoji" aria-hidden="true">${icon('cake', 20)}</span><div class="grow"><div>${esc(p.name)}${age ? ` turns ${age}` : ''}</div><div class="sub">${L.fromIso(L.isoDate(L.addDays(now, bd))).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}${p.gifts ? ` · Gift idea: ${esc(p.gifts)}` : ''}</div></div><span class="chip ${bd <= 7 ? 'rose' : 'sand'}">${L.relativeDays(bd)}</span></li>`; }).join('') || '<li class="empty">None in the next two months</li>'}</ul></div>
      <div class="card"><h2 class="label">Time to reach out</h2><ul class="list">${overdue.map(({ p, ct }) => `<li class="item"><span class="emoji" aria-hidden="true">${p.emoji || '☺'}</span><div class="grow"><div>${esc(p.name)}</div><div class="sub">${ct.label} · you aimed for every ${p.every} days</div></div><button class="btn ghost small" data-act="person-contact" data-id="${p.id}">Spoke today</button></li>`).join('') || '<li class="empty">You are on top of it</li>'}</ul></div></div>
      <div class="grid cols-4">${list.length ? '' : empty('people', 'Nobody here yet. Add the people who matter, with birthdays and how often you want to talk.', `<button class="btn small" data-act="edit-person">+ Add someone</button>`)}${list.map(({ p, bd, ct }) => `<div class="card person"><div class="top">${p.photo ? `<img class="avatar" src="${p.photo}" alt="">` : `<span class="emoji" aria-hidden="true">${p.emoji || '☺'}</span>`}<div style="flex:1"><h3 style="font-size:18px">${esc(p.name)}</h3><div class="muted" style="font-size:13px">${esc(p.relation || '')}${bd !== null ? ` · 🎂 ${L.relativeDays(bd).toLowerCase()}` : ''}</div></div><button class="icon-btn" data-act="edit-person" data-id="${p.id}" aria-label="Edit person">${icon('pencil', 20)}</button></div>
        <div class="row between"><span class="muted">Last catch-up</span><span class="chip ${ct.over > 0 ? 'rose' : 'green'}">${ct.label}</span></div>${p.note ? `<p class="muted" style="margin:0;font-size:14px">${esc(p.note)}</p>` : ''}${p.gifts ? `<div class="chip yellow">${icon('gift', 14)} ${esc(p.gifts)}</div>` : ''}<div class="row"><button class="btn ghost small" data-act="person-contact" data-id="${p.id}">Spoke today</button><button class="icon-btn" data-act="person-photo" data-id="${p.id}" aria-label="${p.photo ? 'Change photo' : 'Add a photo'}">${icon('camera', 20)}</button></div></div>`).join('')}</div>`;
  },

  // ----- Settings -----
  settings() {
    const s = state.settings;
    const size = (() => { try { return Math.round((localStorage.getItem(STORAGE_KEY) || '').length / 1024); } catch { return 0; } })();
    const setup = s.showSeed ? `<div class="card flat" style="margin-bottom:16px"><div class="row between"><div><h2 class="label">Set up this hub</h2><div class="muted" style="margin-top:4px">Four steps, in order. The sample data stays until step 3.</div></div></div><div class="row" style="margin-top:12px;flex-wrap:wrap"><button class="btn ghost small" data-act="set-name">1 · Name ${s.name && s.name !== 'our home' ? '✓' : ''}</button><a class="btn ghost small" href="#settings" data-act="scroll-to" data-sel=".themes">2 · Pick a look</a><button class="btn small" data-act="reset-empty">3 · Clear sample data</button><a class="btn ghost small" href="#settings" data-act="scroll-to" data-sel="[data-act=toggle-night]">4 · Night and screensaver</a></div></div>` : '';
    return pageHead('Settings', 'This hub lives on this tablet. Back it up now and then.') + setup + `<div class="card" style="margin-bottom:16px"><h2 class="label">Look</h2><div class="themes">${L.THEMES.map(t => `<button class="theme-opt ${state.settings.theme === t.id ? 'on' : ''}" data-act="set-theme" data-v="${t.id}" aria-pressed="${state.settings.theme === t.id}"><div class="sw" style="background:${t.sw[1]}"><div class="a" style="background:${t.sw[0]}"></div><div class="b"><i style="background:${t.sw[2]}"></i><i style="background:${t.sw[3]}"></i></div></div><div class="nm">${t.name}<small>${t.blurb}</small></div></button>`).join('')}</div></div><div class="settings-grid">
      <!--WALLPAPER--><div class="card" style="grid-column:1 / -1"><h2 class="label">Wallpaper</h2><div class="wall-opts">${L.WALLPAPERS.map(w => `<button class="wall-opt ${s.wallpaper === w.id ? 'on' : ''}" data-act="set-wallpaper" data-v="${w.id}" aria-pressed="${s.wallpaper === w.id}"><div class="sw" style="${w.id === 'photo' ? (s.wallpaperPhoto ? `background-image:url(${s.wallpaperPhoto})` : '') : w.css ? `background:${w.css}` : 'background:var(--bg)'}">${w.id === 'photo' && !s.wallpaperPhoto ? icon('camera', 22) : ''}${w.id === 'none' ? icon('x', 20) : ''}</div><div class="nm">${w.name}</div></button>`).join('')}</div>
        ${s.wallpaper === 'photo' ? `<div class="row" style="margin-top:10px"><button class="btn ghost small photo-btn" data-act="wallpaper-photo">${icon('camera', 16)} ${s.wallpaperPhoto ? 'Change photo' : 'Choose a photo'}</button>${s.wallpaperPhoto ? `<button class="btn ghost small" data-act="wallpaper-photo-drop">Remove photo</button>` : ''}</div>` : ''}
        ${s.wallpaper !== 'none' ? (() => { const f = L.effectiveFade(s); return `<div class="kv" style="margin-top:8px"><span>Fade the wallpaper<br><span class="sub muted">${f.floor ? `This wallpaper fights the ${esc(L.THEMES.find(t => t.id === s.theme)?.name || 'look')} look's text, so it fades at least ${f.floor}% to stay readable.` : 'More fade keeps text easy to read.'}</span></span><label class="range"><input type="range" min="${f.floor}" max="85" step="5" value="${f.fade}" data-live="wallpaperDim" aria-label="Wallpaper fade"><output>${f.fade}%</output></label></div>`; })() : ''}
        <div class="kv"><span>Glass<br><span class="sub muted">How see-through the cards are. Solid is best in bright daylight.</span></span><div class="seg">${L.GLASS_LEVELS.map(g => `<button class="${(s.glass || 'medium') === g.id ? 'on' : ''}" data-act="set-glass" data-v="${g.id}" aria-pressed="${(s.glass || 'medium') === g.id}">${g.name}</button>`).join('')}</div></div>
        <div class="kv"><span>Screensaver by day<br><span class="sub muted">Starts after the tablet sits untouched. At night the dark clock above takes over.</span></span><div class="seg">${L.SCREENSAVER_AFTER.map(([v, lab]) => `<button class="${Number(s.screensaverAfter || 0) === v ? 'on' : ''}" data-act="set-ss-after" data-v="${v}" aria-pressed="${Number(s.screensaverAfter || 0) === v}">${lab}</button>`).join('')}</div></div>
        ${Number(s.screensaverAfter || 0) ? `<div class="kv"><span>Screensaver shows</span><div class="seg">${L.SCREENSAVER_MODES.map(([v, lab]) => `<button class="${(s.screensaverMode || 'clock') === v ? 'on' : ''}" data-act="set-ss-mode" data-v="${v}" aria-pressed="${(s.screensaverMode || 'clock') === v}">${lab}</button>`).join('')}</div></div><div class="row" style="margin-top:6px"><button class="btn ghost small" data-act="ss-preview">Preview now</button><span class="muted">${L.collectPhotos(state).length} photo${L.collectPhotos(state).length === 1 ? '' : 's'} in the slideshow</span></div>` : ''}</div>
      <div class="card"><h2 class="label">Household</h2><div class="kv"><span>Greeting name<br><span class="sub muted">Shown on the Home page.</span></span><button class="btn ghost small" data-act="set-name">${esc(s.name || 'our home')}</button></div><div class="kv"><span>Currency symbol</span><button class="btn ghost small" data-act="set-currency">${esc(cur())}</button></div>
        <div class="kv"><span>Screen goes dark at night<br><span class="sub muted">A dim clock from ${esc(s.nightStart)} to ${esc(s.nightEnd)}. Any tap wakes it.</span></span><button class="switch ${s.nightDim ? 'on' : ''}" data-act="toggle-night" role="switch" aria-checked="${!!s.nightDim}" aria-label="Dim the screen at night"></button></div><div class="kv"><span>Night hours</span><button class="btn ghost small" data-act="set-night">${esc(s.nightStart)} – ${esc(s.nightEnd)}</button></div>
        <div class="kv"><span>Clock</span><div class="seg"><button class="${!s.hourCycle || s.hourCycle === 'auto' ? 'on' : ''}" data-act="set-clock" data-v="auto" aria-pressed="${!s.hourCycle || s.hourCycle === 'auto'}">Device</button><button class="${s.hourCycle === '12' ? 'on' : ''}" data-act="set-clock" data-v="12" aria-pressed="${s.hourCycle === '12'}">12h</button><button class="${s.hourCycle === '24' ? 'on' : ''}" data-act="set-clock" data-v="24" aria-pressed="${s.hourCycle === '24'}">24h</button></div></div>
        <div class="kv"><span>Workouts a week</span><button class="btn ghost small" data-act="set-workout-target">${state.settings.workoutTarget || 3}</button></div>
        <div class="kv"><span>Full screen</span><button class="btn ghost small" data-act="fullscreen">Enter</button></div></div>
      <div class="card" style="grid-column:1 / -1"><h2 class="label">Connections</h2>
        ${(() => { const g = s.google || {}; const st = L.syncStatus({ ...g, ...state.gcal }); return `<div class="kv"><span>Google Calendar<br><span class="sub muted">${g.url ? `${st.label}${state.gcal.calendars && state.gcal.calendars.length ? ` · ${esc(state.gcal.calendars.join(', '))}` : ''} · ${state.gcal.events.length} events in the next two weeks, shown read-only on Plan and Home.` : 'Show your Google events on Plan and Home, read-only, with no sign-in on the tablet.'}</span></span><span class="row">${g.url ? `<span class="chip ${st.state === 'ok' ? 'green' : st.state === 'error' ? 'rose' : 'yellow'}">${st.state === 'ok' ? 'Connected' : st.state === 'error' ? 'Problem' : 'Syncing'}</span><button class="btn ghost small" data-act="gcal-sync">Sync now</button><button class="btn ghost small" data-act="gcal-setup">Change</button><button class="btn ghost small" data-act="gcal-disconnect">Disconnect</button>` : `<button class="btn small" data-act="gcal-setup">Connect</button>`}</span></div>
        <details class="howto"><summary>How to connect (one-time, about five minutes)</summary><ol>
          <li>On a computer, open <b>script.google.com</b> signed in to the Google account whose calendars you want, and start a <b>New project</b>.</li>
          <li>Replace the code with the contents of <b>homehub/google-bridge/Code.gs</b> from the repository. Change <b>SECRET</b> to a long phrase of your own. Optionally list the calendars to include.</li>
          <li><b>Deploy → New deployment → Web app</b>. Execute as <b>Me</b>, who has access <b>Anyone</b>. Approve the permissions when asked (it only reads calendars).</li>
          <li>Copy the web app URL ending in <b>/exec</b>, tap <b>Connect</b> here, and paste the URL and your secret.</li></ol>
          <p class="muted">The tablet then polls it every 15 minutes. Anyone with the URL and secret can read your events, so keep them private; redeploy with a new secret if they leak. Events cannot be changed from the hub.</p></details>`; })()}</div>
      <!--VOICE--><div class="card" style="grid-column:1 / -1"><h2 class="label">Voice</h2>
        ${(() => { const v = s.voice || {}; const m = L.voiceModel(v.model); return `<div class="kv"><span>Speak to the hub<br><span class="sub muted">Tap the microphone in the top bar. Speech becomes text on this tablet; no recording leaves it. <span id="voice-status">Checking the speech model…</span></span></span><span class="row"><button class="btn ghost small" data-act="voice-download">Download now</button><button class="btn ghost small" data-act="voice-clear">Remove</button></span></div>
        <div class="kv"><span>Speech model<br><span class="sub muted">${esc(m.blurb)}</span></span><div class="seg">${L.VOICE_MODELS.map(x => `<button class="${m.id === x.id ? 'on' : ''}" data-act="set-voice-model" data-v="${x.id}" aria-pressed="${m.id === x.id}">${x.name}</button>`).join('')}</div></div>
        <div class="kv"><span>Speak replies aloud<br><span class="sub muted">Uses the tablet's own voice, which works offline.</span></span><button class="switch ${v.speak !== false ? 'on' : ''}" data-act="toggle-speak" role="switch" aria-checked="${v.speak !== false}" aria-label="Speak replies aloud"></button></div>
        <div class="kv"><span>Speech server (optional)<br><span class="sub muted">${v.serverUrl ? `Recordings go to ${esc(v.serverUrl)} on your home network instead of being transcribed here.` : 'For a faster result on a slow tablet, point the hub at a whisper server on your own network. VOICE.md explains.'}</span></span><button class="btn ghost small" data-act="voice-server">${v.serverUrl ? 'Change' : 'Set up'}</button></div>
        <details class="howto"><summary>Tablet set-up (Fully Kiosk Browser), one time</summary><ol>
          <li>Fully Kiosk: <b>Settings → Web Content Settings → Enable Microphone Access</b>: on.</li>
          <li>Android: <b>Settings → Apps → Fully Kiosk Browser → Permissions → Microphone</b>: Allow.</li>
          <li>Back in the hub, tap the mic once. Allow the permission prompt, wait for the model to download (about a minute on wifi, once), then say “add milk to the grocery list”.</li></ol>
          <p class="muted">With a text field selected, the mic types what you say into it. Without one, the hub works out what to add and shows it first, or asks the assistant below when one is connected.</p></details>`; })()}</div>
      <!--ASSISTANT--><div class="card" style="grid-column:1 / -1"><h2 class="label">Assistant</h2>
        ${(() => { const a = s.assistant || {}; const on = !!(a.url && a.key); return `<div class="kv"><span>Talk to the hub with Claude<br><span class="sub muted">${on ? 'Connected. Ask questions (“what is on tomorrow?”) or give instructions (“move the dentist to Monday”, “tick water”). Your words and a copy of the planner go to your own bridge script, which asks Claude. Every change shows an Undo.' : 'Ask questions and make changes in plain words. Needs a small bridge script in your Google account holding your Anthropic key; without it the mic still adds items on its own.'}</span></span><span class="row">${on ? `<span class="chip green">Connected</span><button class="btn ghost small" data-act="assistant-ask">Try by typing</button><button class="btn ghost small" data-act="assistant-setup">Change</button><button class="btn ghost small" data-act="assistant-disconnect">Disconnect</button>` : `<button class="btn small" data-act="assistant-setup">Connect</button>`}</span></div>
        <details class="howto"><summary>How to connect (one-time, about five minutes)</summary><ol>
          <li>On a computer, open <b>script.google.com</b> signed in to your Google account and start a <b>New project</b>.</li>
          <li>Replace the code with <b>homehub/google-bridge/Assistant.gs</b> from the repository. Set <b>SECRET</b> to a long phrase and <b>ANTHROPIC_API_KEY</b> to a key from console.anthropic.com.</li>
          <li><b>Deploy → New deployment → Web app</b>. Execute as <b>Me</b>, who has access <b>Anyone</b>.</li>
          <li>Copy the URL ending in <b>/exec</b>, tap <b>Connect</b> here, and paste the URL and your secret.</li></ol>
          <p class="muted">Anyone with the URL and secret could spend your API credit, so keep them private. Photos and the money figures are never sent; the rest of the planner is, so Claude can answer about it.</p></details>`; })()}</div>
      <div class="card"><h2 class="label">Your data</h2><div class="kv"><span>Saved on this device<br><span class="sub muted">About ${size} KB in the browser's storage, including ${photoCount()} photo${photoCount() === 1 ? '' : 's'}. Browsers allow roughly 5,000 KB.</span></span><span class="chip green">Local only</span></div>
        <div class="kv"><span>Back up<br><span class="sub muted">Copies everything as text you can paste into a file or message.</span></span><button class="btn ghost small" data-act="export">Copy backup</button></div>
        <div class="kv"><span>Restore<br><span class="sub muted">Paste a backup to replace what is here.</span></span><button class="btn ghost small" data-act="import">Paste backup</button></div>
        <div class="kv"><span>Start fresh<br><span class="sub muted">Clears the sample data and leaves empty pages.</span></span><button class="btn ghost small" data-act="reset-empty">Clear all</button></div>
        <div class="kv"><span>Reload the sample</span><button class="btn ghost small" data-act="reset-seed">Load sample</button></div></div></div>`;
  },
};

function photoCount() { return (state.settings.wallpaperPhoto ? 1 : 0) + state.goals.filter(g => g.photo).length + state.habits.filter(h => h.photo).length + state.trips.filter(t => t.photo).length + state.people.filter(p => p.photo).length + (state.year.board || []).length; }
function empty(iconName, text, action = '', compact = false) { return `<div class="empty ${compact ? 'compact' : ''}">${compact ? '' : icon(iconName, 28)}<span>${text}</span>${action}</div>`; }
function planTile(i) {
  if (i.kind === 'gcal') return `<div class="tile gcal" ${i.color ? `style="--cal:${i.color}"` : ''}><span class="cal-dot" aria-hidden="true"></span><button class="title" data-act="gcal-info" data-id="${i.id}" style="text-align:left">${i.time ? `<span class="time">${fmtTime(i.time)}${i.endTime ? `–${fmtTime(i.endTime)}` : ''}</span>` : i.allDay ? '<span class="time">All day</span>' : ''}${esc(i.title)}<span class="vh">, from Google Calendar ${esc(i.calendar)}</span></button></div>`;
  return `<div class="tile ${KIND_COLOR[i.kind] || 'sand'} ${i.done ? 'done' : ''}">${i.kind === 'task' || i.kind === 'bill' ? check(i.done, 'plan-toggle', `data-id="${i.id}"`) : `<span>${{ event: '📅', meal: '🍽️', fun: '🎉' }[i.kind] || '•'}</span>`}<button class="title" data-act="edit-plan" data-id="${i.id}" style="text-align:left">${i.time ? `<span class="time">${fmtTime(i.time)}</span>` : ''}${esc(i.title)}${i.repeat && i.repeat !== 'none' ? ' <span class="faint">↻</span>' : ''}</button></div>`;
}

function goalDetail(g) {
  const p = L.goalProgress(g);
  const steps = g.steps || [];
  return `<div class="goal-detail" style="margin-top:18px"><div><div class="row">${g.photo ? `<img class="avatar" src="${g.photo}" alt="" style="width:72px;height:72px;border-radius:16px">` : `<span class="emoji" aria-hidden="true" style="width:72px;height:72px;font-size:36px;border-radius:16px">${g.emoji || '⚑'}</span>`}<div><h2 style="font-size:22px">${esc(g.title)}</h2><div class="muted">${esc(g.area || 'Life')} · By ${esc(g.by || 'someday')}</div></div></div>
      <div class="row" style="margin-top:18px;align-items:baseline;gap:12px"><span class="big">${g.kind === 'number' ? g.current || 0 : p.done}</span><span class="muted">${g.kind === 'number' ? `of ${g.target || 0} ${esc(g.unit || '')}` : `of ${p.total} steps`}</span></div>${bar(p.pct)}
      <p class="muted">${esc(g.note || '')}</p><div class="row"><button class="btn ghost small photo-btn" data-act="goal-photo" data-id="${g.id}">${icon('camera', 16)} ${g.photo ? 'Change photo' : 'Add a photo'}</button>${g.photo ? `<button class="btn ghost small" data-act="goal-photo-drop" data-id="${g.id}">Remove photo</button>` : ''}<button class="btn ghost small" data-act="edit-goal" data-id="${g.id}">Edit goal</button>${g.kind === 'number' ? `<button class="btn small" data-act="goal-add-progress" data-id="${g.id}">+ Add progress</button>` : ''}<button class="btn ghost small danger-text" data-act="goal-drop" data-id="${g.id}">Remove</button></div></div>
    <div><h2 class="label">Next steps</h2><ul class="list">${steps.map(s => `<li class="item ${s.done ? 'done' : ''}">${check(s.done, 'step-toggle', `data-id="${g.id}" data-sid="${s.id}"`)}<div class="grow"><span class="title">${esc(s.text)}</span></div><button class="icon-btn" data-act="step-drop" data-id="${g.id}" data-sid="${s.id}" aria-label="Remove step">${icon('x', 20)}</button></li>`).join('') || '<li class="empty">Break it into a few steps</li>'}</ul><form class="row" data-form="goal-step" data-id="${g.id}" style="margin-top:8px"><input name="text" placeholder="+ Add a step" aria-label="Add a step" enterkeyhint="done" autocomplete="off" class="field-inline"></form></div></div>`;
}

// ---------- Photos ----------
// Pick an image from the device, shrink it to ≤ 900px JPEG on a canvas and hand back a data URL. ~40–90 KB each.
let photoCb = null;
let photoOpts = { max: 900, q: 0.82 };
function pickPhoto(cb, max = 900, q = 0.82) {
  const input = document.getElementById('photo-input');
  if (!input) return toast('Photos are not available here');
  photoCb = cb; photoOpts = { max, q }; input.value = ''; input.click();
}
document.getElementById('photo-input')?.addEventListener('change', async ev => {
  const file = ev.target.files && ev.target.files[0]; if (!file || !photoCb) return;
  try {
    const url = await shrinkImage(file, photoOpts.max, photoOpts.q);
    photoCb(url); photoCb = null; save(); render(); toast('Photo added');
  } catch (e) { log('photo failed', e); toast('Could not read that photo'); }
});
function shrinkImage(file, max, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const img = new Image(); const src = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(src); resolve(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = reject; img.src = src;
  });
}
/** Measure a wallpaper photo's darkest and lightest luminance so the fade floor can protect text over it. Runs once per photo; the result is saved with the photo. */
function measureWallpaper(url) {
  if (!url || measureWallpaper.busy === url) return; measureWallpaper.busy = url;
  const img = new Image();
  img.onload = () => {
    try {
      const c = document.createElement('canvas'); c.width = 32; c.height = 32;
      const cx = c.getContext('2d'); cx.drawImage(img, 0, 0, 32, 32);
      const range = L.lumRange(cx.getImageData(0, 0, 32, 32).data);
      if (state.settings.wallpaperPhoto === url && range) { state.settings.wallpaperLum = range; log('wallpaper lum', range); save(); applyTheme(); if (ui.route === 'settings') { lastRoute = null; render(); } }
    } catch (e) { log('wallpaper measure failed', e); }
    measureWallpaper.busy = '';
  };
  img.onerror = () => { log('wallpaper measure: image failed'); measureWallpaper.busy = ''; };
  img.src = url;
}
const photoBtn = (act, data, has) => `<button class="pick" data-act="${act}" ${data} aria-label="${has ? 'Change photo' : 'Add photo'}">${icon('camera', 18)}</button>`;

// ---------- Modal form builder ----------
function openForm({ title, fields, onSave, onDelete, saveLabel = 'Save' }) {
  const root = document.getElementById('modal-root');
  const mid = 'm_' + Math.random().toString(36).slice(2, 7);
  root.innerHTML = `<div class="modal-back" data-act="modal-close-back" role="dialog" aria-modal="true" aria-labelledby="${mid}"><form class="modal" data-form="modal"><div class="modal-head"><h2 id="${mid}">${title}</h2><button type="button" class="icon-btn mic" data-act="modal-mic" aria-label="Dictate into the selected field" aria-pressed="false" title="Dictate">${icon('mic', 20)}</button></div>
    ${fields.map(f => f.type === 'row' ? `<div class="field-row">${f.fields.map(fieldHtml).join('')}</div>` : fieldHtml(f)).join('')}
    <div class="actions">${onDelete ? '<button type="button" class="btn ghost" data-act="modal-delete">Delete</button>' : ''}<div class="right"><button type="button" class="btn ghost" data-act="modal-close">Cancel</button><button type="submit" class="btn">${saveLabel}</button></div></div></form></div>`;
  const form = root.querySelector('form');
  form.addEventListener('submit', e => {
    e.preventDefault();
    const fd = new FormData(form); const out = {};
    const all = fields.flatMap(f => f.type === 'row' ? f.fields : [f]);
    for (const f of all) { if (f.type === 'note') continue; let v = fd.get(f.k); if (f.type === 'number') v = v === '' || v === null ? null : Number(v); if (f.type === 'checkbox') v = form.elements[f.k].checked; out[f.k] = typeof v === 'string' ? v.trim() : v; }
    log('form save', title, out);
    onSave(out); closeModal(); save(); render();
  });
  root.querySelector('[data-act="modal-delete"]')?.addEventListener('click', () => { closeModal(); undoable('Deleted', () => onDelete()); });
  try { document.getElementById('app').inert = true; } catch { /* ignore */ }
  const first = form.querySelector('input:not([type=checkbox]),textarea,select,button'); if (first) first.focus({ preventScroll: true });
}
function fieldHtml(f) {
  const v = f.value ?? '';
  if (f.type === 'note') return `<p class="muted" style="margin:0 0 14px;white-space:pre-line">${esc(v)}</p>`;
  if (f.type === 'select') return `<div class="field"><label for="f-${f.k}">${f.label}</label><select id="f-${f.k}" name="${f.k}">${f.options.map(o => { const [val, lab] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(lab)}</option>`; }).join('')}</select></div>`;
  if (f.type === 'textarea') return `<div class="field"><label for="f-${f.k}">${f.label}</label><textarea id="f-${f.k}" name="${f.k}" placeholder="${esc(f.placeholder || '')}">${esc(v)}</textarea></div>`;
  if (f.type === 'checkbox') return `<div class="field"><label class="row" for="f-${f.k}"><input id="f-${f.k}" type="checkbox" name="${f.k}" ${v ? 'checked' : ''} ${f.required ? 'required' : ''} style="width:24px;height:24px;min-height:0"> ${f.label}</label></div>`;
  return `<div class="field"><label for="f-${f.k}">${f.label}</label><input id="f-${f.k}" name="${f.k}" type="${f.type || 'text'}" value="${esc(v)}" placeholder="${esc(f.placeholder || '')}" ${f.step ? `step="${f.step}"` : ''} ${f.type === 'number' ? 'inputmode="decimal"' : ''} ${f.required ? 'required' : ''} autocomplete="off" enterkeyhint="done"></div>`;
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
function closeModal() {
  const root = document.getElementById('modal-root'); const back = root.querySelector('.modal-back');
  try { document.getElementById('app').inert = false; } catch { /* ignore */ }
  if (!back || reducedMotion()) { root.innerHTML = ''; return; }
  back.classList.add('closing'); setTimeout(() => { if (back.parentNode) root.innerHTML = ''; }, 150);
}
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
    ], onSave: o => { if (m) Object.assign(m, { title: o.title, note: o.note }); else state.meals.push({ id: L.uid('m'), date, slot, title: o.title, note: o.note }); const added = (o.ingredients || '').split('\n').map(s => s.trim()).filter(Boolean); for (const line of added) state.grocery.push({ id: L.uid('gr'), name: line, qty: '', got: false, emoji: '🛒' }); if (added.length) { toast(`${L.plural(added.length, 'item')} added to the grocery list`); requestAnimationFrame(() => { const el = document.querySelector('.list .item:last-child, ul.plain-list'); if (el) el.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' }); }); } }, onDelete: m ? () => { state.meals = state.meals.filter(x => x.id !== m.id); } : null });
  },
  grocery() { openForm({ title: 'Grocery item', fields: [{ type: 'row', fields: [{ k: 'name', label: 'Item', required: true }, { k: 'qty', label: 'How much', placeholder: '2, 500 g, 1 bag' }] }, { k: 'emoji', label: 'Emoji', value: '🛒' }], onSave: o => state.grocery.push({ id: L.uid('gr'), got: false, ...o }) }); },
  spending(s) {
    const isNew = !s; const it = s || { month: ui.moneyMonth, category: state.money.categories[0]?.id, amount: null, what: '', date: today() };
    openForm({ title: isNew ? 'Add spending' : 'Edit spending', fields: [
      { type: 'row', fields: [{ k: 'amount', label: `Amount (${cur()})`, type: 'number', step: '0.01', value: it.amount ?? '', required: true }, { k: 'date', label: 'Day', type: 'date', value: it.date }] },
      { k: 'category', label: 'Category', type: 'select', value: it.category, options: state.money.categories.map(c => [c.id, `${c.emoji || ''} ${c.name}`]) },
      { k: 'what', label: 'What was it', value: it.what, placeholder: 'Weekly shop' },
    ], onSave: o => { const data = { ...o, month: o.date ? o.date.slice(0, 7) : it.month }; if (isNew) { const id = L.uid('sp'); state.money.spending.push({ id, ...data }); toast(`Added ${$money(data.amount)} ${o.what || ''}`.trim(), () => { state.money.spending = state.money.spending.filter(x => x.id !== id); save(); render(); }); } else Object.assign(it, data); }, onDelete: isNew ? null : () => { state.money.spending = state.money.spending.filter(x => x.id !== it.id); } });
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
    ], onSave: o => { const data = { ...o, month: o.due ? o.due.slice(0, 7) : it.month }; if (isNew) state.money.bills.push({ id: L.uid('b'), ...data }); else Object.assign(it, data); if (data.month !== ui.moneyMonth) { const m = data.month; toast(`${o.name} added to ${L.monthLabel(m)}`, () => { ui.moneyMonth = m; render(); }, 'Show'); } else toast(`${o.name} added`); }, onDelete: isNew ? null : () => { state.money.bills = state.money.bills.filter(x => x.id !== it.id); } });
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
  routine(r) {
    const isNew = !r; const it = r || { name: '', emoji: '☀', when: 'morning' };
    openForm({ title: isNew ? 'New routine' : 'Edit routine', fields: [{ type: 'row', fields: [{ k: 'name', label: 'Routine', value: it.name, required: true, placeholder: 'Morning routine' }, { k: 'emoji', label: 'Emoji', value: it.emoji }] }, { k: 'when', label: 'When', type: 'select', value: it.when, options: [['morning', 'Morning'], ['evening', 'Evening'], ['anytime', 'Any time'], ['weekly', 'Weekly']] }, ...(isNew ? [{ k: 'stepsText', label: 'Steps, one per line', type: 'textarea', placeholder: 'Glass of water\nStretch\nLook at today' }] : [])],
      onSave: o => { if (isNew) state.routines.push({ id: L.uid('r'), name: o.name, emoji: o.emoji, when: o.when, steps: (o.stepsText || '').split('\n').map(x => x.trim()).filter(Boolean).map(text => ({ id: L.uid('rs'), text })), log: {} }); else Object.assign(it, { name: o.name, emoji: o.emoji, when: o.when }); }, onDelete: isNew ? null : () => { state.routines = state.routines.filter(x => x.id !== it.id); } });
  },
  project(p) {
    const isNew = !p; const it = p || { name: '', emoji: '▣', status: 'active', area: 'Home', due: '', note: '' };
    openForm({ title: isNew ? 'New project' : 'Edit project', fields: [{ type: 'row', fields: [{ k: 'name', label: 'Project', value: it.name, required: true }, { k: 'emoji', label: 'Emoji', value: it.emoji }] }, { type: 'row', fields: [{ k: 'status', label: 'Status', type: 'select', value: it.status, options: [['active', 'Doing'], ['idea', 'Someday'], ['done', 'Done']] }, { k: 'area', label: 'Area', type: 'select', value: it.area, options: ['Home', 'Money', 'Health', 'People', 'Work', 'Learning', 'Travel', 'Fun'] }] }, { k: 'due', label: 'Finish by (optional)', type: 'date', value: it.due }, { k: 'note', label: 'What done looks like', type: 'textarea', value: it.note }],
      onSave: o => { if (isNew) state.projects.push({ id: L.uid('pj'), tasks: [], ...o }); else Object.assign(it, o); }, onDelete: isNew ? null : () => { state.projects = state.projects.filter(x => x.id !== it.id); } });
  },
  note(n) {
    const isNew = !n; const it = n || { title: '', body: '', color: 'yellow', pinned: false };
    openForm({ title: isNew ? 'New note' : 'Edit note', fields: [{ k: 'title', label: 'Title', value: it.title, placeholder: 'Wifi' }, { k: 'body', label: 'Note', type: 'textarea', value: it.body }, { type: 'row', fields: [{ k: 'color', label: 'Colour', type: 'select', value: it.color, options: [['yellow', 'Yellow'], ['blue', 'Blue'], ['rose', 'Rose'], ['green', 'Green'], ['sand', 'Sand']] }, { k: 'pinned', label: 'Pin to the top', type: 'checkbox', value: it.pinned }] }],
      onSave: o => { if (isNew) state.notes.push({ id: L.uid('n'), at: today(), ...o }); else Object.assign(it, o); }, onDelete: isNew ? null : () => { state.notes = state.notes.filter(x => x.id !== it.id); } });
  },
  resetItem(i) {
    const isNew = !i; const it = i || { text: '', group: 'Home' };
    openForm({ title: isNew ? 'Add to the reset' : 'Edit reset item', fields: [{ k: 'text', label: 'What', value: it.text, required: true }, { k: 'group', label: 'Group', type: 'select', value: it.group, options: [...new Set(['Home', 'Admin', 'Self', ...state.reset.items.map(x => x.group).filter(Boolean)])] }],
      onSave: o => { if (isNew) state.reset.items.push({ id: L.uid('rt'), done: false, ...o }); else Object.assign(it, o); }, onDelete: isNew ? null : () => { state.reset.items = state.reset.items.filter(x => x.id !== it.id); } });
  },
  bucket(b) {
    const isNew = !b; const it = b || { text: '', emoji: '☆', category: 'Travel', note: '', done: false, when: '' };
    openForm({ title: isNew ? 'Add a dream' : 'Edit', fields: [{ type: 'row', fields: [{ k: 'text', label: 'What', value: it.text, required: true }, { k: 'emoji', label: 'Emoji', value: it.emoji }] }, { k: 'category', label: 'Kind', type: 'select', value: it.category, options: ['Travel', 'Health', 'Food', 'People', 'Home', 'Learning', 'Adventure', 'Other'] }, { k: 'note', label: 'Notes', type: 'textarea', value: it.note }, { type: 'row', fields: [{ k: 'done', label: 'Done it', type: 'checkbox', value: it.done }, { k: 'when', label: 'When (if done)', type: 'date', value: it.when }] }],
      onSave: o => { if (o.done && !o.when) o.when = today(); if (isNew) state.bucket.push({ id: L.uid('bk'), ...o }); else Object.assign(it, o); }, onDelete: isNew ? null : () => { state.bucket = state.bucket.filter(x => x.id !== it.id); } });
  },
  workout(w, date) {
    const isNew = !w; const it = w || { date, title: '', type: 'Run', minutes: 30, done: false };
    openForm({ title: isNew ? 'Add a workout' : 'Edit workout', fields: [{ k: 'title', label: 'Workout', value: it.title, required: true, placeholder: 'Easy run 5K' }, { type: 'row', fields: [{ k: 'type', label: 'Type', type: 'select', value: it.type, options: ['Run', 'Walk', 'Pilates', 'Yoga', 'Strength', 'Cycle', 'Swim', 'Class', 'Other'] }, { k: 'minutes', label: 'Minutes', type: 'number', value: it.minutes }] }, { type: 'row', fields: [{ k: 'date', label: 'Day', type: 'date', value: it.date }, { k: 'done', label: 'Done', type: 'checkbox', value: it.done }] }],
      onSave: o => { if (isNew) state.workouts.push({ id: L.uid('w'), ...o }); else Object.assign(it, o); }, onDelete: isNew ? null : () => { state.workouts = state.workouts.filter(x => x.id !== it.id); } });
  },
  library(i) {
    const isNew = !i; const it = i || { title: '', by: '', type: 'Book', status: 'queue', rating: 0, finished: '', note: '' };
    openForm({ title: isNew ? 'Add to the library' : 'Edit', fields: [{ k: 'title', label: 'Title', value: it.title, required: true }, { type: 'row', fields: [{ k: 'by', label: 'By / season', value: it.by }, { k: 'type', label: 'Type', type: 'select', value: it.type, options: ['Book', 'Show', 'Film', 'Podcast', 'Game'] }] }, { type: 'row', fields: [{ k: 'status', label: 'Status', type: 'select', value: it.status, options: L.LIBRARY_STATUS }, { k: 'rating', label: 'Rating 0–5 (when finished)', type: 'number', value: it.rating }] }, { type: 'row', fields: [{ k: 'finished', label: 'Finished on', type: 'date', value: it.finished }, { k: 'note', label: 'Where you are / note', value: it.note }] }],
      onSave: o => { o.rating = L.clamp(Number(o.rating) || 0, 0, 5); if (o.status === 'done' && !o.finished) o.finished = today(); if (isNew) state.library.push({ id: L.uid('l'), ...o }); else Object.assign(it, o); }, onDelete: isNew ? null : () => { state.library = state.library.filter(x => x.id !== it.id); } });
  },
  learning(c) {
    const isNew = !c; const it = c || { name: '', emoji: '✎', kind: 'Course', total: 10, done: 0, next: '', note: '' };
    openForm({ title: isNew ? 'Add something to learn' : 'Edit', fields: [{ type: 'row', fields: [{ k: 'name', label: 'What', value: it.name, required: true }, { k: 'emoji', label: 'Emoji', value: it.emoji }] }, { type: 'row', fields: [{ k: 'kind', label: 'Kind', type: 'select', value: it.kind, options: ['Course', 'Language', 'Skill', 'Book club', 'Other'] }, { k: 'total', label: 'Lessons / sessions in total', type: 'number', value: it.total }] }, { type: 'row', fields: [{ k: 'done', label: 'Done so far', type: 'number', value: it.done }, { k: 'next', label: 'Next up', value: it.next }] }, { k: 'note', label: 'Note', value: it.note }],
      onSave: o => { if (isNew) state.learning.push({ id: L.uid('le'), ...o }); else Object.assign(it, o); }, onDelete: isNew ? null : () => { state.learning = state.learning.filter(x => x.id !== it.id); } });
  },
  chore(c) {
    const isNew = !c; const it = c || { name: '', emoji: '🧹', every: 7, lastDone: '', who: '' };
    openForm({ title: isNew ? 'Add a chore' : 'Edit chore', fields: [{ type: 'row', fields: [{ k: 'name', label: 'Chore', value: it.name, required: true }, { k: 'emoji', label: 'Emoji', value: it.emoji }] }, { type: 'row', fields: [{ k: 'every', label: 'How often', type: 'select', value: it.every, options: L.CHORE_EVERY }, { k: 'who', label: 'Whose job (optional)', value: it.who }] }, { k: 'lastDone', label: 'Last done', type: 'date', value: it.lastDone || '' }],
      onSave: o => { o.every = Number(o.every) || 7; o.lastDone = o.lastDone || null; if (isNew) state.chores.push({ id: L.uid('ch'), ...o }); else Object.assign(it, o); }, onDelete: isNew ? null : () => { state.chores = state.chores.filter(x => x.id !== it.id); } });
  },
  person(p) {
    const isNew = !p; const it = p || { name: '', emoji: '☺', relation: 'Friend', birthday: '', lastContact: '', every: 14, note: '', gifts: '' };
    openForm({ title: isNew ? 'Add someone' : 'Edit', fields: [{ type: 'row', fields: [{ k: 'name', label: 'Name', value: it.name, required: true }, { k: 'emoji', label: 'Emoji', value: it.emoji }] }, { type: 'row', fields: [{ k: 'relation', label: 'Who they are', type: 'select', value: it.relation, options: ['Family', 'Friend', 'Work', 'Neighbour', 'Other'] }, { k: 'birthday', label: 'Birthday', type: 'date', value: it.birthday }] }, { type: 'row', fields: [{ k: 'lastContact', label: 'Last proper catch-up', type: 'date', value: it.lastContact || '' }, { k: 'every', label: 'Aim to talk every (days)', type: 'number', value: it.every }] }, { k: 'gifts', label: 'Gift ideas', value: it.gifts }, { k: 'note', label: 'Notes', type: 'textarea', value: it.note }],
      onSave: o => { o.every = Number(o.every) || 0; o.lastContact = o.lastContact || null; if (isNew) state.people.push({ id: L.uid('pe'), ...o }); else Object.assign(it, o); }, onDelete: isNew ? null : () => { state.people = state.people.filter(x => x.id !== it.id); } });
  },

  tripSpend(trip) {
    openForm({ title: `Spent on ${trip.name}`, fields: [{ type: 'row', fields: [{ k: 'amount', label: `Amount (${cur()})`, type: 'number', step: '0.01', required: true }, { k: 'category', label: 'Category', type: 'select', options: (trip.categories || []).map(c => [c.id, `${c.emoji || ''} ${c.name}`]) }] }, { k: 'what', label: 'What', required: true, placeholder: 'Flights' }], onSave: o => { trip.spending = trip.spending || []; trip.spending.push({ id: L.uid('ts'), ...o }); } });
  },
};

// ---------- Actions ----------
const ACT = {
  // Voice and the assistant (see voice.js, VOICE.md)
  voice: (d, el) => voiceTap(el),
  'modal-mic': (d, el) => voiceTap(el),
  'set-voice-model': d => { state.settings.voice.model = d.v; save(); render(); },
  'voice-download': async () => { const m = L.voiceModel(state.settings.voice.model); toast(`Downloading the ${m.name} speech model…`, null, '', 180000); try { await V.loadModel(m.repo, msg => toast(msg, null, '', 180000)); toast('Speech model ready. Tap the mic and try it.'); } catch (e) { log('model download failed', e); toast(voiceError(e)); } render(); },
  'voice-clear': async () => { await V.clearModelCache(); toast('Speech model removed from this device'); render(); },
  'voice-server': () => textPrompt('Speech server URL', 'Leave empty to transcribe on this tablet. See VOICE.md.', state.settings.voice.serverUrl || '', v => { state.settings.voice.serverUrl = v.trim(); toast(v.trim() ? 'Recordings now go to your speech server' : 'Transcribing on this tablet'); }),
  'toggle-speak': () => { state.settings.voice.speak = !state.settings.voice.speak; save(); render(); if (state.settings.voice.speak) speak('Replies will be spoken aloud.'); },
  'assistant-setup': () => openForm({ title: 'Connect the assistant', fields: [
      { type: 'note', value: 'Paste the web app URL of your Assistant.gs deployment (ends in /exec) and the SECRET you set in it. Your words and a copy of the planner go to your script, which asks Claude; the key stays in your Google account.' },
      { k: 'url', label: 'Bridge URL', value: state.settings.assistant.url || '', required: true, placeholder: 'https://script.google.com/macros/s/…/exec' },
      { k: 'key', label: 'Secret', value: state.settings.assistant.key || '', required: true },
    ], saveLabel: 'Connect', onSave: o => { const url = o.url.trim(); if (!L.validBridgeUrl(url)) { toast('That is not an Apps Script web app URL. It should end in /exec.'); return; } state.settings.assistant = { url, key: o.key.trim() }; toast('Assistant connected. Tap the mic and ask it something.'); } }),
  'assistant-disconnect': () => { state.settings.assistant = { url: '', key: '' }; save(); render(); toast('Assistant disconnected. The mic still works on this tablet alone.'); },
  'assistant-ask': () => textPrompt('Ask the hub', 'Type what you would say out loud', '', v => { if (v.trim()) askAssistant(v.trim()); }),
  go: d => go(d.route),
  'plan-shift': d => { ui.anchor = L.addDays(ui.anchor, (ui.planView === 'day' && ui.route === 'plan' ? 1 : 7) * Number(d.n)); render(); },
  'plan-today': () => { ui.anchor = new Date(); render(); },
  'plan-view': d => { ui.planView = d.v; render(); },
  'add-plan': d => F.plan(null, d.date || today()),
  'edit-plan': d => F.plan(byId(state.plan, d.id)),
  'plan-toggle': d => { const it = byId(state.plan, d.id); it.done = !it.done; if (it.done && it.repeat === 'weekly') { const next = L.isoDate(L.addDays(L.fromIso(it.date), 7)); if (!state.plan.some(x => x.title === it.title && x.date === next)) state.plan.push({ ...it, id: L.uid('p'), date: next, done: false }); } save(); render(); },
  'inbox-plan': d => { const it = byId(state.inbox, d.id); state.inbox = state.inbox.filter(x => x.id !== d.id); save(); F.plan(null, today()); setTimeout(() => { const inp = document.querySelector('.modal input[name=title]'); if (inp) inp.value = it.text; }, 0); },
  'inbox-drop': d => undoable('Thought discarded', () => { state.inbox = state.inbox.filter(x => x.id !== d.id); }),
  'habits-shift': d => { const next = L.isoDate(L.addDays(L.fromIso(ui.habitsEnd), Number(d.n))); ui.habitsEnd = next > today() ? today() : next; render(); },
  'edit-habit': d => F.habit(d.id ? byId(state.habits, d.id) : null),
  'habit-toggle': d => { const h = byId(state.habits, d.id); if (d.date > today()) return toast("That hasn't happened yet"); const was = h.days.includes(d.date); h.days = L.toggleInList(h.days, d.date); save(); render(); if (was && d.date === today()) toast(`Unticked ${h.name}`, () => { h.days = L.toggleInList(h.days, d.date); save(); render(); }); if (d.date === today() && h.days.includes(d.date) && state.habits.every(x => x.days.includes(d.date))) { celebrate(); toast('Every habit ticked today'); } },
  'open-goal': d => { ui.goalId = d.id; if (ui.route !== 'goals') go('goals'); else render(); },
  'edit-goal': d => F.goal(d.id ? byId(state.goals, d.id) : null),
  'goal-drop': d => undoable('Goal removed', () => { state.goals = state.goals.filter(g => g.id !== d.id); ui.goalId = null; }),
  'goal-add-progress': d => { const g = byId(state.goals, d.id); textPrompt('Add progress', `How much to add (${g.unit || 'units'})`, '', v => { g.current = (g.current || 0) + Number(v || 0); }, 'number'); },
  'step-toggle': d => { const g = byId(state.goals, d.id); const s = byId(g.steps, d.sid); s.done = !s.done; save(); render(); if (s.done && L.goalProgress(g).pct === 100) { celebrate(); toast(`${g.title}: done`); } },
  'step-drop': d => undoable('Step removed', () => { const g = byId(state.goals, d.id); g.steps = g.steps.filter(s => s.id !== d.sid); }),
  'ch-filter': d => { ui.challengeFilter = d.id; render(); },
  'edit-challenge': d => F.challenge(d.id ? byId(state.challenges, d.id) : null),
  'ch-toggle': d => { const c = byId(state.challenges, d.id); if (d.date > today()) return toast("That day hasn't happened yet"); c.done = L.toggleInList(c.done, d.date); save(); render(); },
  'edit-meal': d => F.meal(d.date, d.slot),
  'add-grocery': () => F.grocery(),
  'grocery-toggle': d => { const g = byId(state.grocery, d.id); g.got = !g.got; save(); render(); },
  'grocery-drop': d => undoable('Item removed', () => { state.grocery = state.grocery.filter(g => g.id !== d.id); }),
  'grocery-clear-got': () => undoable('Bought items cleared', () => { state.grocery = state.grocery.filter(g => !g.got); }),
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
  'trip-drop-spend': d => undoable('Spending removed', () => { const t = byId(state.trips, d.id); t.spending = t.spending.filter(x => x.id !== d.sid); }),
  'trip-todo-toggle': d => { const t = byId(state.trips, d.id); const x = byId(t.todo, d.sid); x.done = !x.done; save(); render(); },
  'trip-todo-drop': d => undoable('Task removed', () => { const t = byId(state.trips, d.id); t.todo = t.todo.filter(x => x.id !== d.sid); }),
  'trip-pack-toggle': d => { const t = byId(state.trips, d.id); const x = byId(t.packing, d.sid); x.packed = !x.packed; save(); render(); },
  'trip-pack-drop': d => undoable('Removed from packing', () => { const t = byId(state.trips, d.id); t.packing = t.packing.filter(x => x.id !== d.sid); }),
  'year-area': d => { ui.yearArea = d.id; render(); },
  'year-rate': d => { byId(state.year.areas, d.id).rating = Number(d.v); save(); render(); },
  'year-weight': d => { byId(state.year.areas, d.id).weight = Number(d.v); save(); render(); },
  'year-focus': d => { const a = byId(state.year.areas, d.id); a.focus = !a.focus; save(); render(); },
  'year-want': d => { const a = byId(state.year.areas, d.id); textPrompt(`${a.emoji} ${a.name}`, 'What would make this great this year?', a.want, v => { a.want = v; }); },
  'year-blocker': d => { const a = byId(state.year.areas, d.id); textPrompt(`${a.emoji} ${a.name}`, "What isn't working?", a.blocker, v => { a.blocker = v; }); },
  'year-word': () => textPrompt('Word of the year', 'One word to steer by', state.year.word, v => { state.year.word = v; }),
  'set-theme': d => { state.settings.theme = d.v; applyTheme(); save(); lastRoute = null; render(); },
  'set-name': () => textPrompt('Greeting name', 'Shown on the home page', state.settings.name, v => { state.settings.name = v; toast(`Greeting saved: ${v}`); }),
  'set-currency': () => textPrompt('Currency symbol', '$, £, €…', cur(), v => { state.money.currency = v || '$'; }),
  'set-night': () => openForm({ title: 'Night hours', fields: [{ type: 'row', fields: [{ k: 'a', label: 'Dim from', type: 'time', value: state.settings.nightStart }, { k: 'b', label: 'Wake at', type: 'time', value: state.settings.nightEnd }] }], onSave: o => { state.settings.nightStart = o.a; state.settings.nightEnd = o.b; } }),
  'toggle-night': () => { state.settings.nightDim = !state.settings.nightDim; save(); render(); nightTick(); },
  fullscreen: () => { const el = document.documentElement; (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el)?.catch?.(() => toast('Full screen is not allowed here')); },
  export: () => { const text = JSON.stringify(state); const done = () => toast('Backup copied. Paste it somewhere safe.'); navigator.clipboard?.writeText(text).then(done).catch(() => showBackupText(text)); },
  import: () => openForm({ title: 'Restore a backup', fields: [{ k: 'text', label: 'Paste the backup text', type: 'textarea' }], saveLabel: 'Restore', onSave: o => { try { state = L.parseBackup(o.text); applyTheme(); toast('Restored'); } catch (e) { toast(e.message); } } }),
  'reset-empty': () => openForm({ title: 'Clear the sample data?', fields: [{ k: 'ok', label: 'Yes, empty every page. Your name, look and screen settings stay.', type: 'checkbox', required: true }], saveLabel: 'Clear', onSave: o => { if (o.ok) { const keep = state.settings; state = L.normalizeState(emptyState(new Date())); state.settings = { ...keep, showSeed: false }; applyTheme(); toast('Cleared. Your settings are kept.'); } } }),
  'reset-seed': () => openForm({ title: 'Load the sample data?', fields: [{ k: 'ok', label: 'Yes, replace what is here with the sample', type: 'checkbox' }], saveLabel: 'Load', onSave: o => { if (o.ok) { const keep = state.settings; state = L.normalizeState(seedState(new Date())); state.settings = { ...keep, showSeed: true }; applyTheme(); toast('Sample loaded'); } } }),
  'edit-routine': d => F.routine(d.id ? byId(state.routines, d.id) : null),
  'routine-step': d => { const r = byId(state.routines, d.id); r.log = L.toggleRoutineStep(r, today(), d.sid); save(); render(); },
  'edit-project': d => F.project(d.id ? byId(state.projects, d.id) : null),
  'project-task': d => { const p = byId(state.projects, d.id); const x = byId(p.tasks, d.sid); x.done = !x.done; save(); render(); },
  'project-task-drop': d => undoable('Task removed', () => { const p = byId(state.projects, d.id); p.tasks = p.tasks.filter(x => x.id !== d.sid); }),
  'project-status': d => { byId(state.projects, d.id).status = d.v; save(); render(); },
  'edit-note': d => F.note(d.id ? byId(state.notes, d.id) : null),
  'edit-reset-item': d => F.resetItem(d.id ? byId(state.reset.items, d.id) : null),
  'reset-toggle': d => { const i = byId(state.reset.items, d.id); i.done = !i.done; save(); render(); },
  'reset-text': d => textPrompt(d.k === 'wins' ? 'Wins this week' : 'One thing to drop', d.k === 'wins' ? 'What went well?' : 'What is not earning its place?', state.reset[d.k] || '', v => { state.reset[d.k] = v; }),
  'reset-finish': () => openForm({ title: 'Finish this reset?', fields: [{ k: 'ok', label: 'Yes, save it to history and clear the ticks', type: 'checkbox', value: true }], saveLabel: 'Finish', onSave: o => { if (o.ok) { state.reset = L.finishReset(state.reset, today()); toast('Fresh week. Nice.'); } } }),
  'edit-bucket': d => F.bucket(d.id ? byId(state.bucket, d.id) : null),
  'bucket-toggle': d => { const b = byId(state.bucket, d.id); b.done = !b.done; b.when = b.done ? (b.when || today()) : ''; save(); render(); if (b.done) toast('Ticked off. One for the memory box.'); },
  'edit-workout': d => F.workout(d.id ? byId(state.workouts, d.id) : null, d.date || today()),
  'workout-toggle': d => { const w = byId(state.workouts, d.id); w.done = !w.done; save(); render(); const st = L.workoutWeekStats(state.workouts, L.fromIso(w.date), state.settings.workoutTarget || 3); if (w.done && st.done === st.target) { celebrate(); toast('Weekly target hit'); } },
  'edit-library': d => F.library(d.id ? byId(state.library, d.id) : null),
  'library-status': d => { const i = byId(state.library, d.id); i.status = d.v; if (d.v === 'done' && !i.finished) i.finished = today(); save(); render(); },
  'edit-learning': d => F.learning(d.id ? byId(state.learning, d.id) : null),
  'learning-plus': d => { const c = byId(state.learning, d.id); c.done = (c.done || 0) + 1; save(); render(); },
  'learning-minus': d => { const c = byId(state.learning, d.id); c.done = Math.max(0, (c.done || 0) - 1); save(); render(); },
  'edit-chore': d => F.chore(d.id ? byId(state.chores, d.id) : null),
  'chore-done': d => { byId(state.chores, d.id).lastDone = today(); save(); render(); toast('Done. Clock restarted.'); },
  'edit-person': d => F.person(d.id ? byId(state.people, d.id) : null),
  'person-contact': d => { byId(state.people, d.id).lastContact = today(); save(); render(); },
  'scroll-to': d => { const el = document.querySelector(d.sel); if (el) el.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'center' }); },
  'set-glass': d => { state.settings.glass = d.v; applyTheme(); save(); render(); },
  'set-wallpaper': d => { state.settings.wallpaper = d.v; if (d.v === 'photo' && !state.settings.wallpaperPhoto) { save(); render(); return pickPhoto(url => { state.settings.wallpaperPhoto = url; state.settings.wallpaperLum = null; applyTheme(); }, 1600, 0.8); } applyTheme(); save(); render(); },
  'wallpaper-photo': () => pickPhoto(url => { state.settings.wallpaperPhoto = url; state.settings.wallpaperLum = null; state.settings.wallpaper = 'photo'; applyTheme(); }, 1600, 0.8),
  'wallpaper-photo-drop': () => undoable('Wallpaper photo removed', () => { state.settings.wallpaperPhoto = ''; state.settings.wallpaperLum = null; if (state.settings.wallpaper === 'photo') state.settings.wallpaper = 'none'; applyTheme(); }),
  'set-ss-after': d => { state.settings.screensaverAfter = Number(d.v); save(); render(); requestAnimationFrame(() => { const el = document.querySelector('[data-act="set-ss-mode"]'); if (el) el.scrollIntoView({ block: 'nearest' }); }); },
  'set-ss-mode': d => { state.settings.screensaverMode = d.v; save(); render(); },
  'ss-preview': () => { previewUntil = Date.now() + 20000; nightTick(); },
  'gcal-setup': () => openForm({ title: 'Connect Google Calendar', fields: [
      { k: 'url', label: 'Bridge web app URL (ends in /exec)', value: state.settings.google.url, required: true, placeholder: 'https://script.google.com/macros/s/…/exec' },
      { k: 'key', label: 'Secret from the script', value: state.settings.google.key, required: true, type: 'password' },
    ], saveLabel: 'Connect', onSave: o => { const url = o.url.trim(); if (!L.validBridgeUrl(url)) { toast('That is not an Apps Script web app URL. It should end in /exec.'); return; } state.settings.google = { ...state.settings.google, url, key: o.key.trim() }; state.gcal = { events: [], fetchedAt: null, error: null, calendars: [] }; syncGoogle(true); } }),
  'gcal-sync': () => syncGoogle(true),
  'gcal-disconnect': () => undoable('Google Calendar disconnected', () => { state.settings.google = { ...state.settings.google, url: '', key: '' }; state.gcal = { events: [], fetchedAt: null, error: null, calendars: [] }; }),
  'gcal-info': d => { const ev = state.gcal.events.find(e => e.id === d.id); if (!ev) return; openForm({ title: ev.title, fields: [{ k: 'note', type: 'note', value: `${ev.calendar}${ev.location ? ` · ${ev.location}` : ''}\n${ev.allDay ? 'All day' : `${fmtTime(ev.time)}${ev.endTime ? ` to ${fmtTime(ev.endTime)}` : ''}`}\n\nFrom Google Calendar. Change or delete it there; the hub shows it read-only and refreshes every 15 minutes.` }], saveLabel: 'OK', onSave: () => {} }); },
  'set-clock': d => { state.settings.hourCycle = d.v; save(); render(); },
  'set-workout-target': () => textPrompt('Workouts a week', 'Target', state.settings.workoutTarget || 3, v => { state.settings.workoutTarget = Math.max(1, Number(v) || 3); }, 'number'),
  'goal-photo': d => pickPhoto(url => { byId(state.goals, d.id).photo = url; }),
  'goal-photo-drop': d => undoable('Photo removed', () => { delete byId(state.goals, d.id).photo; }),
  'habit-photo': d => pickPhoto(url => { byId(state.habits, d.id).photo = url; }),
  'trip-photo': d => pickPhoto(url => { byId(state.trips, d.id).photo = url; }),
  'person-photo': d => pickPhoto(url => { byId(state.people, d.id).photo = url; }),
  'board-add': () => pickPhoto(url => { (state.year.board = state.year.board || []).push(url); }),
  'board-drop': d => undoable('Photo removed', () => { state.year.board.splice(Number(d.i), 1); }),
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
  const toggler = el.matches('.check, .habit-grid td.cell button, .habit-quick button, .ch-days button, .switch, .pill, .rating button');
  const snapshot = { ...el.dataset };
  ACT[act](el.dataset, el, ev);
  if (toggler && !reducedMotion()) {
    try { navigator.vibrate?.(8); } catch { /* ignore */ }
    requestAnimationFrame(() => {
      const sel = Object.entries(snapshot).map(([k, v]) => `[data-${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${CSS.escape(v)}"]`).join('');
      const again = document.querySelector(sel); if (again) { again.classList.add('pop'); setTimeout(() => again.classList.remove('pop'), 400); }
    });
  }
});
document.addEventListener('submit', ev => {
  const form = ev.target.closest('[data-form]');
  if (!form || form.dataset.form === 'modal') return;
  ev.preventDefault();
  const kind = form.dataset.form;
  const text = (form.querySelector('input')?.value || '').trim();
  if (!text) return;
  if (kind === 'capture') { state.inbox.push({ id: L.uid('ib'), text, at: new Date().toISOString() }); toast(ui.route === 'home' ? 'Caught. It is in your inbox below.' : 'Caught. Sort it from the Home page.'); }
  if (kind === 'goal-step') byId(state.goals, form.dataset.id).steps.push({ id: L.uid('s'), text, done: false });
  if (kind === 'routine-step') byId(state.routines, form.dataset.id).steps.push({ id: L.uid('rs'), text });
  if (kind === 'project-task') byId(state.projects, form.dataset.id).tasks.push({ id: L.uid('pt'), text, done: false });
  if (kind === 'trip-todo') { const t = byId(state.trips, form.dataset.id); (t.todo = t.todo || []).push({ id: L.uid('tt'), text, done: false }); }
  if (kind === 'trip-pack') { const t = byId(state.trips, form.dataset.id); (t.packing = t.packing || []).push({ id: L.uid('pk'), text, packed: false }); }
  log('submit', kind, text);
  save(); render();
});
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') closeModal(); });
document.addEventListener('input', ev => {
  const el = ev.target; if (!el.dataset || !el.dataset.live) return;
  state.settings[el.dataset.live] = Number(el.value); const out = el.parentElement && el.parentElement.querySelector('output'); if (out) out.textContent = `${el.value}%`;
  applyTheme();
});
document.addEventListener('change', ev => { if (ev.target.dataset && ev.target.dataset.live) save(); });

// ---------- Voice: record → text on the tablet → dictate, parse, or ask the assistant ----------
// voice.js owns the microphone and the speech model; this block owns the buttons, toasts and what happens to the words.
const voice = { recording: false, busy: false, handle: null, target: null, button: null };
const TEXT_TYPES = ['text', 'search', 'url', 'tel', 'email', ''];
function fieldTarget(el) {
  if (!el || !el.isConnected) return null;
  if (el.tagName === 'TEXTAREA') return el;
  if (el.tagName === 'INPUT' && TEXT_TYPES.includes(el.type || '')) return el;
  return null;
}
function insertAtCaret(el, text) {
  const start = el.selectionStart ?? el.value.length; const end = el.selectionEnd ?? start;
  const before = el.value.slice(0, start); const after = el.value.slice(end);
  const lead = before && !/\s$/.test(before) ? ' ' : ''; const tail = after && !/^\s/.test(after) ? ' ' : '';
  el.value = before + lead + text + tail + after;
  const pos = (before + lead + text).length; try { el.setSelectionRange(pos, pos); } catch { /* not every input type allows it */ }
  el.dispatchEvent(new Event('input', { bubbles: true })); el.focus({ preventScroll: true });
}
function micError(e) {
  const n = e && e.name;
  if (n === 'NotAllowedError' || n === 'SecurityError') return 'Microphone not allowed. In Fully Kiosk: Settings → Web Content Settings → Enable Microphone Access, then allow the microphone for Fully in Android Settings → Apps.';
  if (n === 'NotFoundError') return 'No microphone found on this device.';
  if (n === 'NotReadableError') return 'The microphone is busy in another app.';
  return `Could not start the microphone: ${(e && e.message) || e}`;
}
function voiceError(e) {
  const m = String((e && e.message) || e);
  if (/Speech server/i.test(m)) return m;
  if (/Failed to fetch|NetworkError|load failed|import/i.test(m)) return 'Could not load the speech model. The first use needs wifi to download it (about a minute); after that it works offline.';
  return `Voice: ${m}`;
}
function setMic(btn, cls) { if (!btn || !btn.isConnected) return; btn.classList.remove('rec', 'busy'); if (cls) btn.classList.add(cls); btn.setAttribute('aria-pressed', String(cls === 'rec')); btn.setAttribute('aria-label', cls === 'rec' ? 'Stop listening' : btn.dataset.act === 'modal-mic' ? 'Dictate into the selected field' : 'Speak to the hub'); if (cls !== 'rec') btn.style.removeProperty('--lvl'); }
async function voiceTap(btn) {
  if (voice.recording) return voiceStop();
  if (voice.busy) return toast('Still working on the last one…');
  if (!V.voiceSupported()) return toast('This browser cannot record. In Fully Kiosk, turn on Web Content Settings → Enable Microphone Access.');
  // The mic button's pointerdown is prevented below, so the field that had focus still has it.
  voice.target = fieldTarget(document.activeElement);
  const modal = btn.closest('.modal');
  if (!voice.target && modal) voice.target = fieldTarget(modal.querySelector('textarea, input:not([type=checkbox]):not([type=date]):not([type=time]):not([type=number]):not([type=range])'));
  try {
    voice.button = btn;
    voice.handle = await V.startRecording({ onLevel: lvl => { if (btn.isConnected) btn.style.setProperty('--lvl', lvl.toFixed(2)); }, onAutoStop: () => voiceStop() });
  } catch (e) { log('mic failed', e); voice.button = null; voice.target = null; return toast(micError(e), null, '', 9000); }
  voice.recording = true; setMic(btn, 'rec');
  const assistantOn = !!(state.settings.assistant.url && state.settings.assistant.key);
  toast(voice.target ? 'Listening… say what to type, then tap the mic again' : assistantOn ? 'Listening… ask or tell the hub anything, then tap the mic again' : 'Listening… say what to add, then tap the mic again', null, '', 60000);
  log('voice start', { dictation: !!voice.target, assistant: assistantOn });
}
async function voiceStop() {
  if (!voice.recording || !voice.handle) return;
  voice.recording = false; voice.busy = true;
  const btn = voice.button; const target = voice.target; voice.target = null; setMic(btn, 'busy');
  toast('Working out what you said…', null, '', 180000);
  try {
    const blob = await voice.handle.stop(); voice.handle = null;
    const vs = state.settings.voice || {};
    const raw = await V.transcribe(blob, { serverUrl: (vs.serverUrl || '').trim(), modelRepo: L.voiceModel(vs.model).repo }, msg => toast(msg, null, '', 180000));
    const text = L.cleanTranscript(raw);
    log('voice heard', JSON.stringify(text));
    if (!text) { toast("Didn't catch that. Try again, a little closer to the tablet."); return; }
    if (target && target.isConnected) { insertAtCaret(target, text); toast(`Heard: “${text}”`, null, '', 4000); return; }
    if (state.settings.assistant.url && state.settings.assistant.key) return askAssistant(text);
    voiceSheet(text);
  } catch (e) { log('voice failed', e); toast(voiceError(e), null, '', 9000); }
  finally { voice.busy = false; setMic(btn, null); }
}
/** No assistant: a small parser proposes an action and the sheet lets the person fix the words or the target first. */
function voiceSheet(text) {
  const p = L.parseVoiceCommand(text, today());
  const kind = p.kind === 'none' ? 'inbox' : p.kind;
  const prefDate = p.kind === 'plan' ? p.date : today(); const prefTime = p.kind === 'plan' ? p.time : '';
  const preview = p.kind === 'grocery' ? `Grocery items: ${p.items.join(', ')}` : p.kind === 'plan' ? `Plan: ${p.title}${p.time ? ' at ' + fmtTime(p.time) : ''}, ${L.relativeDays(L.daysUntil(p.date, new Date())).toLowerCase()}` : p.kind === 'note' ? `Note: ${p.body}` : '';
  openForm({ title: 'You said', fields: [
    { k: 'text', label: 'Words (fix any the tablet misheard)', type: 'textarea', value: text },
    { k: 'kind', label: 'Do what with it', type: 'select', value: kind, options: L.VOICE_KINDS },
    { type: 'row', fields: [{ k: 'date', label: 'Day (plan only)', type: 'date', value: prefDate }, { k: 'time', label: 'Time (plan only)', type: 'time', value: prefTime }] },
    ...(preview ? [{ type: 'note', value: preview }] : []),
  ], saveLabel: 'Add', onSave: o => applyVoice(o, prefDate, prefTime) });
}
function applyVoice(o, prefDate, prefTime) {
  const pay = L.voicePayload(o.kind, o.text, today());
  log('voice apply', pay);
  if (pay.kind === 'grocery') {
    if (!pay.items.length) return toast('Nothing to add');
    const ids = pay.items.map(name => { const id = L.uid('gr'); state.grocery.push({ id, name, qty: '', got: false, emoji: '🛒' }); return id; });
    toast(`${L.plural(ids.length, 'item')} added to the grocery list`, () => { state.grocery = state.grocery.filter(g => !ids.includes(g.id)); save(); render(); });
  } else if (pay.kind === 'note') {
    const id = L.uid('n'); state.notes.push({ id, at: today(), title: '', body: pay.body, color: 'yellow', pinned: false });
    toast('Note added', () => { state.notes = state.notes.filter(n => n.id !== id); save(); render(); });
  } else if (pay.kind === 'plan') {
    const date = o.date && o.date !== prefDate ? o.date : (pay.date || o.date || today());
    const time = o.time !== prefTime ? (o.time || '') : (pay.time || '');
    const id = L.uid('p'); state.plan.push({ id, done: false, title: pay.title, date, time, kind: 'task', repeat: 'none' });
    toast(`Planned: ${pay.title}, ${L.relativeDays(L.daysUntil(date, new Date())).toLowerCase()}${time ? ' at ' + fmtTime(time) : ''}`, () => { state.plan = state.plan.filter(x => x.id !== id); save(); render(); });
  } else {
    state.inbox.push({ id: L.uid('ib'), text: pay.text, at: new Date().toISOString() });
    toast(ui.route === 'home' ? 'Caught. It is in your inbox below.' : 'Caught. Sort it from the Home page.');
  }
}
/** Assistant connected: send the words and a compact copy of the planner to the household's bridge, apply what comes back, speak the reply. */
let assistantBusy = false;
async function askAssistant(text) {
  const a = state.settings.assistant || {};
  if (!a.url || !a.key) return voiceSheet(text);
  if (assistantBusy) return toast('Still thinking about the last one…');
  assistantBusy = true; toast('Asking…', null, '', 60000);
  const started = Date.now();
  try {
    const context = L.assistantContext(state, today());
    const res = await fetch(a.url, { method: 'POST', redirect: 'follow', cache: 'no-store', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key: a.key, text, context }) });
    const raw = await res.text();
    let data; try { data = JSON.parse(raw); } catch { throw new Error(res.ok ? 'The bridge did not return JSON. Check the deployment is a Web app set to Anyone.' : `The bridge answered ${res.status}.`); }
    const reply = L.parseAssistantReply(data);
    const r = L.applyAssistantActions(state, reply.actions, today());
    const backup = JSON.stringify(state);
    if (r.applied.length) { state = r.state; applyTheme(); save(); render(); }
    const say = reply.say || (r.applied.length ? r.applied.join('. ') + '.' : 'Nothing to change.');
    log('assistant', `${Date.now() - started} ms`, { say, applied: r.applied, skipped: r.skipped });
    speak(say);
    toast(say, r.applied.length ? () => { state = L.normalizeState(JSON.parse(backup)); applyTheme(); save(); render(); speak('Undone.'); } : null, 'Undo', Math.min(20000, Math.max(5000, 3000 + say.length * 60)));
  } catch (e) {
    log('assistant failed', e);
    const msg = /bad key/i.test(e.message) ? 'The secret does not match the bridge script.' : /Failed to fetch|NetworkError|load failed/i.test(e.message) ? 'Could not reach the assistant bridge. Check wifi, and that the deployment is set to Anyone.' : e.message;
    toast(`Assistant: ${msg}`, null, '', 9000);
  } finally { assistantBusy = false; }
}
/** The tablet's own text-to-speech (Android's engine, offline). Nothing is sent anywhere. */
function speak(text) {
  try {
    if (state.settings.voice.speak === false || !window.speechSynthesis || !text) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.rate = 1.02; u.lang = navigator.language || 'en';
    speechSynthesis.speak(u);
  } catch (e) { log('speak failed', e); }
}
// Keep focus in the field when the mic is tapped, so dictation knows where to type.
document.addEventListener('pointerdown', ev => { if (ev.target.closest && ev.target.closest('.icon-btn.mic')) ev.preventDefault(); });
document.addEventListener('mousedown', ev => { if (ev.target.closest && ev.target.closest('.icon-btn.mic')) ev.preventDefault(); });
// Settings page: say whether the speech model is already on this device.
function refreshVoiceStatus() {
  const el = document.getElementById('voice-status'); if (!el) return;
  V.modelCached(L.voiceModel(state.settings.voice.model).repo).then(ok => { const again = document.getElementById('voice-status'); if (again) again.textContent = ok ? 'The speech model is downloaded on this device.' : 'Not downloaded yet: the first use fetches it (needs wifi, about a minute).'; });
}
// Debug hook: with homehub.debug set, transcribe an audio URL from the console to check the model without a microphone.
try { if (localStorage.getItem('homehub.debug')) window.homehubVoice = { transcribeUrl: (url) => V.transcribeUrl(url, { serverUrl: (state.settings.voice.serverUrl || '').trim(), modelRepo: L.voiceModel(state.settings.voice.model).repo }, m => log(m)), ask: askAssistant, parse: t => L.parseVoiceCommand(t, today()) }; } catch { /* ignore */ }

// ---------- Google Calendar sync ----------
// The bridge is a Google Apps Script web app in the household's own account (see google-bridge/Code.gs).
// Read-only; polled every N minutes; the last good result is kept so Plan still shows events offline.
let gcalInFlight = false;
async function syncGoogle(manual = false) {
  const g = state.settings.google || {};
  if (!g.url || !g.key || gcalInFlight) return;
  gcalInFlight = true; log('gcal sync start');
  try {
    const u = new URL(g.url); u.searchParams.set('key', g.key); u.searchParams.set('days', '14');
    const res = await fetch(u.toString(), { redirect: 'follow', cache: 'no-store' });
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch { throw new Error(res.ok ? 'The bridge did not return JSON. Check the deployment is a Web app set to Anyone.' : `The bridge answered ${res.status}.`); }
    const events = L.parseBridgeEvents(data);
    state.gcal = { events, fetchedAt: new Date().toISOString(), error: null, calendars: Array.isArray(data.calendars) ? data.calendars.slice(0, 12) : [] };
    save(); render(); log('gcal sync ok', events.length);
    if (manual) toast(`Google Calendar synced: ${L.plural(events.length, 'event')} in the next two weeks`);
  } catch (e) {
    const msg = /bad key/i.test(e.message) ? 'The secret does not match the script.' : /Failed to fetch|NetworkError|load failed/i.test(e.message) ? 'Could not reach Google. Check wifi, and that the deployment is set to Anyone.' : e.message;
    state.gcal = { ...state.gcal, error: msg }; save(); render(); log('gcal sync failed', e);
    if (manual) toast(`Google Calendar: ${msg}`);
  } finally { gcalInFlight = false; }
}
setInterval(() => { const g = state.settings.google || {}; if (!g.url) return; const every = Math.max(5, Number(g.every) || 15) * 60000; const last = state.gcal.fetchedAt ? new Date(state.gcal.fetchedAt).getTime() : 0; if (Date.now() - last >= every) syncGoogle(false); }, 60000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncGoogle(false); });

// ---------- Toast, clock, night mode ----------
let toastTimer;
function toast(msg, undo, actionLabel = 'Undo', ms = 0) {
  const el = document.getElementById('toast'); el.textContent = msg;
  if (undo) { const b = document.createElement('button'); b.type = 'button'; b.textContent = actionLabel; b.addEventListener('click', () => { undo(); el.classList.remove('show'); }); el.appendChild(b); }
  el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), ms || (undo ? 7000 : 2600));
}
/** Run a destructive change with an Undo toast: the whole state is snapshotted first. */
function undoable(label, fn) {
  const backup = JSON.stringify(state);
  fn(); save(); render();
  toast(label, () => { state = L.normalizeState(JSON.parse(backup)); applyTheme(); save(); render(); });
}

let lastDay = today();
function tick() {
  const now = new Date();
  const el = document.getElementById('side-time'); if (el) el.textContent = clockText(now);
  if (L.isoDate(now) !== lastDay) { lastDay = L.isoDate(now); ui.anchor = new Date(); ui.habitsEnd = lastDay; ui.moneyMonth = L.monthKey(now); render(); }
  nightTick();
}
let awakeUntil = 0; let previewUntil = 0; let lastActive = Date.now(); let slideIdx = 0; let slideAt = 0;
for (const ev of ['pointerdown', 'keydown', 'touchstart', 'wheel']) document.addEventListener(ev, () => { lastActive = Date.now(); }, { passive: true, capture: true });
function inNight(now) {
  const { nightStart, nightEnd } = state.settings; const hm = now.toTimeString().slice(0, 5);
  return nightStart > nightEnd ? hm >= nightStart || hm < nightEnd : hm >= nightStart && hm < nightEnd;
}
function nightTick() {
  const now = new Date(); const dim = document.getElementById('dim');
  let mode = L.overlayMode(state.settings, { inNight: inNight(now), idleMs: Date.now() - lastActive, awake: Date.now() < awakeUntil });
  if (Date.now() < previewUntil) mode = state.settings.screensaverMode || 'clock';
  const on = !!mode;
  dim.classList.toggle('on', on);
  dim.className = (on ? 'on ' : '') + (mode ? `mode-${mode}` : '');
  const photoEl = document.getElementById('ss-photo');
  if (mode === 'photos') {
    const photos = L.collectPhotos(state);
    if (!photos.length) { dim.className = 'on mode-clock'; }
    else { if (Date.now() - slideAt > 20000) { slideAt = Date.now(); slideIdx = (slideIdx + 1) % photos.length; } photoEl.style.backgroundImage = `url(${photos[slideIdx % photos.length]})`; }
  } else if (mode === 'wallpaper') {
    const wp = L.wallpaperById(state.settings.wallpaper); const wall = wp.id === 'photo' ? (state.settings.wallpaperPhoto ? `url(${state.settings.wallpaperPhoto})` : '') : wp.css;
    if (wall) photoEl.style.background = wall + ' center / cover no-repeat'; else dim.className = 'on mode-clock';
  } else { photoEl.style.backgroundImage = ''; photoEl.style.background = ''; }
  if (on) { document.getElementById('night-time').textContent = clockText(now); document.getElementById('night-date').textContent = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }); const drift = (now.getMinutes() % 10) - 5; document.querySelector('#dim .night').style.transform = `translate(${drift * 3}px, ${drift * 2}px)`; }
}
const wake = () => { previewUntil = 0; lastActive = Date.now(); awakeUntil = Date.now() + (inNight(new Date()) && state.settings.nightDim ? 5 * 60 * 1000 : 1000); nightTick(); };
document.getElementById('dim').addEventListener('click', wake);
document.addEventListener('keydown', ev => { if (document.getElementById('dim').classList.contains('on')) { ev.preventDefault(); wake(); } });
setInterval(tick, 10000);
setInterval(() => { if (document.getElementById('dim').classList.contains('on')) nightTick(); }, 2000);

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
  syncGoogle(false);
}
if (window.claude?.hot?.ready) window.claude.hot.ready(() => boot()); else boot();
