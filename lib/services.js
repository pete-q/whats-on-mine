// Turns TMDB's raw provider list into the services people think they pay for.
// TMDB lists "Netflix" and "Netflix Standard with Ads" separately, and lists
// add-on channels ("Starz Amazon Channel") and shops that only rent or sell.

// Order here is the order in the picker. Names are matched, not ids, so a
// service keeps working if TMDB adds a new plan for it.
const KNOWN = [
  ['netflix', 'Netflix', 'main', /^netflix( (basic|standard|kids).*)?$/i],
  ['prime', 'Prime Video', 'main', /^amazon prime video( with ads)?$/i],
  ['disney', 'Disney+', 'main', /^disney ?(plus|\+)( .*)?$/i],
  ['hbo', 'HBO Max', 'main', /^(hbo )?max$|^hbo max( .*)?$/i],
  ['hulu', 'Hulu', 'main', /^hulu$/i],
  ['appletv', 'Apple TV', 'main', /^apple tv ?(plus|\+)?$/i],
  ['peacock', 'Peacock', 'main', /^peacock( premium( plus)?)?$/i],
  ['paramount', 'Paramount+', 'main', /^paramount ?(plus|\+)( (premium|essential|basic|with .*))?$/i],
  ['tubi', 'Tubi', 'free', /^tubi( tv)?$/i],
  ['pluto', 'Pluto TV', 'free', /^pluto tv$/i],
  ['roku', 'The Roku Channel', 'free', /^the roku channel$/i],
  ['plex', 'Plex', 'free', /^plex$/i],
  ['primefree', 'Prime Video, free with ads', 'free', /^(amazon prime video free with ads|freevee)$/i],
  ['kanopy', 'Kanopy', 'free', /^kanopy$/i],
  ['hoopla', 'Hoopla', 'free', /^hoopla$/i],
  ['fandangofree', 'Fandango at Home Free', 'free', /^(fandango at home free|vudu free)$/i],
  ['youtubefree', 'YouTube Free', 'free', /^youtube free$/i],
  ['fubo', 'Fubo', 'live', /^fubo ?(tv)?$/i],
  ['youtubetv', 'YouTube TV', 'live', /^youtube ?tv$/i],
  ['sling', 'Sling TV', 'live', /^sling tv( .*)?$/i],
  ['philo', 'Philo', 'live', /^philo$/i],
  ['directv', 'DIRECTV', 'live', /^directv( stream)?$/i],
  ['starz', 'Starz', 'more', /^starz$/i],
  ['amc', 'AMC+', 'more', /^amc ?(plus|\+)$/i],
  ['mgm', 'MGM+', 'more', /^mgm ?(plus|\+)$/i],
  ['crunchyroll', 'Crunchyroll', 'more', /^crunchyroll$/i],
  ['discovery', 'discovery+', 'more', /^discovery ?(plus|\+)$/i],
  ['espn', 'ESPN', 'more', /^espn ?(plus|\+)?$/i],
  ['criterion', 'Criterion Channel', 'more', /^criterion channel$/i],
  ['mubi', 'MUBI', 'more', /^mubi$/i],
  ['shudder', 'Shudder', 'more', /^shudder$/i],
  ['britbox', 'BritBox', 'more', /^britbox$/i],
  ['acorn', 'Acorn TV', 'more', /^acorn ?tv$/i],
];

const ADD_ON = /\b(amazon channel|apple tv channel|roku premium channel)\b/i;

// These only rent and sell. The site lists what comes with a service.
const SHOP = /^(amazon video|apple tv store|apple itunes|google play movies|youtube|fandango at home|vudu|microsoft store|redbox|spectrum on demand|at&t tv)$/i;
const APPLE_SHOP_ID = 2; // was called "Apple TV" before it became "Apple TV Store"

const clean = (name) => String(name).replace(/\s+/g, ' ').trim();

export function groupServices(raw) {
  const groups = new Map();
  for (const p of raw) {
    const name = clean(p.provider_name);
    if (!name || ADD_ON.test(name) || SHOP.test(name) || p.provider_id === APPLE_SHOP_ID) continue;
    const at = KNOWN.findIndex((k) => k[3].test(name));
    const known = KNOWN[at];
    const key = known ? known[0] : `p${p.provider_id}`;
    const g = groups.get(key) ?? {
      key,
      name: known ? known[1] : name,
      group: known ? known[2] : 'more',
      ids: [],
      logo: p.logo_path ?? null,
      order: known ? at : 1000 + (p.display_priority ?? 999),
    };
    if (!g.ids.includes(p.provider_id)) g.ids.push(p.provider_id);
    groups.set(key, g);
  }
  return [...groups.values()]
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))
    .map(({ order, ...g }) => ({ ...g, ids: g.ids.sort((a, b) => a - b) }));
}
