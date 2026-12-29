// Starter data so the hub is not empty on first launch. Dates are built relative to "today"
// so the demo always looks current. Everything here can be edited or cleared from Settings.
import { isoDate, addDays, startOfWeek, monthKey, shiftMonth, uid, STATE_VERSION } from './logic.js';

export function seedState(today = new Date()) {
  const t = isoDate(today);
  const wk = startOfWeek(today);
  const d = n => isoDate(addDays(wk, n)); // n = 0 Monday … 6 Sunday of this week
  const rel = n => isoDate(addDays(today, n));
  const mk = monthKey(today);
  const plan = [
    { id: uid('p'), date: d(0), time: '18:30', title: 'Pilates class', kind: 'event', done: false, repeat: 'weekly' },
    { id: uid('p'), date: d(0), title: 'Reply to the landlord', kind: 'task', done: true },
    { id: uid('p'), date: d(1), time: '17:30', title: 'Coffee with Mia', kind: 'event', done: false },
    { id: uid('p'), date: d(1), title: 'Book the dentist', kind: 'task', done: false },
    { id: uid('p'), date: d(2), time: '08:15', title: 'Mentor call with Sophie', kind: 'event', done: false },
    { id: uid('p'), date: d(2), title: 'Change the bathroom bulb', kind: 'task', done: false },
    { id: uid('p'), date: d(3), time: '12:30', title: 'Dentist', kind: 'event', done: false },
    { id: uid('p'), date: d(4), time: '10:00', title: 'Team meeting', kind: 'event', done: false },
    { id: uid('p'), date: d(4), title: 'Call Mum', kind: 'task', done: false },
    { id: uid('p'), date: d(5), time: '09:15', title: 'Run club', kind: 'event', done: false, repeat: 'weekly' },
    { id: uid('p'), date: d(5), time: '11:00', title: 'Brunch with Ana', kind: 'event', done: false },
    { id: uid('p'), date: d(5), title: 'Fix the wobbly shelf', kind: 'task', done: false },
    { id: uid('p'), date: d(6), title: 'Plan the week', kind: 'task', done: false, repeat: 'weekly' },
    { id: uid('p'), date: d(6), title: 'Sunday reset', kind: 'task', done: false },
  ];
  const habitDays = (skip = []) => Array.from({ length: 30 }, (_, i) => rel(-i)).filter((_, i) => !skip.includes(i % 7));
  const habits = [
    { id: uid('h'), name: 'Drink 2L of water', emoji: '💧', cadence: 'Every day', why: 'Clear skin and steady energy', days: habitDays([]).filter(d => d !== rel(0)) },
    { id: uid('h'), name: '10k steps', emoji: '👟', cadence: 'Every day', why: 'Move every day, even on desk days', days: habitDays([3]) },
    { id: uid('h'), name: 'Pilates or gym', emoji: '🧘', cadence: 'A few times a week', why: 'Strong, not just thin', days: habitDays([1, 3, 5]) },
    { id: uid('h'), name: 'Read before bed', emoji: '📖', cadence: 'Every day', why: 'Less scrolling, better sleep', days: habitDays([2, 6]) },
    { id: uid('h'), name: 'No-spend day', emoji: '🪙', cadence: 'A few times a week', why: 'Save without feeling it', days: habitDays([0, 1, 3, 4, 5]) },
  ];
  const goals = [
    { id: uid('g'), title: 'Emergency fund', area: 'Money', by: 'June 2027', emoji: '🏦', kind: 'number', current: 1640, target: 3000, unit: 'saved', note: 'Three months of rent saved, so we can take risks without panicking.', steps: [] },
    { id: uid('g'), title: 'Run my first 10K', area: 'Health', by: 'April 2027', emoji: '🏃', kind: 'steps', note: 'Strong body, clear head.', steps: [
      { id: uid('s'), text: 'Sign up for the race', done: true }, { id: uid('s'), text: 'Run 5K without stopping', done: false }, { id: uid('s'), text: 'Buy proper shoes', done: false }, { id: uid('s'), text: 'Three runs a week for a month', done: false }, { id: uid('s'), text: 'Run 8K', done: false } ] },
    { id: uid('g'), title: 'Finish the garden', area: 'Home', by: 'May 2027', emoji: '🌿', kind: 'steps', note: 'Somewhere to eat outside in summer.', steps: [
      { id: uid('s'), text: 'Clear the back bed', done: true }, { id: uid('s'), text: 'Order sleepers', done: true }, { id: uid('s'), text: 'Build raised beds', done: false }, { id: uid('s'), text: 'Plant herbs', done: false } ] },
    { id: uid('g'), title: 'Read 24 books', area: 'Learning', by: 'December 2027', emoji: '📚', kind: 'number', current: 7, target: 24, unit: 'books', note: 'Two a month, mostly fiction.', steps: [] },
  ];
  const challenges = [
    { id: uid('c'), name: '30-day glow up', start: rel(-9), length: 30, done: Array.from({ length: 8 }, (_, i) => rel(-9 + i)), tasks: ['Drink 2L of water', 'Face mask night', 'Morning sunlight walk', 'No phone for the first hour', 'Body scrub', 'Declutter one drawer', 'Hair mask', 'Journal for 10 minutes', 'Try a new healthy recipe', 'Stretch before bed', 'Paint your nails', 'Read for 30 minutes', 'Gua sha', 'A walk without headphones'] },
    { id: uid('c'), name: 'No-spend week', start: rel(-2), length: 7, done: [rel(-2), rel(-1)], task: 'Spend nothing today' },
  ];
  const meals = [
    { id: uid('m'), date: d(0), slot: 'breakfast', title: 'Overnight oats with berries' }, { id: uid('m'), date: d(0), slot: 'lunch', title: 'Chicken Caesar wrap' }, { id: uid('m'), date: d(0), slot: 'dinner', title: 'Red lentil soup', note: 'Some left' },
    { id: uid('m'), date: d(1), slot: 'breakfast', title: 'Green glow smoothie' }, { id: uid('m'), date: d(1), slot: 'lunch', title: 'Red lentil soup', note: 'Leftovers' }, { id: uid('m'), date: d(1), slot: 'dinner', title: 'Salmon rice bowl' },
    { id: uid('m'), date: d(2), slot: 'breakfast', title: 'Overnight oats with berries' }, { id: uid('m'), date: d(2), slot: 'lunch', title: 'Chicken Caesar wrap' }, { id: uid('m'), date: d(2), slot: 'dinner', title: 'Creamy pesto pasta' },
    { id: uid('m'), date: d(3), slot: 'breakfast', title: 'Green glow smoothie' }, { id: uid('m'), date: d(3), slot: 'lunch', title: 'Chicken Caesar wrap' }, { id: uid('m'), date: d(3), slot: 'dinner', title: 'Chickpea curry', note: 'Some left' },
    { id: uid('m'), date: d(4), slot: 'breakfast', title: 'Overnight oats with berries' }, { id: uid('m'), date: d(4), slot: 'lunch', title: 'Chickpea curry', note: 'Leftovers' }, { id: uid('m'), date: d(4), slot: 'dinner', title: 'Salmon rice bowl' },
    { id: uid('m'), date: d(5), slot: 'breakfast', title: 'Green glow smoothie' }, { id: uid('m'), date: d(5), slot: 'dinner', title: 'Sushi with Mia', note: 'Eating out' },
    { id: uid('m'), date: d(6), slot: 'breakfast', title: 'Overnight oats with berries' }, { id: uid('m'), date: d(6), slot: 'dinner', title: 'Red lentil soup' },
  ];
  const grocery = [
    { id: uid('gr'), name: 'Blueberries', qty: '250 g', emoji: '🫐', got: false }, { id: uid('gr'), name: 'Spinach', qty: '1 bag', emoji: '🥬', got: false },
    { id: uid('gr'), name: 'Lemons', qty: '3', emoji: '🍋', got: true }, { id: uid('gr'), name: 'Oat milk', qty: '2', emoji: '🥛', got: false },
    { id: uid('gr'), name: 'Greek yoghurt', qty: '500 g', emoji: '🥛', got: true }, { id: uid('gr'), name: 'Salmon fillets', qty: '2', emoji: '🐟', got: true },
    { id: uid('gr'), name: 'Sourdough', qty: '1', emoji: '🍞', got: true }, { id: uid('gr'), name: 'Red lentils', qty: '500 g', emoji: '🫘', got: false },
  ];
  const cats = [
    { id: 'groceries', name: 'Groceries', emoji: '🛒', budget: 450 }, { id: 'eating', name: 'Eating out', emoji: '🍝', budget: 160 },
    { id: 'transport', name: 'Transport', emoji: '🚌', budget: 120 }, { id: 'fun', name: 'Fun', emoji: '🎈', budget: 100 },
    { id: 'shopping', name: 'Shopping', emoji: '🛍️', budget: 120 }, { id: 'selfcare', name: 'Self-care', emoji: '🧴', budget: 60 },
    { id: 'home', name: 'Home', emoji: '🏠', budget: 150 }, { id: 'gifts', name: 'Gifts', emoji: '🎁', budget: 80 },
  ];
  const spending = [];
  const sp = (m, cat, amt, what, day) => spending.push({ id: uid('sp'), month: m, category: cat, amount: amt, what, date: `${m}-${String(day).padStart(2, '0')}` });
  const prevMonths = [5, 4, 3, 2, 1].map(n => shiftMonth(mk, -n));
  const totals = [1447, 2230, 2343, 2527, 2454];
  prevMonths.forEach((m, i) => { sp(m, 'groceries', Math.round(totals[i] * 0.32), 'Groceries', 6); sp(m, 'home', Math.round(totals[i] * 0.28), 'Rent top-up and bits', 2); sp(m, 'eating', Math.round(totals[i] * 0.14), 'Eating out', 14); sp(m, 'transport', Math.round(totals[i] * 0.1), 'Transport', 9); sp(m, 'fun', Math.round(totals[i] * 0.16), 'Fun', 20); });
  sp(mk, 'groceries', 151.68, 'Weekly shop', 2); sp(mk, 'groceries', 98.4, 'Top-up shop', 9); sp(mk, 'eating', 42.5, 'Pizza night', 5); sp(mk, 'eating', 49.23, 'Brunch', 7);
  sp(mk, 'transport', 95.1, 'Fuel', 3); sp(mk, 'shopping', 162.83, 'Winter coat', 8); sp(mk, 'selfcare', 16.16, 'Face masks', 4); sp(mk, 'home', 61.2, 'Lightbulbs and bin bags', 6);
  const money = {
    currency: '$',
    categories: cats,
    income: [
      { id: uid('in'), month: mk, name: 'Salary', note: '1st of the month', amount: 2850, received: true, emoji: '💼' },
      { id: uid('in'), month: mk, name: 'Side sales', note: 'Varies', amount: 420, received: false, emoji: '🎨' },
    ],
    bills: [
      { id: uid('b'), month: mk, name: 'Internet', amount: 40, due: rel(9), paid: false, emoji: '🌐' },
      { id: uid('b'), month: mk, name: 'Phone', amount: 35, due: rel(5), paid: false, emoji: '📱' },
      { id: uid('b'), month: mk, name: 'Streaming', amount: 14.99, due: rel(7), paid: false, emoji: '📺' },
      { id: uid('b'), month: mk, name: 'Electricity', amount: 86, due: rel(-3), paid: true, emoji: '⚡' },
      { id: uid('b'), month: mk, name: 'Water', amount: 29, due: rel(2), paid: false, emoji: '🚿' },
    ],
    spending,
  };
  const trips = [
    { id: uid('t'), name: 'Lisbon', country: '🇵🇹 Portugal', emoji: '🌊', start: rel(16), end: rel(20), budget: 1080,
      out: { time: '10:20', ref: 'TP1351' }, home: { time: '15:45', ref: 'TP1360' }, stay: 'Casa Alfama guesthouse · check in 15:00',
      categories: [ { id: 'stay', name: 'Stay', emoji: '🛏️', budget: 420 }, { id: 'getting', name: 'Getting there', emoji: '✈️', budget: 180 }, { id: 'food', name: 'Food', emoji: '🍽️', budget: 250 }, { id: 'fun', name: 'Fun', emoji: '🎟️', budget: 150 }, { id: 'other', name: 'Other', emoji: '🧾', budget: 80 } ],
      spending: [ { id: uid('ts'), category: 'getting', amount: 168, what: 'Flights' }, { id: uid('ts'), category: 'stay', amount: 120, what: 'Guesthouse deposit' }, { id: uid('ts'), category: 'fun', amount: 35, what: 'Fado show tickets' } ],
      todo: [ { id: uid('tt'), text: 'Book the Sintra train', done: false }, { id: uid('tt'), text: 'Download offline maps', done: false }, { id: uid('tt'), text: 'Exchange some euros', done: false } ],
      packing: [ { id: uid('pk'), text: 'Passports', packed: true }, { id: uid('pk'), text: 'Chargers', packed: true }, { id: uid('pk'), text: 'Walking shoes', packed: false }, { id: uid('pk'), text: 'Rain jacket', packed: false }, { id: uid('pk'), text: 'Sunscreen', packed: false }, { id: uid('pk'), text: 'Travel adapter', packed: true } ] },
  ];
  const year = {
    areas: [
      { id: 'home', name: 'Home', emoji: '🏡', rating: 3, weight: 2, focus: true, want: 'A garden we actually sit in', blocker: '' },
      { id: 'health', name: 'Health', emoji: '🌿', rating: 2, weight: 3, focus: true, want: 'Run a 10K and sleep properly', blocker: 'Late nights on the sofa' },
      { id: 'money', name: 'Money', emoji: '💰', rating: 2, weight: 3, focus: true, want: 'Three months of rent in the bank', blocker: 'Eating out adds up' },
      { id: 'people', name: 'People', emoji: '💛', rating: 4, weight: 2, focus: false, want: 'See friends every week', blocker: '' },
      { id: 'work', name: 'Work', emoji: '💼', rating: 3, weight: 2, focus: false, want: 'A calmer week', blocker: '' },
      { id: 'travel', name: 'Travel', emoji: '✈️', rating: 3, weight: 1, focus: false, want: 'Two trips, one of them somewhere new', blocker: '' },
    ],
    word: 'Steady',
    board: [],
  };
  const routines = [
    { id: uid('r'), name: 'Morning routine', emoji: '🌅', when: 'morning', steps: [{ id: uid('rs'), text: 'Glass of water' }, { id: uid('rs'), text: 'Open the curtains, 5 min of light' }, { id: uid('rs'), text: 'Stretch' }, { id: uid('rs'), text: 'Look at today in Plan' }], log: { [rel(-1)]: [], [rel(-2)]: [] } },
    { id: uid('r'), name: 'Evening wind-down', emoji: '🌙', when: 'evening', steps: [{ id: uid('rs'), text: 'Kitchen reset' }, { id: uid('rs'), text: 'Lay out tomorrow' }, { id: uid('rs'), text: 'Phone on the charger, out of the bedroom' }, { id: uid('rs'), text: 'Read 10 pages' }], log: {} },
    { id: uid('r'), name: 'Sunday wind-down', emoji: '🧺', when: 'weekly', steps: [{ id: uid('rs'), text: 'Laundry on' }, { id: uid('rs'), text: 'Plan the meals' }, { id: uid('rs'), text: 'Check the money page' }, { id: uid('rs'), text: 'Water the plants' }], log: {} },
  ];
  routines[0].log[rel(-1)] = routines[0].steps.map(x => x.id); routines[0].log[rel(-2)] = routines[0].steps.slice(0, 3).map(x => x.id);
  const projects = [
    { id: uid('pj'), name: 'Garden raised beds', emoji: '🪴', status: 'active', area: 'Home', due: rel(40), note: 'Two beds along the back fence, herbs in one, salad in the other.', tasks: [{ id: uid('pt'), text: 'Measure the back fence', done: true }, { id: uid('pt'), text: 'Order sleepers', done: true }, { id: uid('pt'), text: 'Build frame one', done: false }, { id: uid('pt'), text: 'Buy compost', done: false }] },
    { id: uid('pj'), name: 'Hallway tablet hub', emoji: '📱', status: 'active', area: 'Home', due: rel(10), note: 'Wall-mount the tablet by the door, charger hidden behind the frame.', tasks: [{ id: uid('pt'), text: 'Pick a wall mount', done: true }, { id: uid('pt'), text: 'Run the cable behind the trim', done: false }, { id: uid('pt'), text: 'Set up kiosk mode', done: false }] },
    { id: uid('pj'), name: 'Family photo book', emoji: '📖', status: 'idea', area: 'People', due: '', note: 'One a year, printed, for the shelf.', tasks: [{ id: uid('pt'), text: 'Pick 60 photos', done: false }] },
    { id: uid('pj'), name: 'Switch energy supplier', emoji: '⚡', status: 'done', area: 'Money', due: rel(-20), note: 'Saved about $18 a month.', tasks: [{ id: uid('pt'), text: 'Compare tariffs', done: true }, { id: uid('pt'), text: 'Sign up', done: true }] },
  ];
  const notes = [
    { id: uid('n'), title: 'Wifi', body: 'Guest network: HomeHub-Guest\nAsk for the password, it is on the fridge.', color: 'yellow', pinned: true, at: rel(-30) },
    { id: uid('n'), title: 'Plumber', body: 'Dave, came for the boiler in October. Said the pressure valve is fine until next service.', color: 'blue', pinned: false, at: rel(-12) },
    { id: uid('n'), title: 'Gift ideas', body: 'Mum: the blue scarf from the market\nAna: ceramics class voucher', color: 'rose', pinned: true, at: rel(-4) },
    { id: uid('n'), title: 'Recipe to try', body: 'Miso butter salmon, 20 minutes, the one from the Saturday paper.', color: 'green', pinned: false, at: rel(-2) },
  ];
  const reset = { lastReset: rel(-6), wins: '', drop: '', history: [{ date: rel(-6), wins: 'Garden bed one is built', drop: 'Checking email after 9pm', done: 9, total: 10 }, { date: rel(-13), wins: 'Finished the photo cull', drop: '', done: 8, total: 10 }], items: [
    { id: uid('rt'), group: 'Home', text: 'Clear every surface', done: true }, { id: uid('rt'), group: 'Home', text: 'Fridge clean-out', done: true }, { id: uid('rt'), group: 'Home', text: 'Bins out, recycling sorted', done: false }, { id: uid('rt'), group: 'Home', text: 'Change the bed', done: false },
    { id: uid('rt'), group: 'Admin', text: 'Pay what is due this week', done: true }, { id: uid('rt'), group: 'Admin', text: 'Inbox to zero on the hub', done: false }, { id: uid('rt'), group: 'Admin', text: 'Plan next week', done: false },
    { id: uid('rt'), group: 'Self', text: 'Pick the meals', done: true }, { id: uid('rt'), group: 'Self', text: 'Book one thing to look forward to', done: false }, { id: uid('rt'), group: 'Self', text: 'Early night', done: false } ] };
  const bucket = [
    { id: uid('bk'), text: 'See the northern lights', emoji: '🌌', category: 'Travel', done: false, when: '', note: 'Tromsø in February, or Iceland.' },
    { id: uid('bk'), text: 'Run a half marathon', emoji: '🏅', category: 'Health', done: false, when: '', note: '' },
    { id: uid('bk'), text: 'Learn to make fresh pasta', emoji: '🍝', category: 'Food', done: true, when: rel(-90), note: 'Nonna-level, not yet. Edible, yes.' },
    { id: uid('bk'), text: 'Sleep in a treehouse', emoji: '🌳', category: 'Travel', done: false, when: '', note: '' },
    { id: uid('bk'), text: 'Host a proper dinner party for eight', emoji: '🍽️', category: 'People', done: false, when: '', note: '' },
    { id: uid('bk'), text: 'Grow something we actually eat', emoji: '🥬', category: 'Home', done: false, when: '', note: 'Raised beds first.' },
  ];
  const workouts = [
    { id: uid('w'), date: d(0), title: 'Pilates class', type: 'Pilates', minutes: 50, done: d(0) <= t },
    { id: uid('w'), date: d(1), title: 'Easy run 5K', type: 'Run', minutes: 32, done: d(1) <= t },
    { id: uid('w'), date: d(3), title: 'Upper body and core', type: 'Strength', minutes: 40, done: d(3) < t },
    { id: uid('w'), date: d(5), title: 'Run club intervals', type: 'Run', minutes: 45, done: false },
    { id: uid('w'), date: d(6), title: 'Long walk', type: 'Walk', minutes: 60, done: false },
    { id: uid('w'), date: isoDate(addDays(wk, -5)), title: 'Pilates flow', type: 'Pilates', minutes: 45, done: true }, { id: uid('w'), date: isoDate(addDays(wk, -4)), title: 'Lower body strength', type: 'Strength', minutes: 40, done: true }, { id: uid('w'), date: isoDate(addDays(wk, -2)), title: 'Run 6K', type: 'Run', minutes: 38, done: true },
    { id: uid('w'), date: isoDate(addDays(wk, -12)), title: 'Pilates', type: 'Pilates', minutes: 45, done: true }, { id: uid('w'), date: isoDate(addDays(wk, -9)), title: 'Run 5K', type: 'Run', minutes: 33, done: true },
  ];
  const library = [
    { id: uid('l'), title: 'Tomorrow, and Tomorrow, and Tomorrow', by: 'Gabrielle Zevin', type: 'Book', status: 'now', rating: 0, finished: '', note: 'Page 140' },
    { id: uid('l'), title: 'Salt Fat Acid Heat', by: 'Samin Nosrat', type: 'Book', status: 'queue', rating: 0, finished: '', note: '' },
    { id: uid('l'), title: 'The Bear', by: 'Season 3', type: 'Show', status: 'now', rating: 0, finished: '', note: 'Episode 4' },
    { id: uid('l'), title: 'Piranesi', by: 'Susanna Clarke', type: 'Book', status: 'done', rating: 5, finished: rel(-40), note: 'Strange and lovely.' },
    { id: uid('l'), title: 'Cautionary Tales', by: 'Tim Harford', type: 'Podcast', status: 'queue', rating: 0, finished: '', note: 'The Titanic episode first' },
    { id: uid('l'), title: 'Past Lives', by: 'Celine Song', type: 'Film', status: 'done', rating: 4, finished: rel(-70), note: '' },
  ];
  const learning = [
    { id: uid('le'), name: 'Portuguese basics', emoji: '🇵🇹', kind: 'Language', total: 30, done: 11, next: 'Lesson 12: ordering food', note: 'Before Lisbon.' },
    { id: uid('le'), name: 'Sourdough course', emoji: '🍞', kind: 'Course', total: 8, done: 3, next: 'Shaping and scoring', note: '' },
    { id: uid('le'), name: 'Piano, grade 1 pieces', emoji: '🎹', kind: 'Skill', total: 12, done: 2, next: 'Minuet in G, right hand', note: '15 minutes after dinner.' },
  ];
  const chores = [
    { id: uid('ch'), name: 'Bins out', emoji: '🗑️', every: 7, lastDone: rel(-8), who: 'Sam' }, { id: uid('ch'), name: 'Hoover downstairs', emoji: '🧹', every: 7, lastDone: rel(-3), who: 'Alex' },
    { id: uid('ch'), name: 'Water the plants', emoji: '🪴', every: 2, lastDone: rel(-2), who: '' }, { id: uid('ch'), name: 'Change the bed', emoji: '🛏️', every: 14, lastDone: rel(-12), who: 'Sam' },
    { id: uid('ch'), name: 'Clean the bathroom', emoji: '🛁', every: 7, lastDone: rel(-1), who: 'Alex' }, { id: uid('ch'), name: 'Descale the kettle', emoji: '🫖', every: 30, lastDone: rel(-35), who: '' },
    { id: uid('ch'), name: 'Boiler service', emoji: '🔥', every: 365, lastDone: rel(-300), who: '' }, { id: uid('ch'), name: 'Smoke alarm test', emoji: '🚨', every: 30, lastDone: rel(-10), who: '' },
    { id: uid('ch'), name: 'Car MOT', emoji: '🚗', every: 365, lastDone: rel(-340), who: '' }, { id: uid('ch'), name: 'Wash the windows', emoji: '🪟', every: 90, lastDone: null, who: '' },
  ];
  const yr = today.getFullYear();
  const bd = (m, dd, y) => `${y}-${String(m).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
  const soon = addDays(today, 12); const soon2 = addDays(today, 40);
  const people = [
    { id: uid('pe'), name: 'Mum', emoji: '💐', relation: 'Family', birthday: bd(soon.getMonth() + 1, soon.getDate(), yr - 63), lastContact: rel(-6), every: 7, note: 'Likes a call on Sunday afternoons.', gifts: 'The blue scarf from the market' },
    { id: uid('pe'), name: 'Ana', emoji: '🎨', relation: 'Friend', birthday: bd(soon2.getMonth() + 1, soon2.getDate(), yr - 33), lastContact: rel(-2), every: 14, note: 'Brunch most Saturdays.', gifts: 'Ceramics class voucher' },
    { id: uid('pe'), name: 'Mia', emoji: '🍣', relation: 'Friend', birthday: '', lastContact: rel(-20), every: 14, note: 'Moved to the new flat in October, ask how it is.', gifts: '' },
    { id: uid('pe'), name: 'Grandad Joe', emoji: '🎣', relation: 'Family', birthday: bd(3, 14, yr - 84), lastContact: rel(-15), every: 10, note: 'Prefers a proper phone call to messages.', gifts: 'Fishing magazine subscription' },
    { id: uid('pe'), name: 'Sophie', emoji: '💼', relation: 'Work', birthday: '', lastContact: rel(-1), every: 30, note: 'Mentor. Monthly call.', gifts: '' },
  ];
  return { version: STATE_VERSION, created: t, settings: { name: 'our home', nightStart: '22:30', nightEnd: '06:30', nightDim: true, workoutTarget: 3, theme: 'graphite', showSeed: true, glass: 'medium', wallpaper: 'none', wallpaperPhoto: '', wallpaperDim: 45, screensaverAfter: 0, screensaverMode: 'clock' }, inbox: [], plan, habits, goals, challenges, meals, grocery, money, trips, year, routines, projects, notes, reset, bucket, workouts, library, learning, chores, people };
}

export function emptyState(today = new Date()) {
  const s = seedState(today);
  return { ...s, inbox: [], plan: [], habits: [], goals: [], challenges: [], meals: [], grocery: [], money: { currency: '$', categories: s.money.categories, income: [], bills: [], spending: [] }, trips: [], year: { ...s.year, areas: s.year.areas.map(a => ({ ...a, rating: 3, weight: 2, focus: false, want: '', blocker: '' })), word: '' }, routines: [], projects: [], notes: [], reset: { items: s.reset.items.map(i => ({ ...i, done: false })), lastReset: null, wins: '', drop: '', history: [] }, bucket: [], workouts: [], library: [], learning: [], chores: [], people: [] };
}
