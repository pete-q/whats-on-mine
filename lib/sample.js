// Made-up titles, so the site can be tried and tested without a key.
// Service names are real. None of the titles, dates or ratings are.
import { groupServices } from './services.js';
import { GENRES, YEARS } from './genres.js';

const RAW = [
  [8, 'Netflix'], [1796, 'Netflix Standard with Ads'], [9, 'Amazon Prime Video'], [2100, 'Amazon Prime Video with Ads'],
  [337, 'Disney Plus'], [1899, 'HBO Max'], [15, 'Hulu'], [350, 'Apple TV'], [2, 'Apple TV Store'], [10, 'Amazon Video'],
  [386, 'Peacock Premium'], [387, 'Peacock Premium Plus'], [2303, 'Paramount Plus Premium'], [2616, 'Paramount Plus Essential'],
  [73, 'Tubi TV'], [300, 'Pluto TV'], [207, 'The Roku Channel'], [538, 'Plex'], [191, 'Kanopy'], [212, 'Hoopla'],
  [257, 'fuboTV'], [2528, 'YouTube TV'], [299, 'Sling TV'], [2383, 'Philo'], [43, 'Starz'], [526, 'AMC+'], [34, 'MGM Plus'],
  [283, 'Crunchyroll'], [520, 'Discovery +'], [258, 'Criterion Channel'], [11, 'MUBI'], [99, 'Shudder'], [151, 'BritBox'],
  [87, 'Acorn TV'], [1794, 'Starz Amazon Channel'], [83, 'The CW'], [190, 'Curiosity Stream'], [251, 'ALLBLK'],
].map(([provider_id, provider_name]) => ({ provider_id, provider_name, logo_path: null }));

const HEAD = ['Paper', 'Copper', 'Salt', 'Winter', 'Borrowed', 'Quiet', 'Velvet', 'Midday', 'Crooked', 'Second', 'Northern', 'Hollow', 'Loose', 'Glass', 'Little', 'Distant'];
const TAIL = ['Harbor', 'Orchard', 'Signal', 'Motel', 'Cartographer', 'Tide', 'Parade', 'Understudy', 'Ferry', 'Lantern', 'Bakery', 'Frequency', 'Neighbors', 'Weekend', 'Detour', 'Aquarium', 'Violin', 'Station', 'Umbrella', 'Garden', 'Ledger', 'Kitchen', 'Comet'];
const PLACE = ['Fresno', 'the Lighthouse', 'Gate Nine', 'Lisbon', 'the Moon', 'Maple Street', 'Halifax', 'the Laundromat'];

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function build() {
  const r = rng(7);
  const one = (list) => list[Math.floor(r() * list.length)];
  const keys = Object.keys(GENRES);
  const usable = RAW.filter((p) => ![2, 10, 1794].includes(p.provider_id));
  const used = new Set();
  const all = [];
  while (all.length < 640) {
    const shape = r();
    const a = one(HEAD);
    const n = one(TAIL);
    const title =
      shape < 0.45 ? `The ${a} ${n}` : shape < 0.65 ? `${a} ${n}` : shape < 0.82 ? `Last ${n} in ${one(PLACE)}` : `${n} & ${one(TAIL)}`;
    if (used.has(title) || /^(\w+) & \1$/.test(title)) continue;
    used.add(title);
    const type = all.length % 5 < 3 ? 'movie' : 'tv';
    const genres = [...new Set([one(keys), one(keys)])].filter((g) => GENRES[g][type]);
    if (!genres.length) continue;
    const year = r() < 0.65 ? 2010 + Math.floor(r() * 17) : 1955 + Math.floor(r() * 55);
    const month = String(1 + Math.floor(r() * (year === 2026 ? 9 : 12))).padStart(2, '0');
    const where = new Set();
    const n0 = 1 + Math.floor(r() * 3);
    // The first dozen services get most of the titles.
    while (where.size < n0) where.add(usable[Math.floor(r() ** 1.35 * usable.length)].provider_id);
    all.push({
      id: all.length + 1,
      type,
      title,
      date: `${year}-${month}-${String(1 + Math.floor(r() * 28)).padStart(2, '0')}`,
      year,
      poster: null,
      rating: Math.round((4.5 + r() * 4.4) * 10) / 10,
      pop: Math.round(r() ** 3 * 10000) / 10,
      genres,
      providers: [...where],
      runtime: type === 'movie' ? 78 + Math.floor(r() * 70) : null,
      seasons: type === 'tv' ? 1 + Math.floor(r() * 7) : null,
    });
  }
  return all.map((t) => ({ ...t, score: t.rating }));
}

const ORDER = {
  popular: (a, b) => b.pop - a.pop,
  newest: (a, b) => (a.date < b.date ? 1 : -1),
  rating: (a, b) => b.score - a.score,
  az: (a, b) => a.title.localeCompare(b.title),
};

export function createSample() {
  const all = build();
  const card = ({ genres, providers, runtime, seasons, ...t }) => t;
  return {
    live: false,
    services: async () => groupServices(RAW),
    async titles({ ids, type, genre, years, sort, page }) {
      const [from, to] = years ? YEARS[years] : ['', '9999'];
      const g = genre && GENRES[genre][type];
      const hits = all
        .filter((t) => t.type === type && t.providers.some((p) => ids.includes(p)))
        .filter((t) => !genre || (g && t.genres.some((k) => GENRES[k][type] === g)))
        .filter((t) => t.date >= from && t.date <= to)
        .sort(ORDER[sort]);
      return {
        page,
        pages: Math.ceil(hits.length / 20),
        total: hits.length,
        capped: false,
        items: hits.slice((page - 1) * 20, page * 20).map(card),
      };
    },
    async title({ type, id }) {
      const t = all.find((x) => x.type === type && x.id === id);
      if (!t) return null;
      return {
        ...card(t),
        overview: 'This is a made-up title that shows how the page works. A real listing has its story here, in a few sentences.',
        genres: t.genres.map((k) => GENRES[k].name),
        runtime: t.runtime,
        seasons: t.seasons,
        providers: t.providers,
        votes: 40 + ((t.id * 37) % 900),
        imdb: null,
        reviews: [{ by: 'Sample reviewer', text: 'A viewer review from TMDB goes here, cut to a few lines, with a link to the rest.', link: null }],
        link: null,
      };
    },
    async trending() {
      const by = (type) => all.filter((t) => t.type === type).sort((a, b) => ((a.id * 7919) % 641) - ((b.id * 7919) % 641)).slice(0, 60);
      const shows = by('tv');
      return by('movie').flatMap((m, i) => [m, shows[i]]).map((t) => ({ ...card(t), providers: t.providers }));
    },
    async search({ q }) {
      return all
        .filter((t) => t.title.toLowerCase().includes(q))
        .sort(ORDER.popular)
        .slice(0, 12)
        .map((t) => ({ ...card(t), providers: t.providers }));
    },
  };
}
