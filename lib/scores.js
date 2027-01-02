// Optional: IMDb, Rotten Tomatoes and Metacritic numbers through OMDb.
// Off unless OMDB_KEY is set. Read "Scores from other sites" in the README first.
import { SourceError } from './tmdb.js';

const NAMES = {
  'Internet Movie Database': 'IMDb',
  'Rotten Tomatoes': 'Rotten Tomatoes',
  Metacritic: 'Metacritic',
};

export function createScores(key, doFetch = fetch) {
  if (!key) return null;
  return async (imdb) => {
    let data;
    try {
      const url = new URL('https://www.omdbapi.com/');
      url.search = new URLSearchParams({ i: imdb, apikey: key });
      data = await (await doFetch(url, { signal: AbortSignal.timeout(6000) })).json();
    } catch {
      throw new SourceError('scores');
    }
    // A free key answers 1,000 times a day. After that this says so until the next day.
    // Any other refusal is about this one title, often a new one, so it just has no scores.
    if (data.Response === 'False' && /limit|api key/i.test(data.Error ?? '')) throw new SourceError('scores');
    return {
      scores: (data.Ratings ?? [])
        .filter((r) => Object.hasOwn(NAMES, r.Source))
        .map((r) => ({ name: NAMES[r.Source], value: String(r.Value).slice(0, 12) })),
    };
  };
}
