// Turns outside scores into numbers and decides what a score filter keeps.
const KEYS = { IMDb: 'imdb', 'Rotten Tomatoes': 'rt' };

export function readScores(list) {
  const out = {};
  for (const { name, value } of list) {
    const n = parseFloat(value);
    if (Object.hasOwn(KEYS, name) && Number.isFinite(n)) out[KEYS[name]] = n;
  }
  return out;
}

// A title with no score on a site can't pass that site's filter.
export const passes = (has, want) => ['imdb', 'rt'].every((k) => !want[k] || has[k] >= Number(want[k]));
