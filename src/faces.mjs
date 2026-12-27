// Our own pictures, used when a project has no icon or a bot's avatar cannot be read.

const PALETTE = ['#ef4444', '#f97316', '#f59e0b', '#84cc16', '#10b981', '#14b8a6', '#06b6d4', '#3b82f6', '#6366f1', '#8b5cf6', '#d946ef', '#ec4899'];
const DEFAULT_BADGE = /^#?(737373|71717a|6b7280|a1a1aa)$/i;

export function hash(text) {
  let h = 2166136261;
  for (const ch of String(text ?? '')) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Orca's own badge colour when the person picked one, else a steady colour from the name. */
export function tileColor(name, badge) {
  if (typeof badge === 'string' && /^#[0-9a-f]{6}$/i.test(badge) && !DEFAULT_BADGE.test(badge)) return badge;
  return PALETTE[hash(name) % PALETTE.length];
}

/** "样例项目" → "样"; "demo-tool" → "DT"; "my shop" → "MS". */
export function initials(name) {
  const text = String(name ?? '').trim();
  if (!text) return '?';
  const first = [...text][0];
  if (/\p{Script=Han}/u.test(first)) return first;
  const words = text.split(/[\s\-_./]+|(?<=[a-z])(?=[A-Z])/).filter(w => /^[A-Za-z0-9]/.test(w));
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return (words[0] || text).slice(0, 2).toUpperCase().replace(/^(.)(.)$/, (_, a, b) => a + b.toLowerCase());
}

/** A small robot face, steady for one seed (the bot's avatar key or id). SVG text. */
export function botFallbackSvg(seed) {
  const h = hash(seed);
  const bg = PALETTE[h % PALETTE.length];
  const shape = (h >>> 4) % 3;      // head: rounded square, circle, wide
  const eyes = (h >>> 8) % 3;       // dots, ovals, lines
  const mouth = (h >>> 12) % 3;     // smile, flat, o
  const antenna = (h >>> 16) % 2;
  const head = shape === 0 ? '<rect x="14" y="18" width="36" height="32" rx="10" fill="#fff"/>'
    : shape === 1 ? '<circle cx="32" cy="34" r="18" fill="#fff"/>'
    : '<rect x="10" y="20" width="44" height="28" rx="13" fill="#fff"/>';
  const eye = eyes === 0 ? '<circle cx="25" cy="33" r="3.2"/><circle cx="39" cy="33" r="3.2"/>'
    : eyes === 1 ? '<ellipse cx="25" cy="33" rx="2.6" ry="4"/><ellipse cx="39" cy="33" rx="2.6" ry="4"/>'
    : '<rect x="21" y="32" width="8" height="2.6" rx="1.3"/><rect x="35" y="32" width="8" height="2.6" rx="1.3"/>';
  const lip = mouth === 0 ? '<path d="M26 41q6 5 12 0" fill="none" stroke-width="2.4" stroke-linecap="round"/>'
    : mouth === 1 ? '<rect x="27" y="41" width="10" height="2.4" rx="1.2"/>'
    : '<circle cx="32" cy="42" r="2.6"/>';
  const top = antenna ? '<rect x="30.8" y="8" width="2.4" height="10" rx="1.2" fill="#fff"/><circle cx="32" cy="8" r="3" fill="#fff"/>' : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="${bg}"/>${top}${head}<g fill="#1f2937" stroke="#1f2937">${eye}${lip}</g></svg>`;
}
