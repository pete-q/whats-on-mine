// Draws a poster for any title that has no picture.
const INKS = [
  ['#e4572e', '#ffd9a0', '#2b1a2f'], ['#1f7a6d', '#f3e3b3', '#0f2f33'], ['#f2b632', '#fff3cf', '#7a2318'],
  ['#3a5fcd', '#ffd0c2', '#14204d'], ['#b23a5b', '#ffd6cf', '#3b1030'], ['#6fa8a0', '#fdf0d5', '#22403f'],
  ['#e88f7b', '#fff1e0', '#4a2130'], ['#2f3e46', '#e9d8a6', '#0f1a1f'], ['#5a7d3a', '#f1ecc3', '#1f2f17'],
  ['#8a4fbd', '#ffe08a', '#2c1645'],
];

const SCENES = [
  (a, b, c) => `<circle cx="100" cy="120" r="58" fill="${b}"/><path d="M0 170Q50 130 100 165T200 150V300H0Z" fill="${c}"/><path d="M0 200Q60 175 120 200T200 190V300H0Z" fill="${c}" opacity=".6"/>`,
  (a, b, c) => `<path d="M0 0H200V60H0Z" fill="${c}"/>${[0, 1, 2, 3, 4].map((i) => `<rect x="${14 + i * 36}" y="${90 - (i % 3) * 22}" width="28" height="140" fill="${i % 2 ? b : c}"/>`).join('')}<rect y="196" width="200" height="104" fill="${c}"/>`,
  (a, b, c) => `<circle cx="70" cy="110" r="62" fill="${b}"/><circle cx="132" cy="110" r="62" fill="${c}" opacity=".85"/>`,
  (a, b, c) => `${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${-60 + i * 50} 200L${20 + i * 50} 0H${46 + i * 50}L${-34 + i * 50} 200Z" fill="${i % 2 ? b : c}"/>`).join('')}<rect y="184" width="200" height="116" fill="${c}"/>`,
  (a, b, c) => `<rect x="42" y="34" width="116" height="140" rx="58" fill="${b}"/><path d="M84 174V120a16 16 0 0 1 32 0V174Z" fill="${c}"/><rect y="174" width="200" height="126" fill="${c}"/>`,
  (a, b, c) => `<path d="M0 182L70 62L122 150L150 108L200 182V300H0Z" fill="${c}"/><path d="M70 62L92 100L74 94L56 108L48 100Z" fill="${b}"/><circle cx="152" cy="52" r="20" fill="${b}"/>`,
];

const esc = (s) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

function lines(title) {
  const out = [''];
  for (const word of title.split(/\s+/)) {
    const next = `${out.at(-1)} ${word}`.trim();
    if (next.length > 12 && out.at(-1)) out.push(word);
    else out[out.length - 1] = next;
  }
  return out;
}

export function art(id, title) {
  const [a, b, c] = INKS[(id * 7) % INKS.length];
  const all = lines(title);
  const rows = all.length > 4 ? [...all.slice(0, 3), `${all[3]}…`] : all;
  const size = Math.min(26, 172 / (Math.max(...rows.map((r) => r.length)) * 0.56));
  const y = 284 - (rows.length - 1) * size;
  const text = rows
    .map((row, i) => `<text x="14" y="${(y + i * size).toFixed(1)}">${esc(row)}</text>`)
    .join('');
  return `<svg viewBox="0 0 200 300" aria-hidden="true"><rect width="200" height="300" fill="${a}"/>${SCENES[(id * 5 + title.length) % SCENES.length](a, b, c)}<rect y="${y - size - 12}" width="200" height="300" fill="${c}"/><g fill="${b}" font-size="${size.toFixed(1)}" font-weight="800">${text}</g></svg>`;
}
