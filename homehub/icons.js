// Line icons for the sidebar (24×24, 1.6px stroke). Hand-drawn in the style of Lucide so the nav reads as one set.
const P = {
  home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10.5V20h13v-9.5"/><path d="M10 20v-5h4v5"/>',
  plan: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  habits: '<path d="M17 3.5 20.5 7 17 10.5"/><path d="M3.5 7h17"/><path d="M7 20.5 3.5 17 7 13.5"/><path d="M20.5 17h-17"/>',
  routines: '<path d="M4 16h16"/><path d="M6.5 16a5.5 5.5 0 0 1 11 0"/><path d="M12 5v2M5 9l1.4 1.4M19 9l-1.4 1.4M2.5 20h19"/>',
  projects: '<path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h4.2l2 2H19a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5z"/>',
  notes: '<path d="M7 3.5h7l4.5 4.5v12.5h-11.5z"/><path d="M14 3.5V8h4.5M9.5 12.5h5M9.5 16h5"/>',
  reset: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4v4.5H9"/>',
  year: '<circle cx="12" cy="12" r="8.5"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  goals: '<path d="M6 21V4"/><path d="M6 4h11l-2.5 4 2.5 4H6"/>',
  bucket: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1.1 5.9L12 16.9l-5.3 2.8 1.1-5.9-4.3-4.1 5.9-.8z"/>',
  challenges: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.5 9.5h.01M8.5 14.5h.01M12 9.5h4M12 14.5h4"/>',
  workouts: '<path d="M6.5 8.5v7M17.5 8.5v7M3.5 10.5v3M20.5 10.5v3M6.5 12h11"/>',
  meals: '<path d="M4 10h13a6.5 6.5 0 0 1-13 0z"/><path d="M17 11.5h2.5a2 2 0 0 1 0 4H16"/><path d="M7.5 6.5c0-1 1-1 1-2M11 6.5c0-1 1-1 1-2"/>',
  money: '<rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M3 10.5h18M7 14.5h3"/>',
  library: '<path d="M5 4h3v16H5zM10 4h3v16h-3z"/><path d="m15.5 4.5 3 .6-3.2 14.8-3-.6z"/>',
  learning: '<path d="m2.5 9 9.5-4.5L21.5 9 12 13.5z"/><path d="M6.5 11v4.5c0 1.5 2.5 3 5.5 3s5.5-1.5 5.5-3V11"/><path d="M21.5 9v5"/>',
  travel: '<path d="m3.5 11.5 17-7.5-4.5 17-3.5-7z"/><path d="M12.5 14 20.5 4"/>',
  household: '<path d="M4 11 12 4.5 20 11"/><path d="M6 9.5V19.5h12V9.5"/><path d="M9.5 19.5v-5h5v5"/>',
  people: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><path d="M15.5 5.6a3.2 3.2 0 0 1 0 5.8"/><path d="M16.8 13.7A5.5 5.5 0 0 1 20.5 19"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
  inbox: '<path d="M3.5 13.5V18a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-4.5"/><path d="M3.5 13.5 6 6h12l2.5 7.5h-5a3.5 3.5 0 0 1-7 0z"/>',
  camera: '<path d="M4 8.5h3l1.5-2.5h7L17 8.5h3v10H4z"/><circle cx="12" cy="13.5" r="3"/>',
  pencil: '<path d="m4 20 4-1L19.5 7.5a1.6 1.6 0 0 0 0-2.3l-.7-.7a1.6 1.6 0 0 0-2.3 0L5 16z"/><path d="m14.5 6.5 3 3"/>',
};
export function icon(name, size = 20) {
  const d = P[name] || P.notes;
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
}
export const ICON_NAMES = Object.keys(P);
// Action glyphs added after the design review so icon buttons share one stroke family.
Object.assign(P, {
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5M8.5 20.5h7"/>',
  spark: '<path d="M12 3.5 13.8 9.2 19.5 11 13.8 12.8 12 18.5 10.2 12.8 4.5 11 10.2 9.2z"/><path d="M19 3v3M17.5 4.5h3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  'chevron-left': '<path d="m14.5 6-6 6 6 6"/>',
  'chevron-right': '<path d="m9.5 6 6 6-6 6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6.5 6.5l2 2M15.5 15.5l2 2M6.5 17.5l2-2M15.5 8.5l2-2"/>',
  flag: '<path d="M6 21V4"/><path d="M6 4h11l-2.5 4 2.5 4H6"/>',
  users: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><path d="M15.5 5.6a3.2 3.2 0 0 1 0 5.8"/><path d="M16.8 13.7A5.5 5.5 0 0 1 20.5 19"/>',
  gift: '<rect x="3.5" y="9" width="17" height="11" rx="1.5"/><path d="M3.5 13h17M12 9v11"/><path d="M12 9c-1.5-3-5-3-5-1s3 1 5 1zm0 0c1.5-3 5-3 5-1s-3 1-5 1z"/>',
  cake: '<path d="M4 20h16v-6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2z"/><path d="M4 16c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 4 0"/><path d="M8 12V9M12 12V8M16 12V9"/>',
});
