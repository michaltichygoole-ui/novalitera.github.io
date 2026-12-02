/**
 * Public input for a future campaign adapter. Keep credentials and editorial
 * approval in the calling application. This module has no network operations.
 */
export function marketingFeed({ site, languages, series, books }) {
  return {
    schemaVersion: 1,
    publisher: 'NOVALITERA',
    site,
    languages,
    series: series.map(({ id, title, language, url, checkedOn }) =>
      ({ id, title, language, url, checkedOn })),
    books: books.map(({ id, title, authors, language, genres, edition, seriesId, url, checkedOn }) =>
      ({ id, title, authors, language, genres, edition, seriesId, url, checkedOn })),
  };
}
