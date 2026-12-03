import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from '../src/build.mjs';
import { readBooks } from '../src/books.mjs';
import { readCatalog, validateCatalog } from '../src/catalog.mjs';
import { matches } from '../src/filters.mjs';
import { parseArticle, renderMarkdown } from '../src/journal.mjs';
import { bookPath, journalPath, localPath } from '../src/markup.mjs';
import { marketingFeed } from '../src/marketing.mjs';

const root = new URL('../', import.meta.url);
const fixture = pathToFileURL(join(await mkdtemp(join(tmpdir(), 'novalitera-test-')), '/'));
const dist = new URL('dist/', fixture);
const journalRoot = new URL('journal/', fixture);
const site = 'https://example.test/novalitera/';
const languages = ['en', 'cs', 'es', 'fr', 'ru'];
const ids = ['t857HQAAABDN0M', 'eCJ6HQAAABADPM', '6UR7HQAAABCTWM', 'VoF7HQAAABAsnM', 'UIF7HQAAABAqnM'];
const catalog = await readCatalog();
const { books } = await readBooks(root);
const freeIds = ['6xUuEgAAQBAJ', 'q8olEgAAQBAJ', 'Vp8sEgAAQBAJ', 'eg8uEgAAQBAJ', 'Mu4tEgAAQBAJ'];
const original = books.find(book => book.id === 'Vp8sEgAAQBAJ');

const read = path => readFile(new URL(path, dist), 'utf8');
const readPage = path => read(path + 'index.html');
const schema = html => JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/s)[1])['@graph'][2];

function article({ title, status = 'published', body = '## A heading\n\nRelated *reading*.' }) {
  const metadata = { title, status, summary: 'A & B', publishedOn: '2026-07-14', books: [original.id] };
  return `---\n${JSON.stringify(metadata)}\n---\n${body}\n`;
}

before(async () => {
  for (const lang of ['en', 'cs']) await mkdir(new URL(`${lang}/`, journalRoot), { recursive: true });
  await writeFile(new URL('en/sample.md', journalRoot), article({ title: 'Test article' }));
  await writeFile(new URL('cs/sample.md', journalRoot), article({ title: 'Testovací článek' }));
  await writeFile(new URL('cs/private-draft.md', journalRoot), article({ title: 'Private fixture', status: 'draft' }));
  await build({ output: dist, journalRoot, siteUrl: site });
});
after(() => rm(fixture, { recursive: true, force: true }));

test('original series and metadata stay intact and five complete books are verified free', async () => {
  for (const id of ids) {
    const group = books.filter(book => book.seriesId === id);
    assert.deepEqual(group.map(book => book.position), [1, 2, 3, 4, 5, 6]);
    assert.ok(group.every(book => book.language === catalog.series.find(item => item.id === id).language));
    for (const book of group) {
      const { details, hasLargeCover, ...preserved } = book;
      assert.deepEqual(preserved, catalog.books.find(entry => entry.id === book.id));
      assert.ok(details.description && details.publishedOn && hasLargeCover);
      await access(new URL(`assets/covers-large/${book.id}.webp`, dist));
      await access(new URL(`assets/instagram/${book.id}.jpg`, dist));
    }
  }
  assert.deepEqual(books.filter(book => book.details.free).map(book => book.id), freeIds);
  assert.throws(() => validateCatalog({ ...catalog, books: [{ ...original, checkedOn: '2026-02-31' }] }), /missing source/);
});

test('facets combine without including entries whose metadata is unknown', () => {
  const selection = { language: 'en', genre: 'Nature', author: original.authors[0] };
  assert.deepEqual(books.filter(book => matches(book, selection)).map(book => book.id), ['06EsEgAAQBAJ']);
  assert.ok(!matches({ language: 'en' }, selection));
  assert.equal(books.filter(book => matches(book, {})).length, 30);
});

test('home, catalog and book details render in all five languages', async () => {
  for (const lang of languages) {
    const home = await readPage(localPath(lang));
    assert.ok(home.includes(`<html lang="${lang}">`));
    assert.equal((home.match(/<article class="edition">/g) || []).length, 5);
    for (const id of ['catalog', 'free', 'latest', 'editions', 'about', 'home-journal-heading']) {
      assert.ok(home.includes(`id="${id}"`));
    }
    const cat = await readPage(localPath(lang, 'catalog/'));
    assert.equal((cat.match(/class="book-card" data-book=/g) || []).length, 30);
    assert.equal((cat.match(/class="series-shelf" data-series hidden/g) || []).length, 4);
    assert.ok(cat.includes(`value="${lang}" selected`));
    for (const id of ids) assert.ok(cat.includes(`/store/books/series?id=${id}`));
    for (const book of books) {
      const path = bookPath(lang, book.id);
      const html = await readPage(path);
      assert.ok(html.includes(`rel="canonical" href="${site}${path}"`));
      for (const locale of languages) {
        assert.ok(html.includes(`hreflang="${locale}" href="${site}${bookPath(locale, book.id)}"`));
      }
      assert.ok(html.includes(`href="${book.url}"`));
      assert.ok(html.includes('class="reading-column annotation"'));
      assert.equal(schema(html).description, book.details.description);
      assert.equal(schema(html).datePublished, book.details.publishedOn);
      assert.equal(html.includes('class="market-note"'), Boolean(book.details.free));
      assert.ok(!html.includes('aggregateRating'));
    }
  }
});

test('multilingual Journal publishes versioned feeds, related links and only real alternates', async () => {
  for (const lang of languages) {
    const index = await readPage(journalPath(lang));
    assert.equal(schema(index)['@type'], 'Blog');
    const feed = await read(journalPath(lang) + 'rss.xml');
    assert.ok(feed.includes(`<language>${lang}</language>`));
    if (['en', 'cs'].includes(lang)) assert.ok(feed.includes('<description>A &amp; B</description>'));
    else assert.ok(!feed.includes('<item>'));
  }
  const en = await readPage('journal/sample/');
  assert.ok(en.includes('<em>reading</em>'));
  assert.ok(en.includes(`hreflang="cs" href="${site}cs/journal/sample/"`));
  assert.ok(!en.includes(`hreflang="es" href="${site}es/journal/sample/"`));
  assert.ok(en.includes(`books/${original.id}/`));
  assert.equal(schema(en)['@type'], 'BlogPosting');
  assert.ok((await readPage(bookPath('cs', original.id))).includes('cs/journal/sample/'));
  assert.ok(!(await readPage(bookPath('fr', original.id))).includes('journal/sample/'));
  await assert.rejects(readPage('cs/journal/private-draft/'), { code: 'ENOENT' });

  const sitemap = await read('sitemap.xml');
  assert.equal((sitemap.match(/<loc>/g) || []).length, 167);
  assert.ok(sitemap.includes(`<loc>${site}cs/journal/sample/</loc>`));
  assert.ok(!sitemap.includes('private-draft'));
  assert.ok((await read('robots.txt')).includes(`Sitemap: ${site}sitemap.xml`));
});

test('Markdown rejects remote image loads and leaves raw HTML inert', () => {
  assert.match(renderMarkdown('<script>alert(1)</script>', '../'), /&lt;script&gt;/);
  assert.ok(!renderMarkdown('[X](javascript:alert%281%29)', '../').includes('href='));
  assert.throws(() => renderMarkdown('![X](https://example.test/remote.jpg)', '../'), /local assets/);
  assert.match(renderMarkdown('![X](assets/social.jpg)', '../'), /src="\.\.\/assets\/social\.jpg"/);
  assert.throws(() => parseArticle(article({ title: 'Entry' }), { lang: 'en', slug: 'x', bookIds: new Set() }), /Invalid article metadata/);
});

test('campaign exports have public fields and exclude drafts', async () => {
  const extra = { ...original, internalNote: 'Private fixture', details: { ...original.details, private: 'Secret fixture' } };
  const sample = marketingFeed({ ...catalog, site, languages, books: [extra] });
  assert.equal(sample.books[0].internalNote, undefined);
  assert.equal(sample.books[0].details.private, undefined);
  const feed = JSON.parse(await read('catalog.json'));
  assert.equal(feed.schemaVersion, 1);
  assert.equal(feed.books.length, 30);
  assert.equal(feed.site, site);
  assert.deepEqual(Object.keys(feed.books[0].pages), languages);
  const journal = JSON.parse(await read('journal.json'));
  assert.equal(journal.articles.length, 2);
  assert.ok(journal.articles.every(article => article.books.includes(original.id)));
});

test('legacy redirects preserve route language and keep machine resources intact', async () => {
  const output = new URL('legacy/', fixture);
  const target = 'https://publisher.example/';
  await build({ output, journalRoot, siteUrl: site, redirectTarget: target });
  for (const lang of languages) {
    for (const path of [localPath(lang), localPath(lang, 'catalog/'), bookPath(lang, original.id), journalPath(lang)]) {
      const html = await readFile(new URL(path + 'index.html', output), 'utf8');
      assert.ok(html.includes(`<html lang="${lang}">`));
      assert.ok(html.includes(`href="${target}${path}"`));
      assert.ok(html.includes('location.search + location.hash'));
      assert.ok(html.includes('<noscript><meta http-equiv="refresh"'));
    }
    const feed = journalPath(lang) + 'rss.xml';
    assert.deepEqual(await readFile(new URL(feed, output)), await readFile(new URL(feed, dist)));
  }
  const cover = 'assets/instagram/' + original.id + '.jpg';
  assert.deepEqual(await readFile(new URL(cover, output)), await readFile(new URL(cover, dist)));
  await assert.rejects(access(new URL('unknown/index.html', output)), { code: 'ENOENT' });
});
