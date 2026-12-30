// Draws a poster for any title that has no picture, and the colors of the
// tapes on the shelf.
const INKS = [
  // paper, shape, ink
  ['#c8452f', '#f0c9a0', '#2a1218'], ['#1f5a52', '#e9d9ac', '#0e2a2b'], ['#d9a441', '#f6e7bf', '#4a1d16'],
  ['#2f4b7c', '#e8c4b4', '#131f3a'], ['#7c2238', '#eec7bd', '#2c0d18'], ['#8fb0a6', '#f4ead2', '#21403c'],
  ['#dcd3c0', '#b5402c', '#2a211d'], ['#26343a', '#d8c08a', '#0f181c'], ['#5f6f3e', '#ece2b6', '#232b16'],
  ['#c98a78', '#f5e6d6', '#43202a'], ['#e3ddd0', '#2f4b7c', '#1b2230'], ['#3b2a4a', '#e3b56c', '#180f22'],
];

const SCENES = [
  // low sun over water
  (a, b, c) => `<circle cx="100" cy="176" r="62" fill="${b}"/><path d="M0 176H200V300H0Z" fill="${c}"/>${[0, 1, 2, 3, 4].map((i) => `<rect x="${58 + i * 7}" y="${188 + i * 14}" width="${84 - i * 14}" height="4" fill="${b}"/>`).join('')}`,
  // one lit window
  (a, b, c) => `<path d="M34 300V96H166V300Z" fill="${c}"/>${[0, 1, 2, 3].flatMap((y) => [0, 1, 2].map((x) => `<rect x="${50 + x * 37}" y="${114 + y * 42}" width="26" height="28" fill="${x === 1 && y === 1 ? b : a}" opacity="${x === 1 && y === 1 ? 1 : 0.28}"/>`)).join('')}`,
  // eclipse
  (a, b, c) => `<circle cx="112" cy="178" r="80" fill="${b}"/><circle cx="86" cy="190" r="74" fill="${c}"/>`,
  // road to the horizon
  (a, b, c) => `<path d="M0 190H200V300H0Z" fill="${c}"/><path d="M96 190H104L156 300H44Z" fill="${b}"/><circle cx="148" cy="152" r="17" fill="${b}"/>`,
  // open door
  (a, b, c) => `<path d="M0 0H200V300H0Z" fill="${c}"/><path d="M74 122H134V268H74Z" fill="${b}"/><path d="M74 268H134L190 300H30Z" fill="${b}" opacity=".32"/><path d="M74 122L52 134V282L74 268Z" fill="${a}"/>`,
  // hills
  (a, b, c) => `<circle cx="58" cy="140" r="24" fill="${b}"/><path d="M0 214Q46 158 104 204T200 184V300H0Z" fill="${c}" opacity=".55"/><path d="M0 246Q62 200 126 240T200 232V300H0Z" fill="${c}"/>`,
  // stairs
  (a, b, c) => `${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${i * 34} ${270 - i * 30}H200V${300 - i * 30}H${i * 34}Z" fill="${i % 2 ? b : c}"/>`).join('')}<path d="M0 300V282H200V300Z" fill="${c}"/>`,
  // spotlight
  (a, b, c) => `<path d="M100 104L176 268H24Z" fill="${b}" opacity=".9"/><ellipse cx="100" cy="268" rx="76" ry="15" fill="${b}"/><path d="M94 268V226a6 6 0 0 1 12 0V268Z" fill="${c}"/><circle cx="100" cy="212" r="7" fill="${c}"/>`,
];

const esc = (s) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

function lines(title) {
  const out = [''];
  for (const word of title.split(/\s+/)) {
    const next = `${out.at(-1)} ${word}`.trim();
    if (next.length > 11 && out.at(-1)) out.push(word);
    else out[out.length - 1] = next;
  }
  return out;
}

export const inks = (id) => INKS[(id * 7) % INKS.length];

export function art(id, title) {
  const [a, b, c] = inks(id);
  const scene = (id * 5 + title.length) % SCENES.length;
  const all = lines(title);
  const rows = all.length > 4 ? [...all.slice(0, 3), `${all[3]}…`] : all;
  const size = Math.min(40, 176 / (Math.max(...rows.map((r) => r.length)) * 0.44), 96 / rows.length);
  // Dark paper takes the light ink, light paper the dark one.
  const light = scene === 4 || /^#[0-9a]/.test(a) || ['#c8452f', '#c98a78', '#5f6f3e'].includes(a);
  const text = rows.map((row, i) => `<text x="13" y="${(14 + size * (0.8 + i * 0.94)).toFixed(1)}">${esc(row)}</text>`).join('');
  return `<svg viewBox="0 0 200 300" aria-hidden="true"><rect width="200" height="300" fill="${a}"/>${SCENES[scene](a, b, c)}<g fill="${light && a !== '#8fb0a6' ? b : c}" font-size="${size.toFixed(1)}" font-weight="500" letter-spacing="-.4">${text}</g></svg>`;
}
