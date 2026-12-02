import { readFile } from 'node:fs/promises';

export async function readCatalog() {
  const catalog = JSON.parse(await readFile(new URL('./catalog.json', import.meta.url), 'utf8'));
  validateCatalog(catalog);
  return catalog;
}

const editions = new Set(['Society', 'Kids', 'Nature', 'Fiction', 'Knowledge']);
const idPattern = /^[A-Za-z0-9_-]+$/;
const hasText = value => typeof value === 'string' && value.trim().length > 0;
const validList = value => Array.isArray(value) && value.length > 0 && value.every(hasText);
const checkedDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

export function validateCatalog({ series, books }) {
  const seriesIds = new Set();
  for (const { id, url, title, checkedOn } of series) {
    if (!hasText(id) || !idPattern.test(id) || seriesIds.has(id) ||
        url !== `https://play.google.com/store/books/series?id=${id}` ||
        ((title !== undefined || checkedOn !== undefined) && (!hasText(title) || !checkedDate(checkedOn)))) {
      throw new Error('Invalid Google Play Books series');
    }
    seriesIds.add(id);
  }

  const bookIds = new Set();
  for (const book of books) {
    const { id, title, authors, genres, language, edition, seriesId, url, checkedOn } = book;
    if (!hasText(id) || !idPattern.test(id) || bookIds.has(id) || !hasText(title) ||
        !seriesIds.has(seriesId) || !checkedDate(checkedOn) ||
        url !== `https://play.google.com/store/books/details?id=${id}`) {
      throw new Error('Invalid book or missing source');
    }
    if ((authors !== undefined && !validList(authors)) ||
        (genres !== undefined && !validList(genres)) ||
        (language !== undefined && (!/^[a-z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$/.test(language) ||
          Intl.getCanonicalLocales(language)[0] !== language)) ||
        (edition !== undefined && !editions.has(edition))) {
      throw new Error('Invalid book facets or edition');
    }
    bookIds.add(id);
  }
}
