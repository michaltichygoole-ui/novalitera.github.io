import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { once } from 'node:events';
import sharp from 'sharp';
import { marketingCatalog, formats, importPosts, material, normalizePost } from '../marketing/model.mjs';
import { graphic } from '../marketing/graphics.mjs';
import { journalDraft } from '../marketing/export.mjs';
import { approve, emptyState, enqueue, importStatistics, localStore, overview, privateGitHubStore, recordManual } from '../marketing/state.mjs';
import { duePosts, publishNext } from '../marketing/delivery.mjs';
import { checkCaption, socialAdapter } from '../marketing/adapters.mjs';
import { createAdmin } from '../marketing/admin.mjs';

const catalog = await marketingCatalog('https://example.test/project/');
const free = catalog.get('Vp8sEgAAQBAJ');
const paid = catalog.get('3J8sEgAAQBAJ');
const now = new Date('2026-12-02T10:00:00Z');
const fixture = { bookId: free.id, lang: 'en', platform: 'bluesky', kind: 'slogan', text: 'Read beyond borders.', scheduledFor: '2026-12-01' };
const normalize = (options = {}) => normalizePost({ ...fixture, ...options }, catalog);
const value = data => Response.json(data);
const jpeg = () => Promise.resolve(Buffer.from('fixture'));
const copy = (object) => JSON.parse(JSON.stringify(object));

test('catalog prioritizes verified free publications and resolves five locales and source links', () => {
  assert.equal(catalog.size, 30);
  assert.ok([...catalog.values()].slice(0, 5).every(book => book.details.free));
  const result = material(normalize({ lang: 'cs' }), free);
  assert.match(result.text, /^Propagační slogan:/);
  assert.match(result.url, /^https:\/\/example\.test\/project\/cs\/books\//);
  assert.match(result.url, /utm_source=bluesky.*utm_medium=organic_social.*utm_campaign=novalitera-books/);
  assert.equal(result.seriesUrl, free.series.url);
  assert.equal(result.bookUrl, free.url);
  assert.throws(() => normalize({ kind: 'excerpt' }), /source reference/);
  assert.throws(() => normalize({ kind: 'excerpt', source: 'p. 10', graphicText: 'Invented words' }), /from the sourced excerpt/);
});

test('JSON/CSV import, duplicate normalization, and Markdown editorial handshake', () => {
  const csv = 'bookId,lang,platform,kind,text,scheduledFor\r\n' +
    `${free.id},en,bluesky,slogan,"Read beyond borders.",2026-12-01`;
  const csvPosts = importPosts(csv, 'csv', catalog);
  const jsonPosts = importPosts(JSON.stringify([{ ...fixture, text: 'READ   beyond borders.', scheduledFor: '2026-12-02' }]), 'json', catalog);
  const state = emptyState();
  assert.equal(enqueue(state, [...csvPosts, ...jsonPosts]), 1);
  assert.match(journalDraft(normalize({ platform: 'journal' }), free), /"status": "draft"/);
  assert.match(journalDraft(normalize({ platform: 'journal' }), free), /utm_source=journal/);
});

test('three PNG dimensions and non-Latin promotional text', async () => {
  const post = normalize({ lang: 'ru', graphicText: 'Мысли без границ & книги' });
  for (const [format, [width, height]] of Object.entries(formats)) {
    const data = await graphic(post, free, format);
    const actual = await sharp(data).metadata();
    assert.deepEqual([actual.format, actual.width, actual.height], ['png', width, height]);
    assert.ok(data.length > 10000);
  }
});

test('only approved due results can publish; dry-run leaves state unchanged; the daily cap and ledger prevent repeats', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'marketing-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const store = localStore(join(dir, 'state.json'));
  const post = normalize();
  const another = normalize({ bookId: paid.id, text: 'New caption.' });
  const future = normalize({ scheduledFor: '2026-12-03', text: 'Future caption.' });
  await store.transaction(state => {
    enqueue(state, [another, post, future, normalize({ text: 'Awaiting approval.' })]);
    for (const id of [post.id, another.id, future.id]) approve(state, id, now);
  });
  assert.equal(duePosts(await store.read(), catalog, now)[0].id, post.id);
  const before = await store.read();
  let requests = 0;
  const adapter = () => async () => {
    requests++;
    return { platformId: 'mock', url: 'https://example.test/post' };
  };
  assert.deepEqual(await publishNext({ store, catalog, now, adapter }), { mode: 'dry-run', due: 2 });
  assert.deepEqual(await store.read(), before);
  assert.equal(requests, 0);
  assert.equal((await publishNext({ store, catalog, now, adapter, live: true })).outcome, 'published');
  assert.equal((await publishNext({ store, catalog, now, adapter, live: true })).outcome, 'held');
  assert.equal(requests, 1);
  assert.equal((await store.read()).queue[post.id].receipt.url, 'https://example.test/post');
  assert.equal(await store.transaction(state => enqueue(state, [post])), 0);
});

test('ambiguous errors never retry the same post and changed approval is invalid', async () => {
  const post = normalize();
  const state = emptyState();
  enqueue(state, [post]);
  approve(state, post.id, now);
  state.queue[post.id].graphicText = 'Unreviewed copy';
  assert.equal(duePosts(state, catalog, now).length, 0);
  state.queue[post.id].graphicText = '';
  const store = { read: async () => copy(state), transaction: async update => update(state) };
  let requests = 0;
  const adapter = () => async () => {
    requests++;
    const error = new Error('test data');
    error.status = 429;
    error.retryAt = Date.parse('2026-12-03T10:00:00Z');
    throw error;
  };
  assert.equal((await publishNext({ store, catalog, now, adapter, live: true })).outcome, 'needs-review');
  assert.equal(state.queue[post.id].error, 'HTTP 429');
  assert.equal(state.queue[post.id].retryAt, '2026-12-03T10:00:00.000Z');
  assert.equal((await publishNext({ store, catalog, now, adapter, live: true })).outcome, 'nothing-due');
  assert.equal(requests, 1);
  recordManual(state, post.id, 'https://example.test/receipt', now);
  assert.equal(state.queue[post.id].status, 'published');
});

test('Bluesky uses official session, blob and record calls with UTF-8 link offsets', async () => {
  const post = normalize({ lang: 'cs', text: 'Čtěte dál.' });
  const calls = [];
  const did = 'did:plc:test123';
  const fetcher = async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith('createSession')) return value({ accessJwt: 'credential-fixture', did });
    if (url.endsWith('uploadBlob')) return value({ blob: { ref: 'image' } });
    return value({ uri: `at://${did}/app.bsky.feed.post/3mock` });
  };
  const publish = socialAdapter(post, free, { BLUESKY_HANDLE: 'handle-fixture', BLUESKY_APP_PASSWORD: 'password-fixture' }, { fetcher, image: jpeg });
  assert.equal((await publish()).url, `https://bsky.app/profile/${did}/post/3mock`);
  assert.equal(calls.length, 3);
  assert.ok(calls.every(call => call.url.startsWith('https://bsky.social/xrpc/')));
  const { record } = JSON.parse(calls[2].options.body);
  const facet = record.facets[0];
  assert.equal(Buffer.from(record.text).subarray(facet.index.byteStart, facet.index.byteEnd).toString(), material(post, free).url);
  assert.deepEqual(record.langs, ['cs']);
  assert.throws(() => checkCaption(normalize({ text: 'X'.repeat(301) }), free), /300-character/);
});

test('Mastodon waits for media and sends a stable idempotency key', async () => {
  const post = normalize({ platform: 'mastodon' });
  const calls = [];
  const fetcher = async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith('/api/v2/media')) return value({ id: 'media', url: null });
    if (url.endsWith('/media/media')) return value({ id: 'media', url: 'https://social.example/image' });
    return value({ id: 'post', url: 'https://social.example/@test/post' });
  };
  const publish = socialAdapter(post, free, { MASTODON_TOKEN: 'token-fixture', MASTODON_INSTANCE: 'https://social.example' },
    { fetcher, pause: async () => {}, image: jpeg });
  assert.equal((await publish()).platformId, 'post');
  assert.equal(calls[1].url, 'https://social.example/api/v1/media/media');
  assert.equal(calls[2].options.headers['Idempotency-Key'], post.id);
  assert.deepEqual(JSON.parse(calls[2].options.body).media_ids, ['media']);
});

test('private Actions storage rejects public repositories and writes via compare-and-swap', async () => {
  const args = { repo: 'example/state', token: 'fixture' };
  const publicStore = await privateGitHubStore({ ...args, fetcher: async () => value({ private: false, visibility: 'public' }) });
  await assert.rejects(publicStore.read(), /must be private/);
  const calls = [];
  const store = await privateGitHubStore({ ...args, fetcher: async (url, options) => {
    calls.push({ url, options });
    if (!url.includes('/contents/')) return value({ private: true, visibility: 'private' });
    if (options.method === 'PUT') return value({});
    return value({ type: 'file', encoding: 'base64', sha: 'original-sha',
      content: Buffer.from(JSON.stringify(emptyState())).toString('base64') });
  } });
  assert.equal(await store.transaction(state => enqueue(state, [normalize()])), 1);
  const put = JSON.parse(calls.at(-1).options.body);
  assert.equal(put.sha, 'original-sha');
  assert.ok(JSON.parse(Buffer.from(put.content, 'base64')).queue[normalize().id]);
});

test('statistics import handles traffic and Partner Center labels without storing unrelated fields', () => {
  const state = emptyState();
  const sales = 'Transaction Date\tPrimary ISBN\tQty\tPublisher Revenue\tCurrency of Publisher Revenue\tIgnored\n' +
    `2026-12-01\t${free.id}\t2\t3.10\tUSD\tremove-me`;
  assert.equal(importStatistics(state, 'sales', sales), 1);
  assert.equal(importStatistics(state, 'sales', sales), 0);
  assert.equal(importStatistics(state, 'traffic', 'date;utm_source;sessions;clicks;impressions\n2026-12-01;bluesky;3;2;12'), 1);
  assert.equal(overview(state).sales.USD, 3.1);
  assert.equal(overview(state).byBook[free.id], 2);
  assert.equal(overview(state).activity.bluesky.impressions, 12);
  assert.ok(!JSON.stringify(state).includes('remove-me'));
});

test('admin enforces loopback origins and supports approval and export end to end', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'marketing-admin-'));
  const store = localStore(join(dir, 'state.json'));
  const server = createAdmin({ catalog, store });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(dir, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const headers = { 'X-Novalitera-Admin': '1', 'Content-Type': 'application/json' };
  const post = normalize({ platform: 'journal' });
  const call = (path, data) => fetch(base + path, data ?
    { headers, method: 'POST', body: JSON.stringify(data) } : { headers });
  const unknown = await fetch(base + '/api/overview');
  assert.equal(unknown.status, 404);
  assert.equal((await fetch(base + '/api/overview', { headers: { ...headers, Origin: 'https://example.test' } })).status, 403);
  const created = await (await call('/api/draft', post)).json();
  assert.deepEqual(created, { added: 1 });
  assert.equal((await call('/api/record', { id: post.id, url: 'https://example.test/post' })).status, 400);
  assert.equal((await call('/api/approve', { id: post.id })).status, 200);
  const exported = await call(`/api/export?id=${post.id}&type=journal`);
  assert.match(await exported.text(), /"books":/);
  assert.equal((await call('/api/record', { id: post.id, url: 'https://example.test/post' })).status, 200);
});
