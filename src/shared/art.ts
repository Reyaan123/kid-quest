/**
 * Flat illustrations and line icons as inline SVG (trusted, static markup).
 * Colours come from CSS custom properties so the palette lives in style.css.
 */

export type Critter = 'fox' | 'owl' | 'bear' | 'frog' | 'bunny' | 'croc'

const EYES = (lx: number, rx: number, y: number) =>
  `<circle cx="${lx}" cy="${y}" r="5" fill="#2f2a24"/><circle cx="${rx}" cy="${y}" r="5" fill="#2f2a24"/>` +
  `<circle cx="${lx + 1.6}" cy="${y - 1.6}" r="1.6" fill="#fff"/><circle cx="${rx + 1.6}" cy="${y - 1.6}" r="1.6" fill="#fff"/>`

const CRITTERS: Record<Critter, string> = {
  fox: `
    <path d="M22 40 L30 10 L46 30 Z" fill="#e9823a"/><path d="M98 40 L90 10 L74 30 Z" fill="#e9823a"/>
    <path d="M27 34 L31 19 L39 30 Z" fill="#f6d3b0"/><path d="M93 34 L89 19 L81 30 Z" fill="#f6d3b0"/>
    <ellipse cx="60" cy="62" rx="40" ry="36" fill="#e9823a"/>
    <path d="M24 66 Q40 92 60 92 Q80 92 96 66 Q80 76 60 76 Q40 76 24 66 Z" fill="#fbeee0"/>
    ${EYES(45, 75, 58)}<ellipse cx="60" cy="74" rx="6" ry="4.5" fill="#2f2a24"/>`,
  owl: `
    <path d="M28 30 L36 14 L46 28 Z" fill="#7a5a3c"/><path d="M92 30 L84 14 L74 28 Z" fill="#7a5a3c"/>
    <ellipse cx="60" cy="62" rx="38" ry="38" fill="#9c7552"/>
    <ellipse cx="60" cy="74" rx="22" ry="20" fill="#e8d3b4"/>
    <circle cx="45" cy="52" r="13" fill="#fbf4e8"/><circle cx="75" cy="52" r="13" fill="#fbf4e8"/>
    ${EYES(45, 75, 52)}<path d="M55 62 L65 62 L60 70 Z" fill="#e9a23a"/>`,
  bear: `
    <circle cx="28" cy="30" r="13" fill="#8a6142"/><circle cx="92" cy="30" r="13" fill="#8a6142"/>
    <circle cx="28" cy="30" r="6" fill="#c99a72"/><circle cx="92" cy="30" r="6" fill="#c99a72"/>
    <ellipse cx="60" cy="62" rx="40" ry="37" fill="#8a6142"/>
    <ellipse cx="60" cy="74" rx="17" ry="13" fill="#d9b38e"/>
    ${EYES(45, 75, 56)}<ellipse cx="60" cy="69" rx="6" ry="4.5" fill="#2f2a24"/>`,
  frog: `
    <circle cx="38" cy="34" r="15" fill="#6fa86a"/><circle cx="82" cy="34" r="15" fill="#6fa86a"/>
    <ellipse cx="60" cy="66" rx="42" ry="32" fill="#6fa86a"/>
    <ellipse cx="60" cy="78" rx="26" ry="12" fill="#cfe3b8"/>
    <circle cx="38" cy="34" r="9" fill="#fbf4e8"/><circle cx="82" cy="34" r="9" fill="#fbf4e8"/>
    ${EYES(38, 82, 34)}<path d="M46 66 Q60 76 74 66" stroke="#2f2a24" stroke-width="3.5" fill="none" stroke-linecap="round"/>`,
  bunny: `
    <ellipse cx="44" cy="24" rx="9" ry="24" fill="#d8c2a8"/><ellipse cx="76" cy="24" rx="9" ry="24" fill="#d8c2a8"/>
    <ellipse cx="44" cy="26" rx="4" ry="16" fill="#efb7a6"/><ellipse cx="76" cy="26" rx="4" ry="16" fill="#efb7a6"/>
    <ellipse cx="60" cy="66" rx="36" ry="33" fill="#d8c2a8"/>
    <ellipse cx="60" cy="78" rx="16" ry="11" fill="#f3e8da"/>
    ${EYES(47, 73, 62)}<path d="M56 72 L64 72 L60 76 Z" fill="#c97a6a"/>`,
  croc: `
    <ellipse cx="60" cy="66" rx="44" ry="30" fill="#5f9a78"/>
    <circle cx="40" cy="38" r="12" fill="#5f9a78"/><circle cx="80" cy="38" r="12" fill="#5f9a78"/>
    <circle cx="40" cy="38" r="7" fill="#fbf4e8"/><circle cx="80" cy="38" r="7" fill="#fbf4e8"/>
    ${EYES(40, 80, 39)}
    <path d="M30 74 Q60 88 90 74" stroke="#2f2a24" stroke-width="3.5" fill="none" stroke-linecap="round"/>
    <path d="M42 77 L45 71 L48 79 M58 80 L61 74 L64 81 M72 78 L75 72 L78 77" stroke="#fbf4e8" stroke-width="3" fill="none" stroke-linejoin="round"/>`,
}

export function critter(kind: Critter, size = 64): string {
  return `<svg class="critter" viewBox="0 0 120 110" width="${size}" height="${size}" aria-hidden="true">${CRITTERS[kind]}</svg>`
}

export type IconName =
  | 'home' | 'book' | 'play' | 'game' | 'star' | 'clock' | 'lock' | 'unlock' | 'users' | 'back' | 'close'
  | 'trash' | 'plus' | 'share' | 'spark' | 'check' | 'calc' | 'abc' | 'puzzle' | 'school' | 'cards' | 'bubble'

const ICONS: Record<IconName, string> = {
  home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/><path d="M8 7h7"/>',
  play: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3z"/>',
  game: '<rect x="2" y="7" width="20" height="11" rx="5"/><path d="M7 11v3M5.5 12.5h3"/><circle cx="16" cy="11.5" r=".8"/><circle cx="18" cy="13.5" r=".8"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  unlock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2A5 5 0 0 1 21.5 20"/>',
  back: '<path d="M15 5 8 12l7 7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  share: '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="m8.2 10.8 7.6-3.6M8.2 13.2l7.6 3.6"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8 7h8M8.5 12h1M14.5 12h1M8.5 16h1M14.5 16h1"/>',
  abc: '<path d="M3 17 6.5 7 10 17M4.2 13.5h4.6"/><path d="M12.5 7v10h3a2.5 2.5 0 0 0 0-5h-3 2.5a2.5 2.5 0 0 0 0-5z"/>',
  puzzle: '<path d="M9 4h3a2 2 0 1 1 4 0h3v5a2 2 0 1 1 0 4v6h-6a2 2 0 1 0-4 0H4v-6a2 2 0 1 0 0-4V4z"/>',
  school: '<path d="M2 9 12 4l10 5-10 5z"/><path d="M6 11v5c3 2.5 9 2.5 12 0v-5"/>',
  cards: '<rect x="3" y="6" width="11" height="15" rx="2"/><path d="M8 3h11a2 2 0 0 1 2 2v12"/>',
  bubble: '<circle cx="9" cy="14" r="5.5"/><circle cx="17" cy="7" r="3.5"/><circle cx="18.5" cy="16.5" r="2"/>',
}

export function icon(name: IconName, size = 22): string {
  return `<svg class="icon" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`
}

/** Rolling hills + trees used as card scenery (like the reference style). */
export function scenery(): string {
  return `<svg class="scenery" viewBox="0 0 400 120" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <path d="M0 80 Q80 40 170 70 T400 60 V120 H0Z" fill="var(--hill-back)"/>
    <path d="M0 100 Q120 70 230 95 T400 90 V120 H0Z" fill="var(--hill-front)"/>
    <g fill="var(--tree)"><ellipse cx="60" cy="72" rx="12" ry="20"/><ellipse cx="330" cy="64" rx="14" ry="24"/><ellipse cx="350" cy="76" rx="9" ry="15"/></g>
    <g stroke="var(--trunk)" stroke-width="3"><path d="M60 90v-12M330 86v-12M350 92v-8"/></g>
  </svg>`
}
