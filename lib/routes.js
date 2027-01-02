// The site's own small API. It only answers the questions below, so nobody can
// use someone's copy as an open door to TMDB.
import { COUNTRIES } from './countries.js';
import { GENRES, SORTS, YEARS } from './genres.js';
import { createSample } from './sample.js';
import { createScores } from './scores.js';
import { createTmdb, SourceError } from './tmdb.js';

const FRESH = 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400, stale-if-error=86400';
// Scores move slowly and lookups are limited, so one answer serves everyone for a week.
const FRESH_SCORES = 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400, stale-if-error=604800';

let source;
function current() {
  const key = (process.env.TMDB_KEY ?? '').trim();
  source ??= key ? { ...createTmdb({ key }), scores: createScores((process.env.OMDB_KEY ?? '').trim()) } : createSample();
  return source;
}

class BadRequest extends Error {}
const pick = (ok, what) => {
  if (!ok) throw new BadRequest(`Check "${what}"`);
};

function readTitles(q) {
  const ids = (q.get('service') ?? '').split('-').map(Number);
  pick(ids.length > 0 && ids.length <= 8 && ids.every((n) => Number.isInteger(n) && n > 0 && n < 1e6), 'service');
  const type = q.get('type');
  pick(type === 'movie' || type === 'tv', 'type');
  const genre = q.get('genre') || null;
  pick(!genre || Object.hasOwn(GENRES, genre), 'genre');
  const years = q.get('years') || null;
  pick(!years || Object.hasOwn(YEARS, years), 'years');
  const sort = q.get('sort') || 'popular';
  pick(SORTS.includes(sort), 'sort');
  const page = Number(q.get('page') ?? 1);
  pick(Number.isInteger(page) && page >= 1 && page <= 500, 'page');
  return { ids: [...new Set(ids)].sort((a, b) => a - b), type, genre, years, sort, page };
}

function readTitle(q) {
  const type = q.get('type');
  const id = Number(q.get('id'));
  pick(type === 'movie' || type === 'tv', 'type');
  pick(Number.isInteger(id) && id > 0 && id < 1e9, 'id');
  return { type, id };
}

export async function route(path, q, src) {
  const country = q.get('country') ?? 'US';
  pick(Object.hasOwn(COUNTRIES, country), 'country');
  switch (path) {
    case 'services':
      return {
        live: src.live,
        scores: Boolean(src.scores),
        countries: COUNTRIES,
        genres: Object.fromEntries(Object.entries(GENRES).map(([k, g]) => [k, g.name])),
        services: await src.services(country),
      };
    case 'titles':
      return src.titles({ ...readTitles(q), country });
    case 'title': {
      return src.title({ ...readTitle(q), country });
    }
    case 'search': {
      const text = (q.get('q') ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
      pick(text.length >= 2 && text.length <= 80, 'q');
      return { items: await src.search({ q: text, country }) };
    }
    case 'trending':
      return { items: await src.trending({ country }) };
    case 'scores': {
      const which = readTitle(q);
      if (!src.scores) return null;
      const imdb = await src.imdbId(which);
      return imdb ? src.scores(imdb) : { scores: [] };
    }
    default:
      return null;
  }
}

const json = (body, status, cache) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache },
  });

export async function handle(request, src = current()) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return json({ error: 'method' }, 405, 'no-store');
  const url = new URL(request.url);
  try {
    // Vercel may hand over the rewritten address, /api?path=titles.
    const path = url.pathname.replace(/^\/api\/?|\/$/g, '') || url.searchParams.get('path');
    const body = await route(path, url.searchParams, src);
    // Sample answers aren't stored, so adding a key takes effect right away.
    return body ? json(body, 200, !src.live ? 'no-store' : path === 'scores' ? FRESH_SCORES : FRESH) : json({ error: 'not found' }, 404, 'no-store');
  } catch (e) {
    if (e instanceof BadRequest) return json({ error: e.message }, 400, 'no-store');
    if (e instanceof SourceError) {
      console.error(e.message);
      return json({ error: e.kind }, e.kind === 'missing' ? 404 : 502, 'no-store');
    }
    console.error(e);
    return json({ error: 'down' }, 500, 'no-store');
  }
}
