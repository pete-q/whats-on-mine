import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFeed } from '../public/feed.js';
import { passes, readScores } from '../public/rated.js';
import { art } from '../public/art.js';
import { groupServices } from '../lib/services.js';
import { createSample } from '../lib/sample.js';
import { createScores } from '../lib/scores.js';
import { createTmdb } from '../lib/tmdb.js';
import { handle } from '../lib/routes.js';
import { fakeTmdb } from './fake-tmdb.mjs';

const live = (opts) => {
  const fake = fakeTmdb(opts);
  return { ...fake, src: createTmdb({ key: 'secret-key', fetch: fake.fetch, perSecond: 5000 }) };
};
const ask = async (path, src, init) => {
  const res = await handle(new Request(`http://x/api/${path}`, init), src);
  return { status: res.status, cache: res.headers.get('cache-control'), text: await res.clone().text(), body: await res.json() };
};

test('plans of one service join up; add-ons and shops are left out', () => {
  const p = (provider_id, provider_name) => ({ provider_id, provider_name });
  const got = groupServices([
    p(8, 'Netflix'), p(1796, 'Netflix Standard with Ads'), p(43, 'Starz'), p(1794, 'Starz  Amazon Channel'), p(2, 'Apple TV'),
    p(350, 'Apple TV'), p(10, 'Amazon Video'), p(9, 'Amazon Prime Video'), p(2100, 'Amazon Prime Video with Ads'), p(207, 'The Roku Channel'),
    p(2303, 'Paramount Plus Premium'), p(2616, 'Paramount Plus Essential'), p(582, 'Paramount+ Amazon Channel'), p(1899, 'HBO Max'),
    p(73, 'Tubi TV'), p(257, 'fuboTV'), p(337, 'Disney Plus'), p(999, 'Tiny Service'),
  ]);
  const ids = Object.fromEntries(got.map((s) => [s.key, s.ids]));
  assert.deepEqual(ids, {
    netflix: [8, 1796], prime: [9, 2100], disney: [337], hbo: [1899], appletv: [350], paramount: [2303, 2616],
    tubi: [73], roku: [207], fubo: [257], starz: [43], p999: [999],
  });
});

test('a listing asks TMDB only for what comes with the service', async () => {
  const { src, calls } = live();
  const r = await ask('titles?service=1796-8&type=movie&country=US&genre=comedy&years=1990s', src);
  assert.equal(r.status, 200);
  const q = calls[0].url.searchParams;
  assert.equal(q.get('with_watch_providers'), '8|1796');
  assert.equal(q.get('with_watch_monetization_types'), 'flatrate|free|ads');
  assert.equal(q.get('with_genres'), '35');
  assert.equal(q.get('primary_release_date.gte'), '1990-01-01');
  assert.equal(r.body.pages, 500);
  assert.equal(r.body.capped, true);
  assert.match(r.cache, /s-maxage=86400/);
});

test('the key never reaches an answer, good or bad', async () => {
  const good = live();
  const bad = live({ fail: () => 401 });
  for (const path of ['services', 'titles?service=8&type=movie', 'title?type=movie&id=1', 'search?q=movie', 'trending']) {
    assert.ok(!(await ask(path, good.src)).text.includes('secret-key'), path);
    const r = await ask(path, bad.src);
    assert.ok(!r.text.includes('secret-key'), path);
    if (path !== 'search?q=movie') assert.deepEqual([r.status, r.body.error, r.cache], [502, 'key', 'no-store'], path);
  }
});

test('a long read token goes in a header, not the address', async () => {
  const fake = fakeTmdb();
  const src = createTmdb({ key: 'aaa.bbb.ccc', fetch: fake.fetch, perSecond: 5000 });
  await src.titles({ ids: [8], type: 'tv', country: 'US', sort: 'popular', page: 1 });
  assert.equal(fake.calls[0].headers.authorization, 'Bearer aaa.bbb.ccc');
  assert.ok(!fake.calls[0].url.href.includes('aaa'));
});

test('a hundred visitors at once cost one trip to TMDB', async () => {
  const { src, calls } = live();
  await Promise.all(Array.from({ length: 100 }, () => ask('titles?service=8&type=movie', src)));
  assert.equal(calls.length, 1);
});

test('it waits and tries again when TMDB says slow down', async () => {
  const { src, calls } = live({ fail: (n) => (n < 3 ? 429 : 0) });
  assert.equal((await ask('titles?service=8&type=movie', src)).status, 200);
  assert.equal(calls.length, 3);
});

test('odd questions are refused without asking TMDB', async () => {
  const { src, calls } = live();
  for (const q of ['titles', 'titles?service=abc&type=movie', 'titles?service=8&type=person', 'titles?service=8&type=tv&page=501',
    'titles?service=8&type=tv&genre=constructor', 'titles?service=8&type=tv&country=ZZ', 'title?type=movie&id=../x', 'search?q=a', 'scores?type=movie&id=x']) {
    assert.equal((await ask(q, src)).status, 400, q);
  }
  assert.equal((await ask('nothing', src)).status, 404);
  assert.equal((await ask('services', src, { method: 'POST' })).status, 405);
  assert.equal(calls.length, 0);
});

test('one title has where to watch, plain review text and safe links', async () => {
  const { src } = live();
  const { body } = await ask('title?type=movie&id=1', src);
  assert.deepEqual(body.providers, [8, 73]); // not the shop that rents it
  assert.equal(body.imdb, 'tt0000001');
  assert.equal(body.reviews[0].text, 'Loved it. link Really');
});

test('trending mixes movies and TV and says where each one is', async () => {
  const { src, calls } = live();
  const { body } = await ask('trending', src);
  assert.equal(body.items.length, 120);
  assert.deepEqual(body.items.slice(0, 4).map((t) => t.type), ['movie', 'tv', 'movie', 'tv']);
  assert.deepEqual(body.items[0].providers, [8, 73]);
  const first = calls.length;
  await ask('trending?country=GB', src);
  assert.equal(calls.length, first, 'another country costs nothing more');
});

test('scores are off without a key, and going over the limit is not a crash', async () => {
  assert.equal(createScores(''), null);
  const { src } = live();
  assert.equal((await ask('scores?type=movie&id=1', src)).status, 404);
  const omdb = (body) => createScores('omdb-secret', async () => Response.json(body));
  const on = { ...src, scores: omdb({ Response: 'True', Ratings: [{ Source: 'Rotten Tomatoes', Value: '83%' }, { Source: 'Other', Value: '1' }] }) };
  assert.deepEqual((await ask('scores?type=movie&id=1', on)).body, { scores: [{ name: 'Rotten Tomatoes', value: '83%' }] });
  assert.deepEqual((await ask('scores?type=movie&id=404', on)).body, { scores: [] }, 'not on IMDb, so nothing to look up');
  const over = await ask('scores?type=movie&id=1', { ...src, scores: omdb({ Response: 'False', Error: 'Request limit reached!' }) });
  assert.deepEqual([over.status, over.cache], [502, 'no-store']);
  const odd = await ask('scores?type=movie&id=1', { ...src, scores: omdb({ Response: 'False', Error: 'Error getting data.' }) });
  assert.deepEqual([odd.status, odd.body], [200, { scores: [] }], 'one odd title is not an outage');
});

test('a score filter needs every score it asks for', () => {
  const both = { imdb: 8.1, rt: 92 };
  assert.ok(passes(both, { imdb: '', rt: '' }));
  assert.ok(passes(both, { imdb: '8', rt: '90' }));
  assert.ok(!passes(both, { imdb: '9', rt: '90' }));
  assert.ok(!passes({ imdb: 8.1 }, { imdb: '8', rt: '60' }), 'no Rotten Tomatoes score is not a pass');
  assert.deepEqual(readScores([{ name: 'IMDb', value: '8.1/10' }, { name: 'Rotten Tomatoes', value: '92%' }, { name: 'Metacritic', value: '70/100' }]), both);
});

const run = async (feed) => {
  const all = [];
  for (let i = 0; i < 200; i++) {
    const r = await feed.next(36);
    all.push(...r.added);
    if (r.done) return all;
  }
  throw new Error('never ended');
};

test('the scroll shows every title once, with every service it is on, in order', async () => {
  const sample = createSample();
  const services = (await sample.services('US')).slice(0, 7);
  for (const sort of ['popular', 'newest', 'rating', 'az']) {
    const load = (key, type, page) => sample.titles({ ids: services.find((s) => s.key === key).ids, type, sort, page });
    const got = await run(createFeed({ services: services.map((s) => s.key), types: ['movie', 'tv'], sort, load }));
    const want = new Map();
    for (const s of services) for (const type of ['movie', 'tv']) for (let page = 1, r; !r || page <= r.pages; page++) {
      r = await sample.titles({ ids: s.ids, type, sort, page });
      for (const t of r.items) want.set(`${type}-${t.id}`, (want.get(`${type}-${t.id}`) ?? new Set()).add(s.key));
    }
    assert.equal(got.length, want.size, sort);
    assert.equal(new Set(got.map((t) => t.key)).size, got.length, sort);
    for (const t of got) assert.deepEqual([...t.on].sort(), [...want.get(t.key)].sort());
    if (sort === 'newest') assert.ok(got.every((t, i) => !i || got[i - 1].date >= t.date));
    if (sort === 'rating') assert.ok(got.every((t, i) => !i || got[i - 1].score >= t.score));
  }
});

test('one service failing does not hide the others, and can be retried', async () => {
  let broken = true;
  const load = async (key, type, page) => {
    if (key === 'b' && broken) throw new Error('down');
    return { page, pages: 1, total: 1, capped: false, items: [{ id: key === 'a' ? 1 : 2, type, title: key, pop: 1 }] };
  };
  const feed = createFeed({ services: ['a', 'b'], types: ['movie'], sort: 'popular', load });
  assert.equal((await run(feed)).length, 1);
  assert.deepEqual(feed.failed(), ['b']);
  broken = false;
  feed.retry();
  assert.equal((await run(feed)).length, 1);
  assert.deepEqual(feed.failed(), []);
});

test('a title cannot smuggle markup into its drawn poster', () => {
  assert.ok(!art(3, '<img src=x onerror=1>').includes('<img'));
});

test('an address that Vercel has rewritten still answers', async () => {
  const res = await handle(new Request('http://x/api?country=US&path=services'), createSample());
  assert.equal(res.status, 200);
  assert.ok((await res.json()).services.length);
});
