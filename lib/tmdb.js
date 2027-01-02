// Everything that talks to TMDB. The key stays here, on the server.
import { groupServices } from './services.js';
import { GENRES, YEARS } from './genres.js';

const API = 'https://api.themoviedb.org/3';
const DAY = 24 * 60 * 60 * 1000;
const MAX_PAGES = 500; // TMDB serves no more than this for one query
const INCLUDED = 'flatrate|free|ads'; // leaves out rent and buy

export class SourceError extends Error {
  constructor(kind, status) {
    super(`TMDB: ${kind}${status ? ` (${status})` : ''}`);
    this.kind = kind;
  }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function createTmdb({ key, fetch: doFetch = fetch, now = Date.now, perSecond = 30 }) {
  const isToken = key.includes('.'); // the long read access token; the short key goes in the URL
  const cache = new Map();
  let slot = 0;

  // TMDB allows roughly 40 requests a second. Stay under it.
  async function turn() {
    const at = Math.max(now(), slot);
    slot = at + 1000 / perSecond;
    if (at > now()) await wait(at - now());
  }

  async function request(path, params) {
    const url = new URL(API + path);
    for (const [k, v] of Object.entries(params)) if (v != null) url.searchParams.set(k, v);
    if (!isToken) url.searchParams.set('api_key', key);
    const headers = { accept: 'application/json' };
    if (isToken) headers.authorization = `Bearer ${key}`;

    for (let attempt = 0; ; attempt++) {
      await turn();
      let res;
      try {
        res = await doFetch(url, { headers, signal: AbortSignal.timeout(8000) });
      } catch {
        if (attempt < 1) continue;
        throw new SourceError('unreachable');
      }
      if (res.ok) return res.json();
      if (res.status === 401 || res.status === 403) throw new SourceError('key', res.status);
      if (res.status === 404) throw new SourceError('missing', 404);
      if (attempt >= 2) throw new SourceError(res.status === 429 ? 'busy' : 'down', res.status);
      const after = Number(res.headers.get('retry-after'));
      await wait(Math.min(after > 0 ? after * 1000 : 500 * 2 ** attempt, 5000));
    }
  }

  // Same question within a day, or asked twice at once: one trip to TMDB.
  function get(path, params = {}) {
    const id = `${path}?${new URLSearchParams(Object.entries(params).filter(([, v]) => v != null))}`;
    const hit = cache.get(id);
    if (hit && now() - hit.at < DAY) return hit.value;
    const value = request(path, params);
    cache.delete(id);
    cache.set(id, { at: now(), value });
    if (cache.size > 1000) cache.delete(cache.keys().next().value);
    value.catch(() => cache.get(id)?.value === value && cache.delete(id));
    return value;
  }

  const today = () => new Date(now()).toISOString().slice(0, 10);

  const slim = (r, type) => {
    const date = (type === 'movie' ? r.release_date : r.first_air_date) || null;
    return {
      id: r.id,
      type,
      title: (type === 'movie' ? r.title : r.name) || 'Untitled',
      date,
      year: date ? Number(date.slice(0, 4)) : null,
      poster: r.poster_path || null,
      rating: r.vote_count >= 20 ? Math.round(r.vote_average * 10) / 10 : null,
      pop: r.popularity ?? 0,
      score: r.vote_average ?? 0,
    };
  };

  async function services(country) {
    const lists = await Promise.all(
      ['movie', 'tv'].map((t) => get(`/watch/providers/${t}`, { watch_region: country })),
    );
    return groupServices(lists.flatMap((l) => l.results ?? []));
  }

  async function titles({ ids, type, country, genre, years, sort, page }) {
    const g = genre ? GENRES[genre][type] : undefined;
    if (g === null) return { page, pages: 0, total: 0, capped: false, items: [] };
    const date = type === 'movie' ? 'primary_release_date' : 'first_air_date';
    const [from, to] = years ? YEARS[years] : [];
    const until = sort === 'newest' && !(to && to < today()) ? today() : to;
    const data = await get(`/discover/${type}`, {
      include_adult: 'false',
      language: 'en-US',
      watch_region: country,
      with_watch_providers: ids.join('|'),
      with_watch_monetization_types: INCLUDED,
      with_genres: g,
      [`${date}.gte`]: from,
      [`${date}.lte`]: until,
      'vote_count.gte': sort === 'rating' ? 200 : undefined,
      sort_by: {
        popular: 'popularity.desc',
        newest: `${date}.desc`,
        rating: 'vote_average.desc',
        az: type === 'movie' ? 'title.asc' : 'name.asc',
      }[sort],
      page,
    });
    return {
      page,
      pages: Math.min(data.total_pages ?? 0, MAX_PAGES),
      total: data.total_results ?? 0,
      capped: (data.total_pages ?? 0) > MAX_PAGES,
      items: (data.results ?? []).map((r) => slim(r, type)),
    };
  }

  const providerIds = (block) => [
    ...new Set(['flatrate', 'free', 'ads'].flatMap((k) => (block?.[k] ?? []).map((p) => p.provider_id))),
  ];

  async function title({ type, id, country }) {
    const d = await get(`/${type}/${id}`, {
      language: 'en-US',
      append_to_response: 'watch/providers,reviews,external_ids',
    });
    const where = d['watch/providers']?.results?.[country];
    return {
      ...slim(d, type),
      overview: d.overview || '',
      genres: (d.genres ?? []).map((g) => g.name),
      runtime: d.runtime || null,
      seasons: d.number_of_seasons || null,
      providers: providerIds(where),
      votes: d.vote_count ?? 0,
      imdb: /^tt\d+$/.test(d.external_ids?.imdb_id) ? d.external_ids.imdb_id : null,
      reviews: (d.reviews?.results ?? []).slice(0, 2).map((r) => ({
        by: r.author || 'A TMDB member',
        text: excerpt(r.content),
        link: safeLink(r.url),
      })),
      link: safeLink(where?.link) ?? `https://www.themoviedb.org/${type}/${id}/watch?locale=${country}`,
    };
  }

  async function imdbId({ type, id }) {
    const d = await get(`/${type}/${id}/external_ids`);
    return /^tt\d+$/.test(d.imdb_id) ? d.imdb_id : null;
  }

  async function search({ q, country }) {
    const data = await get('/search/multi', { query: q, include_adult: 'false', language: 'en-US', page: 1 });
    return withProviders(
      (data.results ?? []).filter((r) => r.media_type === 'movie' || r.media_type === 'tv').slice(0, 12),
      country,
    );
  }

  // Trending comes for the whole world of titles, so look up where each one is.
  // One answer covers every country, and everyone shares it for a day.
  async function trending({ country }) {
    const pages = await Promise.all(
      ['movie', 'tv'].flatMap((type) =>
        [1, 2, 3].map(async (page) => {
          const data = await get(`/trending/${type}/week`, { language: 'en-US', page });
          return (data.results ?? []).map((r) => ({ ...r, media_type: type }));
        }),
      ),
    );
    const half = pages.length / 2;
    const [movies, shows] = [pages.slice(0, half).flat(), pages.slice(half).flat()];
    const hits = movies.flatMap((m, i) => (shows[i] ? [m, shows[i]] : [m])).concat(shows.slice(movies.length));
    return withProviders(hits.filter((r) => !r.adult), country);
  }

  function withProviders(hits, country) {
    return Promise.all(
      hits.map(async (r) => {
        const item = slim(r, r.media_type);
        try {
          const w = await get(`/${r.media_type}/${r.id}/watch/providers`);
          return { ...item, providers: providerIds(w.results?.[country]) };
        } catch {
          return { ...item, providers: null }; // unknown, which is not the same as none
        }
      }),
    );
  }

  return { live: true, services, titles, title, imdbId, search, trending };
}

// Reviews are written in Markdown. Keep the words and drop the marks.
function excerpt(text) {
  const plain = String(text ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[*_#>`~|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return plain.length <= 260 ? plain : `${plain.slice(0, 260).replace(/\s+\S*$/, '')}…`;
}

function safeLink(link) {
  try {
    const u = new URL(link);
    return u.protocol === 'https:' && u.hostname === 'www.themoviedb.org' ? u.href : null;
  } catch {
    return null;
  }
}
