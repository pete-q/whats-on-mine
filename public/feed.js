// Joins one list per service into a single scroll with no repeats.
//
// Asking for each service on its own (and not for "my six services" at once)
// means every visitor shares the same few answers, however they mix services.
// It also shows which service each title is on.

const ORDER = {
  popular: (a, b) => b.pop - a.pop,
  newest: (a, b) => (b.date ?? '').localeCompare(a.date ?? ''),
  rating: (a, b) => b.score - a.score,
  az: (a, b) => a.title.localeCompare(b.title),
};

export function createFeed({ services, types, sort, load }) {
  const streams = services.flatMap((service) =>
    types.map((type) => ({ service, type, page: 0, pages: 1, items: [], total: 0, capped: false, failed: false })),
  );
  // TV scores higher than film on TMDB's popularity, so popular takes turns.
  const lanes = sort === 'popular' ? types.map((t) => streams.filter((s) => s.type === t)) : [streams];
  const seen = new Map();
  let turn = 0;

  const open = (s) => !s.failed && s.page < s.pages;

  async function fill(s) {
    try {
      const r = await load(s.service, s.type, s.page + 1);
      s.page += 1;
      s.pages = r.pages;
      s.total = r.total;
      s.capped = r.capped;
      s.items.push(...r.items);
    } catch {
      s.failed = true;
    }
  }

  const refill = () => Promise.all(streams.filter((s) => !s.items.length && open(s)).map(fill));

  function take(lane) {
    let best = null;
    for (const s of lane) {
      if (s.items.length && (!best || ORDER[sort](s.items[0], best.items[0]) < 0)) best = s;
    }
    return best && { item: best.items.shift(), service: best.service };
  }

  return {
    seen,
    async next(count) {
      const added = [];
      const touched = new Set();
      while (added.length < count) {
        // An empty page can still have pages after it.
        while (streams.some((s) => !s.items.length && open(s))) await refill();
        let got = null;
        for (let i = 0; i < lanes.length && !got; i++) got = take(lanes[(turn + i) % lanes.length]);
        if (!got) break;
        const id = `${got.item.type}-${got.item.id}`;
        const known = seen.get(id);
        if (known) {
          known.on.add(got.service);
          touched.add(known);
          continue;
        }
        const entry = { ...got.item, key: id, on: new Set([got.service]) };
        seen.set(id, entry);
        added.push(entry);
        turn += 1;
      }
      return { added, touched: [...touched], done: !streams.some((s) => s.items.length || open(s)) };
    },
    counts() {
      const out = new Map();
      for (const s of streams) out.set(s.service, (out.get(s.service) ?? 0) + s.total);
      return out;
    },
    failed: () => [...new Set(streams.filter((s) => s.failed).map((s) => s.service))],
    capped: () => [...new Set(streams.filter((s) => s.capped).map((s) => s.service))],
    retry() {
      for (const s of streams) s.failed = false;
    },
  };
}
