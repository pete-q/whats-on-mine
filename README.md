# What's On Mine

Pick the streaming services you have, then scroll every movie and show on them. Free, no account, and nothing plays here.

- One list across all your services, with no repeats, showing which service each title is on
- Filters for movies or TV, genre, decade and service, and four ways to sort
- What's trending this week, on each of your services and everywhere
- Search that tells you whether a title is on yours, or where else it is
- Works by country, on phones and laptops

Without a key it runs on made-up sample titles, so you can try it first.

## Put your own copy online

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fpete-q%2Fwhats-on-mine&env=TMDB_KEY&envDescription=Your%20own%20free%20TMDB%20key&envLink=https%3A%2F%2Fgithub.com%2Fpete-q%2Fwhats-on-mine%23your-tmdb-key)

The button copies the code and asks for one thing, `TMDB_KEY`.

### Your TMDB key

1. Make a free account at [themoviedb.org](https://www.themoviedb.org/).
2. Open **Settings**, then **API**, and ask for a key. Read their terms before you accept them.
3. Paste the **API Read Access Token** or the **API Key** as `TMDB_KEY`. Either one works.

Every copy needs its own key. It stays on your server: visitors' browsers never see it. Don't commit it.

## Run it on your computer

You need Node 22 or newer. There is nothing to install.

```
cp .env.example .env
npm start
```

Put your key in `.env` first, or leave it empty for sample titles. Then open http://localhost:3000. `npm test` runs the tests, which don't need a key or a network.

## Where the listings come from

[TMDB](https://www.themoviedb.org/) has the titles, pictures, scores and reviews. Where to watch reaches TMDB from [JustWatch](https://www.justwatch.com/). In the US that includes Netflix, Prime Video, Disney+, HBO Max, Hulu, Apple TV, Peacock, Paramount+, Tubi, Pluto TV, The Roku Channel, Fubo, YouTube TV and many smaller ones. The picker always shows whatever TMDB lists for your country.

"Everything" has limits:

- Listings are saved for a day, so today's changes can be late.
- Live channels, sports and local stations aren't listed. For services like Fubo and YouTube TV you see on-demand titles only.
- Titles that you can only rent or buy are left out on purpose.
- Add-on channels, like Starz through Prime Video, are left out. Pick Starz itself.
- TMDB hands out at most 10,000 movies and 10,000 shows for one question. If a service has more, pick a genre or a decade to reach the rest.
- TMDB doesn't give links that open a title inside each service.

## Rules for anyone running a copy

- **No ads, fees or sales.** TMDB's key is free for non-commercial use. A site whose main purpose is to make money needs a paid agreement with them. Vercel's free plan has its own usage limits too.
- **Keep the credits.** The About box names TMDB and JustWatch. TMDB can cut off sites that leave JustWatch out.
- **Keep the pace.** TMDB allows roughly 40 requests a second. This site stays under 30 per server and waits when told to.

This is a summary, not legal advice. TMDB's own terms decide.

## Scores from other sites

TMDB's score and reviews are built in. Each title also links to IMDb, Letterboxd and Reddit. Their numbers aren't shown by default, for these reasons (checked December 2026):

| Site | Why not |
|---|---|
| Rotten Tomatoes | Using its scores takes approval through its licensing form. Its terms also ask for permission before linking to anything but its home page, so there's no link either. |
| IMDb | Its free data is for personal, non-commercial use and can't be republished or used to build a movie database. |
| Letterboxd | API access is by request, and it isn't given to personal projects. |
| Reddit | It stopped taking new API requests in October 2026. |

There is an optional switch. [OMDb](https://www.omdbapi.com/) is a separate service that hands out IMDb, Rotten Tomatoes and Metacritic numbers under a non-commercial license (CC BY-NC 4.0), with 1,000 free lookups a day. Set `OMDB_KEY` and they appear on each title's page, along with IMDb and Rotten Tomatoes filters in the scroll. A filter looks up every title it passes, so it uses lookups quickly. Answers are shared between visitors for a week. OMDb isn't connected to IMDb, and this project can't promise that OMDb has the right to pass those scores on, so that decision is yours.

## How it works

There's no framework and no build step.

- `public/` is the site. `feed.js` joins the lists of your services into one scroll, and `rated.js` applies the score filters.
- `lib/` runs on the server. `tmdb.js` is the only file that talks to TMDB, and `services.js` tidies its list of services.
- `api/index.js` is the entry point on Vercel. `server.mjs` does the same job anywhere else.

The site asks TMDB about each service on its own instead of about your exact mix. So all visitors share the same saved answers, and more visitors don't mean more requests to TMDB.

Visits are counted with [Vercel Web Analytics](https://vercel.com/docs/analytics), without cookies. On your own copy it counts nothing until you turn on **Analytics** for the project in Vercel. Anywhere else the script isn't there and the site works without it. To leave it out, delete the last `<script>` line in `public/index.html` and the sentence about it under Privacy.

## License

The code is [MIT](LICENSE). That doesn't cover the listings and pictures, which belong to their owners. The font, Schibsted Grotesk, is under the SIL Open Font License. Its license file is in `public/fonts/`.

This product uses the TMDB API but is not endorsed or certified by TMDB. It isn't connected with any streaming service.
