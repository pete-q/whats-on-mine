// Draws a quiet poster for any title that has no picture: one dark color, one
// shape a shade lighter, and the title.
const HUES = [212, 168, 262, 18, 232, 338, 142, 40, 286, 196];

const SHAPES = [
  (c) => `<circle cx="100" cy="112" r="64" fill="${c}"/>`,
  (c) => `<circle cx="200" cy="0" r="150" fill="${c}"/>`,
  (c) => `<path d="M0 0H200L0 230Z" fill="${c}"/>`,
  (c) => `<circle cx="100" cy="112" r="54" fill="none" stroke="${c}" stroke-width="22"/>`,
  (c) => `<path d="M0 150A100 100 0 0 1 200 150Z" fill="${c}"/>`,
  (c) => `<path d="M62 0H138V190H62Z" fill="${c}"/>`,
];

const esc = (s) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

function lines(title) {
  const out = [''];
  for (const word of title.split(/\s+/)) {
    const next = `${out.at(-1)} ${word}`.trim();
    if (next.length > 13 && out.at(-1)) out.push(word);
    else out[out.length - 1] = next;
  }
  return out;
}

export function art(id, title) {
  const hue = HUES[(id * 7) % HUES.length];
  const shape = SHAPES[(id * 5 + title.length) % SHAPES.length];
  const all = lines(title);
  const rows = all.length > 4 ? [...all.slice(0, 3), `${all[3]}…`] : all;
  const size = Math.min(23, 168 / (Math.max(...rows.map((r) => r.length)) * 0.54));
  const text = rows
    .map((row, i) => `<text x="16" y="${(282 - (rows.length - 1 - i) * size * 1.14).toFixed(1)}">${esc(row)}</text>`)
    .join('');
  return `<svg viewBox="0 0 200 300" aria-hidden="true"><rect width="200" height="300" fill="hsl(${hue} 24% 15%)"/>${shape(`hsl(${hue} 26% 25%)`)}<g fill="#fff" font-size="${size.toFixed(1)}" font-weight="500" letter-spacing="-.3">${text}</g></svg>`;
}
