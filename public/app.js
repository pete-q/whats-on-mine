import { createFeed } from './feed.js';
import { art } from './art.js';
import { passes, readScores } from './rated.js';

const $ = (id) => document.getElementById(id);
const IMG = 'https://image.tmdb.org/t/p';
const BATCH = 36;
const LOOK = 144; // titles to check against a score filter before asking to go on

// What this browser remembers. It never leaves the device.
const memory = {
  read() {
    try {
      return JSON.parse(localStorage.getItem('whats-on-mine')) ?? {};
    } catch {
      return {};
    }
  },
  write(value) {
    try {
      localStorage.setItem('whats-on-mine', JSON.stringify(value));
    } catch {
      // private window: the choices last until the tab closes
    }
  },
};

const saved = memory.read();
const state = {
  country: typeof saved.country === 'string' ? saved.country : guessCountry(),
  mine: new Set(Array.isArray(saved.mine) ? saved.mine : []),
  only: null, // one service, or null for all of them
  view: 'all', // or 'movie', 'tv', 'trending'
  genre: '',
  years: '',
  imdb: '', // lowest IMDb score, or '' for any
  rt: '', // the same for Rotten Tomatoes
  sort: 'popular',
};
let services = [];
let byKey = new Map();
let byProvider = new Map();
let feed = null;
let run = 0; // goes up when the filters change, so late answers are dropped

function guessCountry() {
  try {
    return new Intl.Locale(navigator.language).region ?? 'US';
  } catch {
    return 'US';
  }
}

async function api(path, params) {
  const res = await fetch(`/api/${path}?${new URLSearchParams(params)}`);
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'down');
  return res.json();
}

function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k in node) node[k] = v;
    else node.setAttribute(k, v);
  }
  node.append(...kids.filter((x) => x != null));
  return node;
}

/* ---------- Picking services ---------- */

let showAll = false; // the lesser known services start folded away

async function loadServices() {
  let data;
  try {
    data = await api('services', { country: state.country });
  } catch (e) {
    if (!/country/.test(e.message)) throw e;
    state.country = 'US'; // a country the source has no listings for
    data = await api('services', { country: 'US' });
  }
  services = data.services;
  byKey = new Map(services.map((s) => [s.key, s]));
  byProvider = new Map(services.flatMap((s) => s.ids.map((id) => [id, s.key])));
  for (const key of state.mine) if (!byKey.has(key)) state.mine.delete(key);
  document.querySelectorAll('.sample').forEach((n) => (n.hidden = data.live));
  state.scores = data.scores;
  $('omdb').hidden = $('imdb').hidden = $('rt').hidden = !data.scores;
  $('country').replaceChildren(
    ...Object.entries(data.countries).map(([code, name]) => el('option', { value: code, textContent: name })),
  );
  $('country').value = state.country;
  if ($('genre').options.length === 1) {
    for (const [value, name] of Object.entries(data.genres)) $('genre').append(el('option', { value, textContent: name }));
  }
}

function pill(s) {
  return el('li', {}, el(
    'button',
    { type: 'button', className: 'pill', 'aria-pressed': String(state.mine.has(s.key)), 'data-key': s.key },
    s.logo ? el('img', { src: `${IMG}/w92${s.logo}`, alt: '', loading: 'lazy', width: 24, height: 24 }) : null,
    s.name,
  ));
}

function drawPicker() {
  const list = services.filter((s) => showAll || s.group !== 'more' || state.mine.has(s.key));
  const ul = el('ul', { className: 'pills' }, ...list.map(pill));
  const find = showAll && list.length > 40
    ? el('input', { type: 'search', id: 'narrow', placeholder: 'Find a service', 'aria-label': 'Find a service' })
    : null;
  find?.addEventListener('input', () => {
    const q = find.value.trim().toLowerCase();
    [...ul.children].forEach((li, i) => (li.hidden = !list[i].name.toLowerCase().includes(q)));
  });
  const rest = services.length - list.length;
  const all = rest ? el('button', { type: 'button', className: 'quiet', id: 'all', textContent: `Show ${rest} more` }) : null;
  all?.addEventListener('click', () => {
    showAll = true;
    drawPicker();
    const next = $('narrow') ?? $('services').querySelectorAll('.pill')[list.length];
    next?.focus({ preventScroll: true });
  });
  $('services').replaceChildren(...[find, ul, all].filter(Boolean));
  drawGo();
}

const listing = (key, type, sort, page) => ({ service: byKey.get(key).ids.join('-'), type, country: state.country, sort, page });

function drawGo() {
  const n = state.mine.size;
  $('go').disabled = n === 0;
}

$('services').addEventListener('click', (e) => {
  const b = e.target.closest('.pill');
  if (!b) return;
  const on = !state.mine.has(b.dataset.key);
  state.mine[on ? 'add' : 'delete'](b.dataset.key);
  b.setAttribute('aria-pressed', String(on));
  drawGo();
  remember();
});

const remember = () => memory.write({ country: state.country, mine: [...state.mine] });

$('country').addEventListener('change', async (e) => {
  state.country = e.target.value;
  await start(true);
  remember();
});

$('go').addEventListener('click', () => {
  remember();
  showBrowse();
});

$('edit').addEventListener('click', showPicker);

function showPicker() {
  run += 1;
  $('browse').hidden = true;
  $('pick').hidden = false;
  drawPicker();
  scrollTo(0, 0);
}

function showBrowse() {
  $('pick').hidden = true;
  $('browse').hidden = false;
  if (state.only && !state.mine.has(state.only)) state.only = null;
  $('q').value = '';
  closeSearch();
  scrollTo(0, 0);
  restart();
}

/* ---------- The scroll ---------- */

const mineInOrder = () => services.filter((s) => state.mine.has(s.key));
const names = (keys) => services.filter((s) => keys.has(s.key)).map((s) => s.name).join(', ');

function picture(t, size) {
  const box = el('span', { className: 'poster' });
  const draw = () => (box.innerHTML = art(t.id, t.title)); // art() escapes the title
  if (t.poster) {
    const img = el('img', { src: `${IMG}/${size}${t.poster}`, alt: '', loading: 'lazy', decoding: 'async' });
    img.addEventListener('error', draw);
    box.append(img);
  } else draw();
  return box;
}

function card(t, note) {
  return el('li', {}, el(
    'button',
    { type: 'button', className: 'card', 'data-title': `${t.type}-${t.id}` },
    picture(t, 'w342'),
    el('span', { className: 'name', textContent: t.title }),
    el('span', { className: 'meta', textContent: [t.year, note].filter(Boolean).join(' · ') }),
  ));
}

const byScore = () => Boolean(state.imdb || state.rt);
const scoreOf = new Map();

// One lookup per title, however often the filters change.
function scoresFor(t) {
  const key = `${t.type}-${t.id}`;
  if (!scoreOf.has(key)) {
    const answer = api('scores', { type: t.type, id: t.id }).then((r) => r.scores, (e) => {
      if (e.message === 'missing') return [];
      scoreOf.delete(key);
      throw e;
    });
    scoreOf.set(key, answer);
  }
  return scoreOf.get(key);
}

// Keeps the titles that pass, in order, a few lookups at a time.
async function sift(items) {
  const has = new Array(items.length);
  let i = 0;
  let broken = null;
  let misses = 0; // one title failing shouldn't stop the list; several means the scores are down
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (i < items.length && !broken) {
      const at = i++;
      try {
        has[at] = readScores(await scoresFor(items[at]));
      } catch (e) {
        has[at] = {};
        misses += 1;
        if (misses > 2 || misses === items.length) broken = e;
      }
    }
  }));
  if (broken) throw broken;
  return items.map((t, n) => ({ ...t, has: has[n] })).filter((t) => passes(t.has, state));
}

const scoreLine = (has) =>
  [has.imdb != null && `IMDb ${has.imdb.toFixed(1)}`, has.rt != null && `RT ${has.rt}%`].filter(Boolean).join(' · ');

function drawOnly() {
  const mine = mineInOrder();
  $('only').hidden = mine.length < 2;
  const counts = feed?.known ?? new Map();
  const label = (s) => (counts.has(s.key) ? `${s.name} (${counts.get(s.key).toLocaleString()})` : s.name);
  const now = [...$('only').options];
  // Same services: only touch the words, so an open menu stays open.
  if (now.length === mine.length + 1 && mine.every((s, i) => now[i + 1].value === s.key)) {
    mine.forEach((s, i) => now[i + 1].textContent !== label(s) && (now[i + 1].textContent = label(s)));
  } else {
    $('only').replaceChildren(
      el('option', { value: '', textContent: 'All services' }),
      ...mine.map((s) => el('option', { value: s.key, textContent: label(s) })),
    );
  }
  $('only').value = state.only ?? '';
  for (const id of ['only', 'genre', 'years', 'imdb', 'rt']) $(id).classList.toggle('set', Boolean($(id).value));
}

function restart() {
  run += 1;
  const hot = state.view === 'trending';
  $('trending').hidden = !hot;
  $('grid').hidden = $('menus').hidden = hot;
  $('retry').hidden = $('deeper').hidden = true;
  if (hot) return loadTrending();
  const known = feed?.known;
  const types = state.view === 'all' ? ['movie', 'tv'] : [state.view];
  feed = createFeed({
    services: state.only ? [state.only] : mineInOrder().map((s) => s.key),
    types,
    sort: state.sort,
    load: (key, type, page) => {
      const params = listing(key, type, state.sort, page);
      if (state.genre) params.genre = state.genre;
      if (state.years) params.years = state.years;
      return api('titles', params);
    },
  });
  // Looking at one service keeps the other counts in the menu.
  const about = [...state.mine, state.country, state.view, state.genre, state.years].join();
  feed.about = about;
  feed.known = known && known.about === about ? known : Object.assign(new Map(), { about });
  feed.cards = new Map();
  feed.busy = false;
  feed.done = false;
  feed.held = null; // a batch whose scores didn't load
  feed.stop = false; // waiting for a button
  feed.looked = feed.checked = 0;
  $('grid').replaceChildren();
  drawOnly();
  more();
}

async function more() {
  const mine = run;
  const f = feed;
  if (state.view === 'trending' || !f || f.busy || f.done || f.stop || !$('found').hidden || $('browse').hidden) return;
  f.busy = true;
  $('retry').hidden = true;
  const rated = byScore();
  $('status').textContent = rated ? 'Checking scores…' : f.cards.size ? '' : 'Loading…';
  const got = f.held ?? await f.next(BATCH);
  if (mine !== run) return;
  let added = got.added;
  if (rated) {
    try {
      added = await sift(got.added);
    } catch {
      if (mine !== run) return;
      f.held = got;
      f.busy = false;
      f.stop = true;
      if (!$('found').hidden) return;
      $('status').textContent = "Scores aren't loading right now. The site may have used up today's lookups. Try later, or clear the score filters.";
      $('retry').hidden = false;
      return;
    }
    if (mine !== run) return;
    f.held = null;
    f.looked += got.added.length;
    f.checked += got.added.length;
  }
  f.busy = false;
  for (const t of added) {
    const li = card(t, names(t.on));
    if (t.has) li.querySelector('.card').append(el('span', { className: 'meta', textContent: scoreLine(t.has) }));
    f.cards.set(t.key, li);
    $('grid').append(li);
  }
  for (const t of got.touched) {
    const li = f.cards.get(t.key); // missing when a score filter left it out
    if (li) li.querySelector('.meta').textContent = [t.year, names(t.on)].filter(Boolean).join(' · ');
  }
  for (const [key, n] of f.counts()) if (!f.failed().includes(key)) f.known.set(key, n);
  drawOnly();
  f.done = got.done;
  if (got.done) finish(f);
  else {
    $('status').textContent = '';
    if (!near()) f.looked = 0;
    else if (f.looked >= LOOK) {
      f.stop = true;
      if ($('found').hidden) paused(f);
    } else more();
  }
}

function paused(f) {
  $('status').textContent = `${f.cards.size.toLocaleString()} of the first ${f.checked.toLocaleString()} match.`;
  $('deeper').hidden = false;
}

$('deeper').addEventListener('click', () => {
  $('deeper').hidden = true;
  feed.stop = false;
  feed.looked = 0;
  more();
});

function finish(f) {
  const failed = f.failed();
  if (failed.length) {
    $('status').textContent = `Couldn't load everything from ${names(new Set(failed))}.`;
    $('retry').hidden = false;
    return;
  }
  const capped = f.capped();
  if (capped.length) {
    $('status').textContent = `That's as far as one list goes. ${names(new Set(capped))} has more: pick a genre or a decade to reach the rest.`;
  } else if (!f.cards.size) {
    $('status').textContent = byScore() ? 'Nothing matches. Try a lower score.' : 'Nothing matches. Try another genre or any year.';
  } else {
    $('status').textContent = `That's all ${f.cards.size.toLocaleString()} of them.`;
  }
}

$('retry').addEventListener('click', () => {
  if (!services.length) return start();
  if (state.view === 'trending') return restart();
  feed.retry();
  feed.done = feed.stop = false;
  more();
});

const near = () => $('more').getBoundingClientRect().top < innerHeight + 1400;
for (const event of ['scroll', 'resize']) addEventListener(event, () => near() && more(), { passive: true });

function toFilters() {
  // Start the new list from its top, without jumping back past the header.
  const top = $('filters').offsetTop;
  if (scrollY > top) scrollTo(0, top);
}

for (const id of ['only', 'genre', 'years', 'imdb', 'rt', 'sort']) {
  $(id).addEventListener('change', (e) => {
    state[id] = e.target.value || (id === 'only' ? null : '');
    toFilters();
    restart();
  });
}
/* ---------- Trending ---------- */

function rail(label, items) {
  return el(
    'section',
    { className: 'row' },
    el('h2', { textContent: label }),
    el('ul', { className: 'rail', tabIndex: 0, 'aria-label': label }, ...items),
  );
}

async function loadTrending() {
  const mine = run;
  $('trending').replaceChildren();
  $('status').textContent = 'Loading…';
  let items;
  try {
    ({ items } = await api('trending', { country: state.country }));
  } catch {
    if (mine !== run) return;
    $('status').textContent = "Couldn't load what's trending.";
    $('retry').hidden = false;
    return;
  }
  if (mine !== run) return;
  // TMDB's pages overlap, so the same title can come twice.
  const once = new Map(items.map((t) => [`${t.type}-${t.id}`, t]));
  const list = [...once.values()].map((t) => ({ ...t, on: keysOf(t.providers) }));
  const have = (t) => new Set([...t.on].filter((k) => state.mine.has(k)));
  const rows = [];
  const yours = list.filter((t) => have(t).size);
  if (yours.length && state.mine.size > 1) {
    rows.push(rail('On your services', yours.slice(0, 20).map((t) => card(t, names(have(t))))));
  }
  const quiet = [];
  for (const s of mineInOrder()) {
    const hits = list.filter((t) => t.on.has(s.key)).slice(0, 20);
    if (hits.length) rows.push(rail(`On ${s.name}`, hits.map((t) => card(t))));
    else quiet.push(s.name);
  }
  rows.push(rail('Everywhere', list.slice(0, 40).map((t) => card(t, elsewhere(t.providers, t.on)))));
  $('trending').replaceChildren(...rows);
  $('status').textContent = quiet.length ? `Nothing in this week's top titles is on ${quiet.join(', ')}.` : '';
}

$('view').addEventListener('click', (e) => {
  const v = e.target.dataset.v;
  if (!v || v === state.view) return;
  state.view = v;
  for (const b of $('view').children) b.setAttribute('aria-pressed', String(b.dataset.v === v));
  toFilters();
  restart();
});

/* ---------- Looking up one title ---------- */

let typing;
let asked = 0;
$('q').addEventListener('input', () => {
  clearTimeout(typing);
  if ($('q').value.trim().length < 2) return closeSearch();
  typing = setTimeout(search, 350);
});
$('find').addEventListener('submit', (e) => {
  e.preventDefault();
  clearTimeout(typing);
  if ($('q').value.trim().length >= 2) search();
  $('q').blur();
});

function closeSearch() {
  asked += 1;
  if ($('found').hidden) return;
  $('found').hidden = true;
  $('filters').hidden = false;
  if (state.view === 'trending') return restart();
  $('grid').hidden = false;
  drawOnly();
  $('status').textContent = '';
  if (feed?.done) finish(feed);
  else if (feed?.stop && !feed.held) paused(feed);
  else if (feed?.stop) restart();
  else more();
}

async function search() {
  const mine = (asked += 1);
  const q = $('q').value.trim();
  $('found').hidden = false;
  $('trending').hidden = $('grid').hidden = $('filters').hidden = $('retry').hidden = $('deeper').hidden = true;
  $('status').textContent = 'Looking…';
  let items;
  try {
    ({ items } = await api('search', { q, country: state.country }));
  } catch {
    if (mine !== asked) return;
    $('found').replaceChildren();
    $('status').textContent = "Couldn't search just now. Try again in a minute.";
    return;
  }
  if (mine !== asked) return;
  const yes = [];
  const no = [];
  for (const t of items) {
    const on = keysOf(t.providers);
    const have = new Set([...on].filter((k) => state.mine.has(k)));
    if (have.size) yes.push(card(t, names(have)));
    else no.push(card(t, elsewhere(t.providers, on)));
  }
  $('found').replaceChildren(
    ...[['On your services', yes], ['Not on yours', no]]
      .filter(([, list]) => list.length)
      .flatMap(([label, list]) => [el('h2', { textContent: label }), el('ul', { className: 'grid' }, ...list)]),
  );
  $('status').textContent = items.length ? '' : `No movie or show called “${q}”.`;
  scrollTo(0, 0);
}

const keysOf = (ids) => new Set((ids ?? []).map((id) => byProvider.get(id)).filter(Boolean));

function elsewhere(ids, on) {
  if (!ids) return "Couldn't check";
  if (on.size) return names(on);
  return ids.length ? 'Only as an add-on channel' : 'Not on any service';
}

/* ---------- One title ---------- */

const list = (keys, cls) =>
  el('ul', { className: `where ${cls}` }, ...services.filter((s) => keys.has(s.key)).map((s) => el('li', { textContent: s.name })));

async function openTitle(key) {
  const [type, id] = key.split('-');
  const box = $('title');
  const close = () => $('about').querySelector('.close').cloneNode(true);
  $('t-body').replaceChildren(close(), el('p', { textContent: 'Loading…', id: 't-name' }));
  if (!box.open) box.showModal();
  let t;
  try {
    t = await api('title', { type, id, country: state.country });
  } catch {
    if (location.hash === `#${key}`) $('t-body').replaceChildren(close(), el('p', { id: 't-name', textContent: "Couldn't load this one. Close it and try again." }));
    return;
  }
  if (location.hash !== `#${key}`) return;
  const on = keysOf(t.providers);
  const have = new Set([...on].filter((k) => state.mine.has(k)));
  const other = new Set([...on].filter((k) => !state.mine.has(k)));
  const length = t.runtime
    ? [Math.floor(t.runtime / 60) && `${Math.floor(t.runtime / 60)}h`, t.runtime % 60 && `${t.runtime % 60}m`].filter(Boolean).join(' ')
    : t.seasons && `${t.seasons} season${t.seasons === 1 ? '' : 's'}`;
  $('t-body').replaceChildren(
    close(),
    picture(t, 'w500'),
    el(
      'div',
      {},
      el('h2', { id: 't-name', textContent: t.title }),
      el('p', { className: 'facts', textContent: [t.type === 'tv' ? 'TV show' : 'Movie', t.year, length].filter(Boolean).join(' · ') }),
      el('ul', { className: 'scores', id: 'scores' }, t.rating ? score('TMDB', `${t.rating}/10`) : null),
    ),
    el(
      'div',
      { className: 'rest' },
      have.size ? el('h3', { textContent: 'You can watch it on' }) : null,
      have.size ? list(have, 'mine') : null,
      other.size ? el('h3', { textContent: have.size ? 'Also on' : 'Not on yours, but it is on' }) : null,
      other.size ? list(other, '') : null,
      on.size ? null : el('h3', { textContent: t.providers.length ? 'Only as an add-on channel right now' : 'Not on any service right now' }),
      t.overview ? el('p', { className: 'story', textContent: t.overview }) : null,
      t.genres.length ? el('p', { className: 'small', textContent: t.genres.join(', ') }) : null,
      t.reviews.length ? el('h3', { textContent: 'What viewers say on TMDB' }) : null,
      ...t.reviews.map((r) => el(
        'blockquote',
        { textContent: r.text },
        el('footer', {}, `${r.by} `, r.link ? out(r.link, 'Read it all') : null),
      )),
      readMore(t),
      el('p', { className: 'small' }, 'Where to watch comes from JustWatch. ', t.link ? out(t.link, 'Check on TMDB') : null),
    ),
  );
  if (state.scores && t.imdb) {
    try {
      const scores = await scoresFor(t);
      if (location.hash === `#${key}`) $('scores').append(...scores.map((s) => score(s.name, s.value)));
    } catch {
      // no scores today: the rest of the page doesn't need them
    }
  }
}

const out = (href, textContent) => el('a', { href, target: '_blank', rel: 'noopener', textContent });
const score = (name, value) => el('li', {}, el('b', { textContent: value }), name);

// Sites whose scores can't be shown here are one tap away.
function readMore(t) {
  if (!t.link) return null; // a sample title has no page anywhere
  const talk = new URLSearchParams({ q: `"${t.title}" ${t.type === 'tv' ? 'show' : 'movie'}` });
  const links = [
    t.imdb && out(`https://www.imdb.com/title/${t.imdb}/`, 'IMDb'),
    t.type === 'movie' && out(`https://letterboxd.com/tmdb/${t.id}`, 'Letterboxd'),
    out(`https://www.reddit.com/search/?${talk}`, 'Reddit'),
  ].filter(Boolean);
  return el('p', { className: 'small' }, 'See what people think on ', ...links.flatMap((a, i) => (i ? [i === links.length - 1 ? ' or ' : ', ', a] : [a])), '.');
}

// The open title lives in the address, so Back closes it and links can be shared.
function followHash() {
  const key = location.hash.slice(1);
  if (/^(movie|tv)-\d+$/.test(key)) openTitle(key);
  else if ($('title').open) $('title').close();
}
addEventListener('hashchange', followHash);
let opened = false;
document.addEventListener('click', (e) => {
  const c = e.target.closest('[data-title]');
  if (c) {
    opened = true;
    location.hash = c.dataset.title;
  } else if (e.target.closest('[data-about]')) $('about').showModal();
  else if (e.target.closest('[data-close]') || e.target.nodeName === 'DIALOG') e.target.closest('dialog').close();
});
$('title').addEventListener('close', () => {
  if (!location.hash) return;
  if (opened) history.back();
  else history.replaceState(null, '', location.pathname);
  opened = false;
});

/* ---------- Start ---------- */

async function start(stay = false) {
  $('retry').hidden = true;
  try {
    await loadServices();
  } catch (e) {
    $('pick').hidden = true;
    $('browse').hidden = false;
    $('status').textContent =
      e.message === 'key' ? "The listings source refused this site's key. Its owner needs to check it." : "The listings aren't loading right now.";
    $('retry').hidden = false;
    return;
  }
  if (state.mine.size && !stay) showBrowse();
  else showPicker();
  if (!stay) followHash();
}

start();
