// A stand-in for TMDB with its documented answer shapes. No network needed.
export function fakeTmdb({ fail } = {}) {
  const calls = [];
  const movie = (id, extra = {}) => ({
    id, title: `Movie ${id}`, release_date: '2020-05-01', poster_path: `/m${id}.jpg`, popularity: 1000 - id,
    vote_average: 7.123, vote_count: 500, ...extra,
  });
  const show = (id) => ({
    id, name: `Show ${id}`, first_air_date: '2021-05-01', poster_path: null, popularity: 5000 - id, vote_average: 8, vote_count: 3,
  });
  const US = { link: 'https://www.themoviedb.org/movie/1/watch?locale=US', flatrate: [{ provider_id: 8 }], ads: [{ provider_id: 73 }], rent: [{ provider_id: 2 }] };
  const fetch = async (url, init) => {
    url = new URL(url);
    calls.push({ url, headers: init?.headers });
    const bad = fail?.(calls.length, url);
    if (bad) return new Response('{}', { status: bad, headers: { 'retry-after': '0.01' } });
    const path = url.pathname.replace('/3', '');
    const page = Number(url.searchParams.get('page') ?? 1);
    const ids = Array.from({ length: 20 }, (_, i) => (page - 1) * 20 + i + 1);
    if (path.startsWith('/watch/providers/')) {
      return Response.json({ results: [
        { provider_id: 8, provider_name: 'Netflix', logo_path: '/n.jpg', display_priority: 0 },
        { provider_id: 1796, provider_name: 'Netflix Standard with Ads', logo_path: '/n2.jpg', display_priority: 1 },
        { provider_id: 73, provider_name: 'Tubi TV', logo_path: '/t.jpg', display_priority: 9 },
        { provider_id: 2, provider_name: 'Apple TV Store', logo_path: '/a.jpg', display_priority: 3 },
      ] });
    }
    if (path === '/discover/movie') return Response.json({ page, total_pages: 700, total_results: 14000, results: ids.map((i) => movie(i)) });
    if (path === '/discover/tv') return Response.json({ page, total_pages: 2, total_results: 40, results: ids.map(show) });
    if (path === '/trending/movie/week') return Response.json({ results: ids.map((i) => movie(i)) });
    if (path === '/trending/tv/week') return Response.json({ results: ids.map(show) });
    if (path === '/search/multi') {
      return Response.json({ results: [{ ...movie(1), media_type: 'movie' }, { id: 9, name: 'A person', media_type: 'person' }, { ...show(2), media_type: 'tv' }] });
    }
    if (/^\/(movie|tv)\/\d+\/watch\/providers$/.test(path)) return Response.json({ results: { US } });
    if (/^\/(movie|tv)\/\d+\/external_ids$/.test(path)) return Response.json({ imdb_id: path.includes('/404/') ? null : 'tt0000001' });
    if (/^\/(movie|tv)\/\d+$/.test(path)) {
      return Response.json({
        ...movie(1), overview: 'A story.', runtime: 95, genres: [{ id: 18, name: 'Drama' }],
        'watch/providers': { results: { US } }, external_ids: { imdb_id: 'tt0000001' },
        reviews: { results: [{ author: 'Sam', content: '**Loved** it. [link](https://x.example/a) <b>Really</b>', url: 'https://www.themoviedb.org/review/1' }] },
      });
    }
    return new Response('{}', { status: 404 });
  };
  return { fetch, calls };
}
