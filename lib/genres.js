// One list for both. TMDB numbers movie and TV genres separately, and some
// exist for only one of them (null: that kind has nothing to show).
export const GENRES = {
  action: { name: 'Action', movie: 28, tv: 10759 },
  adventure: { name: 'Adventure', movie: 12, tv: 10759 },
  animation: { name: 'Animation', movie: 16, tv: 16 },
  comedy: { name: 'Comedy', movie: 35, tv: 35 },
  crime: { name: 'Crime', movie: 80, tv: 80 },
  documentary: { name: 'Documentary', movie: 99, tv: 99 },
  drama: { name: 'Drama', movie: 18, tv: 18 },
  family: { name: 'Family', movie: 10751, tv: 10751 },
  fantasy: { name: 'Fantasy', movie: 14, tv: 10765 },
  history: { name: 'History', movie: 36, tv: null },
  horror: { name: 'Horror', movie: 27, tv: null },
  kids: { name: 'Kids', movie: null, tv: 10762 },
  music: { name: 'Music', movie: 10402, tv: null },
  mystery: { name: 'Mystery', movie: 9648, tv: 9648 },
  reality: { name: 'Reality', movie: null, tv: 10764 },
  romance: { name: 'Romance', movie: 10749, tv: null },
  scifi: { name: 'Sci-fi', movie: 878, tv: 10765 },
  thriller: { name: 'Thriller', movie: 53, tv: null },
  war: { name: 'War', movie: 10752, tv: 10768 },
  western: { name: 'Western', movie: 37, tv: 37 },
};

export const YEARS = {
  '2020s': ['2020-01-01', '2029-12-31'],
  '2010s': ['2010-01-01', '2019-12-31'],
  '2000s': ['2000-01-01', '2009-12-31'],
  '1990s': ['1990-01-01', '1999-12-31'],
  '1980s': ['1980-01-01', '1989-12-31'],
  older: ['1870-01-01', '1979-12-31'],
};

export const SORTS = ['popular', 'newest', 'rating', 'az'];
