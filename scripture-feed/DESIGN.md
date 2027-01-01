# Design System: Scripture Feed (Torah · Dhammapada · Gītā)

## 1. Visual Theme & Atmosphere
A painted night sky behind a single verse. Gallery-airy density (3), offset variance (5), fluid motion (5).
The only bright thing on screen is the text; chrome is frosted glass that recedes. Each tradition has
its own sky and one metal accent; the sky's light source drifts from left to right as the reader moves
through the book, so position in the text is felt, not read. A Paper mode inverts to warm stock for daylight.

## 2. Color Palette & Roles
Night, Torah: **Techelet Deep** (#0f1731) canvas, **Techelet Lit** (#24398a) light source, **Ink Night** (#070a17) edge, **Temple Gold** (#d9b65c) accent.
Night, Dhamma: **Umber Deep** (#2b1407), **Saffron Lit** (#8a4a14), **Ember Edge** (#140902), **Robe Saffron** (#f0b453) accent.
Night, Gītā: **Lotus Deep** (#2a0a1e), **Lotus Lit** (#7a2350), **Night Edge** (#14040d), **Ghee Gold** (#f0c27d) accent.
Shared night text: **Vellum** (#f3ecdb) primary, 68% for secondary, 42% for tertiary. Glass: white at 8% and 14%; lines white at 14%.
Paper mode: **Stock** (#f4f0e7 / #f7efe2 / #f8eef1 per tradition), **Ink** (#1d1b17), accents **Techelet** (#2f4fa2), **Saffron** (#b8651f), **Lotus** (#8f2a52).
Semantic: **Cleared** (#7fd29a), **Pending** (#f2c46b), **Blocked** (#f08a7a). One accent on screen at a time. Never pure black.

## 3. Typography Rules
- **Scripture (Latin, Cyrillic, Vietnamese):** Literata, 1.5× base, weight 500, line-height 1.45, text-wrap balance.
- **Hebrew, Yiddish, Aramaic:** Noto Serif Hebrew, 1.85× base, line-height 1.7, RTL, cantillation toggle keeps vowel points.
- **Sanskrit, Hindi:** Noto Serif Devanagari, 1.5× base, line-height 1.8.
- **Display (sheet titles, ornament numerals):** Fraunces, weight 300 to 500, tight tracking.
- **UI:** Manrope. Labels in small caps 0.68rem, 0.06em tracking. Inter and generic serifs banned.
- Translations sit under the original with a 2px accent rule on the reading side, and a small-caps credit line: translator + licence badge.

## 4. Component Stylings
- **Verse card:** full viewport, snap-aligned, grid rows meta / body / foot. Body max 33rem, vertically centered.
  A faint ornament behind the text (4.5% vellum) shows the reference in the tradition's own numerals:
  Hebrew gematria (א:א), Devanagari digits (२.४७), Arabic numerals for the Dhammapada.
- **Reference chip:** glass pill, accent dot, 0.74rem, book-specific context (parashah, vagga, adhyāya).
- **Action rail:** five 46px glass circles bottom-right (Save, Explain, Context, Copy, Report), 0.58rem labels.
  Active state fills with the accent; Save pops 1.22× on tap. Explain lights up only when commentary exists.
- **Sheets:** bottom sheets, 22px top radius, tradition-tinted surface, 0.28s rise. Commentary blocks carry a
  3px accent rule, author line, and a licence badge. Settings options are two-column above 560px.
- **Licence badges:** small caps pills; green Cleared, amber Pending, red Blocked, read from source metadata.
- **Loading:** skeleton bars in the card's own layout, never a spinner or "Loading…" text.
- **Empty states:** one calm sentence in secondary colour ("Nothing saved yet.").

## 5. Layout Principles
Single column everywhere. 16px minimum gutter, 66px right gutter on phones for the rail. No overlapping text.
Tabs collapse to tradition names only under 480px. Sheets cap at 40rem and 86% height.
No horizontal scroll. Touch targets 38px in the top bar, 46px in the rail.

## 6. Motion & Interaction
Card body eases from 55% opacity and 10px below to rest in 0.45s when it becomes the active card.
Background repaints at 40 steps across the book, not per frame. Rail buttons scale to 0.92 on press.
All motion on transform and opacity only, and disabled under prefers-reduced-motion. Keyboard: arrows or j/k
move, S saves, E explains, C context, N toggles Night/Paper.

## 7. Anti-Patterns (Banned)
No emojis as icons. No AI-generated explanation presented as commentary. No paywall between a reader and the text.
No stock imagery of the traditions. No neon glows. No centred marketing hero: the app opens on the verse.
No "swipe up" prompts. No fabricated ratings or reading statistics; the streak counts real days opened.
