# Home Hub

A calm, cream-coloured family life planner built for a wall-mounted Android tablet (the ApoloSign in the hallway, or any Android tablet, iPad or laptop browser). It is a small static web app: three files of plain HTML, CSS and JavaScript, no build step, no accounts, no server. Everything is saved on the device itself.

Pages, grouped as in the sidebar:

- **Home**: today's plan, habits to tick, routines, tonight's dinner, grocery progress, chores due, bills coming up, goals, inbox of caught thoughts.
- **Productivity**: **Plan** (week board and day view, weekly repeats), **Habits** (tap grid with 14, 21 or 30 days per page depending on screen width, streaks), **Routines** (morning, evening, weekly step lists that reset daily), **Projects** (doing / someday / done with tasks), **Notes** (sticky notes, pinned first), **Weekly reset** (checklist with wins, one thing to drop, and history).
- **Vision**: **Your year** (life wheel: rate each area, pick focus areas, word of the year), **Goals** (cards with steps or a number target), **Bucket list**.
- **Self-care**: **Challenges** (30-day style daily tasks), **Workouts** (week strip, minutes, four-week bars), **Meals** (week grid plus grocery list).
- **Lifestyle**: **Money** (left to spend, safe-to-spend today, six-month bars, budgets, bills, money in), **Library** (books, shows, films, podcasts: up next / in progress / finished with ratings), **Learning** (courses and skills with lesson counts), **Travel** (countdown, trip budget by category, to do, packing), **Household** (chores on a rhythm: tick and the clock restarts), **People** (birthdays coming up, who to reach out to, gift ideas).
- **Settings**: look (theme), greeting, currency, clock format, night dim hours, workouts-a-week target, full screen, voice and assistant, backup, restore, clear, reload sample.

There is a microphone in the top bar: speak to dictate into any field, or say what to add ("add milk to the grocery list", "remind me to call Mum on Friday"). Speech is turned into text on the tablet itself. With the optional assistant connected, you can ask questions and give instructions in plain words. See **Voice** below and `VOICE.md`.

Every delete (a task, a grocery item, a goal, a photo) shows an Undo toast for seven seconds instead of asking first. Every tap target is at least 44px, text and controls meet WCAG 2.2 AA contrast in all four themes, icon buttons have accessible names, modals trap focus, and the night overlay wakes on any key or tap.

Design is modelled on the layout of Templates by Gabi's Life Planner (sidebar + hubs, powder-blue selection, serif headings, cream cards). All code and sample content here is original.

## Run it

Any static web server works. From this folder:

```bash
python3 -m http.server 8787 --bind 0.0.0.0     # then open http://<this-computer-ip>:8787/
```

or `npm run serve`. Opening `index.html` straight from the file system also works (the offline cache is skipped in that case).

## Put it on the ApoloSign tablet

The tablet only needs a browser and a URL. Pick one way to host the files, then set the tablet up.

**1. Host the folder somewhere the tablet can reach**

- *Easiest, needs nothing at home:* push this folder to GitHub Pages (Settings → Pages on the fork, folder `/homehub` on the branch). The URL becomes `https://<user>.github.io/openhuman/homehub/`.
- *Fully local:* run `python3 -m http.server 8787 --bind 0.0.0.0` on any always-on machine at home (a Raspberry Pi, a NAS, the desktop) and use `http://<that-ip>:8787/`.
- *No server at all:* copy the folder onto the tablet with a USB cable or a file-sharing app and open `index.html` in Chrome with a `file://` URL. Backups then matter more, because a browser data clear wipes the planner.

**2. Install on the tablet**

1. Open the URL in Chrome on the tablet. Tap the ⋮ menu → **Add to Home screen** (or **Install app**). Chrome uses the manifest here, so it opens full-screen in landscape with no address bar.
2. For a proper wall display, install **Fully Kiosk Browser** from the Play Store, set the Start URL to your hub URL, and turn on *Kiosk mode*, *Keep screen on*, *Screen off at night* (or leave the hub's own night dim on) and *Reload on wifi reconnect*. The free version does everything needed; the paid Plus licence adds PIN-locked kiosk mode so guests cannot leave the app.
3. On the tablet: **Settings → Display → Screen timeout → Never** (or 30 min) and turn auto-rotate off in landscape. Keep it plugged in.
4. In the hub's own **Settings** page, set the greeting name and currency, and switch off the sample data with **Clear all** when you are ready to start fresh.

The manifest pins the installed app to landscape on purpose: the hub is designed for a landscape wall mount at 1280×800 and up, and every layout decision assumes it. Narrow and portrait widths still work as a safety net, but they are not the product. (WCAG 1.3.4 treats a fixed orientation as a failure unless the orientation is essential; here the mount makes it essential.)

ApoloSign tablets ship with stock Android 11 to 15 depending on the model and a 1280×800 or 1920×1200 landscape screen. The layout is tuned for 1280×800 first and scales up from there.

## Looks

Settings → Look switches between four complete themes, each with its own type, surfaces and shape language, not just colours:

- **Graphite** (default): near-black glass panels over a fine grid, Space Grotesk, JetBrains Mono for every figure, one ice-blue accent with a soft glow on progress.
- **Frost**: light frosted glass over soft colour fields, Manrope, pill buttons, gradient progress.
- **Mono**: editorial. No cards, hairline rules and 2px section bars, Archivo in tight uppercase, mono numbers, a single signal orange.
- **Cream**: the warm paper planner with Instrument Serif headings and a handwritten accent.

**Wallpaper, glass and screensaver** (Settings → Wallpaper): six built-in gradient wallpapers or a photo from the tablet (stored on-device at about 40 KB), a fade slider that keeps text readable over it (when a wallpaper's tone fights the look, say a dark photo under Mono or Cream, the fade is held at a floor of 55% for the light looks and 65% for Graphite, and Settings says so; every look also gives its cards a surface over a wallpaper, including Mono, whose cards are otherwise transparent), four glass levels from solid to heavy that set how see-through the cards are and how much they blur, and a screensaver that starts after 2 to 30 idle minutes showing a big clock, a slideshow of every photo in the planner, or the wallpaper. Night dim still takes over at night. Any tap or key wakes it.

Themes live in `styles.css` under `:root[data-theme=…]`; everything else reads CSS variables, so a new theme is one block. Each theme defines `--ink-3` (tertiary text), `--accent-text` (accent used as text) and `--bar` (progress fills) at contrast-safe values; keep that when adding one.

## Google Calendar

Settings → Connections shows your Google events on Plan and Home, read-only, with no Google sign-in on the tablet. It works through a small bridge that runs in your own Google account:

1. On a computer, open script.google.com signed in to the account whose calendars you want, and create a new project.
2. Paste in `homehub/google-bridge/Code.gs`, change `SECRET` to a long phrase, and optionally list the calendars to include (names or IDs; empty means all).
3. Deploy → New deployment → Web app, execute as Me, access Anyone. Approve the read-only calendar permission.
4. Copy the `/exec` URL, tap Connect in the hub, paste the URL and secret.

The tablet polls the bridge every 15 minutes (and when the page comes back into view), keeps the last good result so events still show offline, and marks them with the calendar's colour. All-day and multi-day events expand to one row per day. Events open a read-only card; change them in Google Calendar. Anyone with the URL and secret can read the events, so treat the pair as a password. The bridge is a single file with no dependencies and never writes.

Why not Google's normal sign-in: OAuth tokens expire hourly and a kiosk that nobody is signed into would keep prompting. The bridge never needs re-authorising.

## Voice

Tap the microphone next to "Catch a thought" (or the one in any form's title bar), speak, and tap it again. The recording is turned into text **on the tablet** by OpenAI's Whisper running in the browser (`voice.js`, via transformers.js); no audio ever leaves the device, and after the first use it works offline. The browser's own speech recognition is not used because it sends audio to Google and does not work in Fully Kiosk. `VOICE.md` compares the private routes and explains the choice.

What happens to the words:

1. **A text field was selected**: the words are typed into it at the caret. That is how you fill in forms by voice.
2. **Assistant connected** (Settings → Assistant): the words and a compact, photo-free copy of the planner go to your own Apps Script bridge (`google-bridge/Assistant.gs`), which asks Claude. It answers aloud and can add or change anything (plan, grocery, habits, chores, bills, meals, notes, goals, routines, projects, people, workouts, challenges). Every change is checked against the hub's own lists before it is applied and shows an Undo.
3. **Otherwise** a small built-in parser proposes an action in a confirmation sheet: grocery items ("add eggs and butter to the shopping list"), a sticky note ("note the gate code is 4411"), a plan item with day and time ("dentist tomorrow at 3", "remind me to call Mum on Friday"), or the inbox for anything else.

Settings → Voice chooses the speech model (**Tiny**, about 41 MB, the default for the ApoloSign; **Base**, about 77 MB, hears better and takes about twice as long), downloads it ahead of time, turns spoken replies on or off (the tablet's own offline voice), and optionally points the hub at a whisper server on your home network for speed (`VOICE.md` has a fifteen-line server and the mixed-content note).

**Tablet side, one time, in Fully Kiosk Browser**: Settings → **Web Content Settings → Enable Microphone Access** must be on, and Android itself must grant Fully the microphone (Android Settings → Apps → Fully Kiosk Browser → Permissions → Microphone → Allow). The first tap on the mic shows the browser's permission prompt once; allow it. The first use also downloads the model, about a minute on home wifi, with progress shown in the toast. Expect a few seconds of "working out what you said" on the tablet's CPU; a laptop is near-instant. The page must be served over HTTPS (GitHub Pages is) or from `localhost`, or browsers refuse the microphone.

To check the model on a device with no microphone, set `localStorage.setItem('homehub.debug','1')`, reload, and run `homehubVoice.transcribeUrl('<url of a short wav/mp3>')` in the console.

## Photos

Goals, habits, trips and people can carry a photo, and Your year has a vision board. Tap the camera, pick a picture from the tablet, and it is shrunk to about 900 px and stored with the rest of the data on the device (roughly 40 to 90 KB each; browsers allow about 5 MB in total, Settings shows the count). In Fully Kiosk Browser turn on *Web Content → Enable file uploads* so the picker opens. Photos are included in backups.

## Data, backup, restore

- Data lives in the browser's local storage on that one device (key `homehub.v1`). Nothing is sent anywhere.
- **Settings → Copy backup** copies the whole planner as JSON text. Paste it into a note, email or file. **Paste backup** restores it on the same or another device.
- **Clear all** empties every page but keeps the budget categories and the reset checklist; **Load sample** brings the demo content back.
- Backups from an earlier version of the hub restore fine: lists that did not exist then are created empty.
- To debug, run `localStorage.setItem('homehub.debug','1')` in the browser console and the app logs every action with a `[homehub]` prefix.

## Files

| File | Role |
| --- | --- |
| `index.html` | Shell: sidebar, main area, modal root, toast, night overlay |
| `styles.css` | Theme tokens and all layout |
| `app.js` | State, storage, routing by `#hash`, page renderers, forms, actions, clock and night dim |
| `logic.js` | Pure helpers (dates, money, habit counts, budgets, challenge progress, wheel geometry, backup validation, voice command parsing, assistant actions) |
| `seed.js` | Sample household data generated relative to today, plus an empty state |
| `icons.js` | Line icons for the sidebar and buttons |
| `voice.js` | Microphone recording, on-device Whisper via transformers.js, optional LAN speech server |
| `google-bridge/Code.gs` | Apps Script that serves your Google events as JSON for the hub |
| `google-bridge/Assistant.gs` | Apps Script that asks Claude what to say and do with what you said, holding your API key |
| `VOICE.md` | Why voice is on-device, the LAN-server alternative, and what the words can do |
| `sw.js`, `manifest.webmanifest`, `icon.svg` | Offline cache and home-screen install |
| `logic.test.mjs` | Unit tests for `logic.js` and the seed (`npm test`, needs Node 20+) |

## Tests

```bash
cd homehub && npm test
```

Browser smoke test used during development: load every page at 1280×800 in headless Chromium, tap a habit, catch a thought, add a plan item, reload, add spending, and check there are no console errors. See the repo's `scripts/debug` conventions if you want to wire that into CI.
