import { bookPath } from './markup.mjs';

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
    books: books.map(({ id, title, authors, language, genres, edition, seriesId, url, checkedOn, details }) =>
      ({ id, title, authors, language, genres, edition, seriesId, url, checkedOn,
        details: details && { description: details.description, publishedOn: details.publishedOn,
          checkedOn: details.checkedOn, free: details.free && { market: details.free.market, checkedOn: details.free.checkedOn } },
        pages: Object.fromEntries(languages.map(lang => [lang, new URL(bookPath(lang, id), site).href])) })),
  };
}
