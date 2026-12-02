import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { access, readFile } from 'node:fs/promises';
import { readCatalog, validateCatalog } from '../src/catalog.mjs';
import { genreLabel } from '../src/genres.mjs';
import { matches } from '../src/filters.mjs';
import { marketingFeed } from '../src/marketing.mjs';

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
const site = 'https://example.test/novalitera/';
const languages = ['en', 'cs', 'es', 'fr', 'ru'];
const ids = ['t857HQAAABDN0M', 'eCJ6HQAAABADPM', '6UR7HQAAABCTWM', 'VoF7HQAAABAsnM', 'UIF7HQAAABAqnM'];
const catalog = await readCatalog();

before(() => {
  execFileSync(process.execPath, ['src/build.mjs'], { cwd: root, env: { ...process.env, SITE_URL: site } });
});

test('each source series includes its six verified books and covers', async () => {
  for (const id of ids) {
    const books = catalog.books.filter(book => book.seriesId === id);
    assert.deepEqual(books.map(book => book.position), [1, 2, 3, 4, 5, 6]);
    assert.ok(books.every(book => book.language === catalog.series.find(item => item.id === id).language));
    for (const book of books) {
      assert.deepEqual(book.genres, [...new Set(book.genrePaths.map(path => path.split(' / ')[0]))]);
      await access(new URL(`assets/covers/${book.id}.webp`, dist));
    }
  }
  assert.throws(() => validateCatalog({ ...catalog, books: [{ ...catalog.books[0], checkedOn: '2026-02-31' }] }), /missing source/);
});

test('facets combine without including entries whose metadata is unknown', () => {
  const author = catalog.books.find(book => book.id === '06EsEgAAQBAJ').authors[0];
  const selection = { language: 'en', genre: 'Nature', author };
  assert.deepEqual(catalog.books.filter(book => matches(book, selection)).map(book => book.id), ['06EsEgAAQBAJ']);
  assert.ok(!matches({ language: 'en' }, selection));
  assert.equal(catalog.books.filter(book => matches(book, {})).length, 30);
  assert.equal(genreLabel('cs', 'Business & Economics'), 'Podnikání a ekonomie');
});

test('each localized page has language routing, no-script catalog, and structured data', async () => {
  for (const language of languages) {
    const path = language === 'en' ? '' : `${language}/`;
    const html = await readFile(new URL(`${path}index.html`, dist), 'utf8');
    assert.ok(html.includes(`<html lang="${language}">`));
    assert.ok(html.includes(`rel="canonical" href="${site}${path}"`));
    assert.equal((html.match(/<article class="book" data-book=/g) || []).length, 30);
    assert.equal((html.match(/<article class="edition">/g) || []).length, 5);
    for (const locale of languages) assert.ok(html.includes(`rel="alternate" hreflang="${locale}"`));
    for (const id of ids) assert.ok(html.includes(`/store/books/series?id=${id}`));
    const structured = JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/s)[1]);
    const books = structured['@graph'][2].mainEntity.itemListElement;
    assert.equal(books.length, 30);
    assert.equal(books[0].item.inLanguage, language);
    assert.ok(!html.includes('aggregateRating'));
    assert.ok(html.includes(`property="og:image" content="${site}assets/social.jpg"`));
  }
  const sitemap = await readFile(new URL('sitemap.xml', dist), 'utf8');
  assert.equal((sitemap.match(/<loc>/g) || []).length, 5);
  assert.ok(sitemap.includes(`<loc>${site}ru/</loc>`));
  assert.ok((await readFile(new URL('robots.txt', dist), 'utf8')).includes(`Sitemap: ${site}sitemap.xml`));
});

test('campaign data includes only the public catalog fields', async () => {
  const extra = { ...catalog.books[0], internalNote: 'Private fixture' };
  const sample = marketingFeed({ ...catalog, site, languages, books: [extra] });
  assert.equal(sample.books[0].internalNote, undefined);
  const feed = JSON.parse(await readFile(new URL('catalog.json', dist), 'utf8'));
  assert.equal(feed.schemaVersion, 1);
  assert.equal(feed.books.length, 30);
  assert.equal(feed.site, site);
  assert.deepEqual(feed.languages, languages);
});
