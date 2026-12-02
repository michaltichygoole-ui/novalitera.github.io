import test from 'node:test';
import assert from 'node:assert/strict';
import { marketingCatalog, normalizePost } from '../marketing/model.mjs';
import { connectMeta, metaAdapter } from '../marketing/meta.mjs';
import { duePosts } from '../marketing/delivery.mjs';

const env = { META_PAGE_ID: '12345', META_PAGE_ACCESS_TOKEN: 'fixture', INSTAGRAM_USERNAME: 'novalitera' };
const catalog = await marketingCatalog('https://example.test/novalitera/');
const book = [...catalog.values()].find(item => item.language === 'cs');
const post = (platform, options = {}) => normalizePost({ platform, bookId: book.id, lang: 'cs',
  kind: 'intro', scheduledFor: '2026-12-02', ...options }, catalog);
const value = data => Response.json(data);

test('Facebook verifies Page token identity and publishes artwork with alt text and a tracked link', async () => {
  const calls = [];
  const send = metaAdapter(post('facebook'), book, env, { fetcher: async (target, options) => {
    const url = new URL(target);
    calls.push(url.pathname);
    assert.equal(url.origin, 'https://graph.facebook.com');
    assert.equal(options.headers.Authorization, 'Bearer fixture');
    assert.ok(!url.search.includes('fixture'));
    if (url.pathname.endsWith('/me')) return value({ id: '12345' });
    assert.ok(url.pathname.endsWith('/12345/photos'));
    assert.equal(options.method, 'POST');
    assert.match(options.body.get('message'), /utm_source=facebook/);
    assert.match(options.body.get('alt_text_custom'), /NOVALITERA/);
    return value({ id: '345', post_id: '12345_678' });
  }, image: async () => Buffer.from('fake image') });
  assert.deepEqual(await send(), { platformId: '12345_678', url: 'https://www.facebook.com/photo/?fbid=345' });
  assert.equal(calls.length, 2);
});

test('Instagram uses a public cover without credentials, waits for media, and records the permalink', async () => {
  let polls = 0;
  let published = false;
  const send = metaAdapter(post('instagram'), book, env, { pause: async () => {}, fetcher: async (target, options) => {
    const url = new URL(target);
    if (options.method === 'HEAD') {
      assert.equal(url.href, `https://example.test/novalitera/assets/instagram/${book.id}.jpg`);
      assert.equal(options.headers, undefined);
      return new Response(null, { headers: { 'Content-Type': 'image/jpeg' } });
    }
    assert.equal(url.origin, 'https://graph.facebook.com');
    if (url.pathname.endsWith('/me')) return value({ id: '12345', instagram_business_account: { id: '222', username: 'novalitera' } });
    if (url.pathname.endsWith('/content_publishing_limit')) return value({ data: [{ quota_usage: 1, config: { quota_total: 100 } }] });
    if (url.pathname.endsWith('/222/media')) {
      assert.match(options.body.get('caption'), /utm_source=instagram/);
      assert.match(options.body.get('alt_text'), /NOVALITERA/);
      return value({ id: '333' });
    }
    if (url.pathname.endsWith('/333')) return value({ status_code: ++polls === 1 ? 'IN_PROGRESS' : 'FINISHED' });
    if (url.pathname.endsWith('/media_publish')) {
      assert.equal(polls, 2);
      assert.equal(options.body.get('creation_id'), '333');
      published = true;
      return value({ id: '444' });
    }
    assert.ok(published);
    return value({ permalink: 'https://www.instagram.com/p/TEST/' });
  } });
  assert.deepEqual(await send(), { platformId: '444', url: 'https://www.instagram.com/p/TEST/' });
});

test('Meta identity mismatch and missing cover fail; manual channels never enter the delivery queue', async () => {
  await assert.rejects(connectMeta('facebook', env, async () => value({ id: '999' })), /Unexpected Facebook/);
  await assert.rejects(connectMeta('instagram', env,
    async () => value({ id: '12345', instagram_business_account: { id: '222', username: 'other' } })),
    /Unexpected Instagram/);
  assert.throws(() => metaAdapter(post('instagram', { textOnly: true }), book, env), /requires a book cover/);
  const items = ['bluesky', 'mastodon', 'facebook', 'instagram', 'x', 'tiktok'].map(platform => ({ ...post(platform), status: 'draft' }));
  const state = { queue: Object.fromEntries(items.map(item => [item.id, item])) };
  const now = new Date('2026-12-02T10:00:00Z');
  assert.equal(duePosts(state, catalog, now, { requireApproval: false }).length, 4);
  assert.deepEqual(duePosts(state, catalog, now, { requireApproval: false, channels: ['bluesky'] }).map(p => p.platform), ['bluesky']);
});

test('Meta diagnostics report safe Graph error codes without returning provider messages', async () => {
  await assert.rejects(connectMeta('facebook', env, async () => Response.json({
    error: { code: 190, error_subcode: 463, message: 'do not log this payload' },
  }, { status: 400 })), error => {
    assert.equal(error.stage, 'identity');
    assert.equal(error.status, 400);
    assert.equal(error.code, 190);
    assert.equal(error.subcode, 463);
    assert.doesNotMatch(error.message, /do not log/);
    return true;
  });
  await assert.rejects(connectMeta('facebook', { META_PAGE_ID: env.META_PAGE_ID }), /META_PAGE_ACCESS_TOKEN is missing/);
});

test('installer resolves a scoped user token to the exact Page and verifies it before storage', async () => {
  const { resolvePageToken } = await import('../marketing/meta-setup.mjs');
  const seen = [];
  const result = await resolvePageToken(' user-fixture ', { page: env.META_PAGE_ID }, async (target, options) => {
    const url = new URL(target);
    assert.equal(url.origin, 'https://graph.facebook.com');
    assert.ok(!target.includes('fixture'));
    seen.push(url.pathname);
    if (url.pathname.endsWith('/me')) return value({ id: options.headers.Authorization === 'Bearer page-fixture' ? '12345' : '999' });
    assert.ok(url.pathname.endsWith('/12345'));
    return value({ id: '12345', access_token: 'page-fixture' });
  });
  assert.equal(result, 'page-fixture');
  assert.deepEqual(seen, ['/v27.0/me', '/v27.0/12345', '/v27.0/me']);
  await assert.rejects(resolvePageToken('wrong', { page: '12345' }, async () => value({ id: '999' })), /neposkytla/);
});
