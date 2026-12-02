import test from 'node:test';
import assert from 'node:assert/strict';
import { marketingCatalog, normalizePost } from '../marketing/model.mjs';
import { channelStatus, isEnabled, verifyChannel } from '../marketing/channels.mjs';
import { extraAdapter } from '../marketing/extra-channels.mjs';
import { emptyState, importStatistics, overview } from '../marketing/state.mjs';

const catalog = await marketingCatalog('https://example.test/novalitera/');
const book = [...catalog.values()][0];
const post = (platform, options = {}) => normalizePost({ platform, bookId: book.id, lang: 'ru',
  kind: 'intro', scheduledFor: '2026-12-02', text: 'Новая книга Novalitera', ...options }, catalog);
const value = data => Response.json(data);

test('Telegram verifies bot and channel permissions before publishing a photo', async () => {
  const calls = [];
  const env = { TELEGRAM_CHANNEL: '@novalitera', TELEGRAM_BOT_TOKEN: '123:fixture' };
  const fetcher = async (target, options) => {
    const method = new URL(target).pathname.split('/').at(-1);
    calls.push(method);
    let response;
    if (method === 'getMe') response = { id: 123, is_bot: true };
    if (method === 'getChat') response = { type: 'channel', username: 'novalitera' };
    if (method === 'getChatMember') response = { status: 'administrator', can_post_messages: true };
    if (method === 'sendPhoto') {
      assert.match(options.body.get('caption'), /utm_source=telegram/);
      assert.ok(options.body.get('photo') instanceof Blob);
      response = { message_id: 55, chat: { username: 'novalitera' } };
    }
    return value({ ok: true, result: response });
  };
  const send = extraAdapter(post('telegram'), book, env, { fetcher, image: async () => Buffer.from('fake') });
  assert.equal((await send()).url, 'https://t.me/novalitera/55');
  assert.deepEqual(calls, ['getMe','getChat','getChatMember','sendPhoto']);
});

test('Threads creates and publishes a text container for the verified user only', async () => {
  const env = { THREADS_USERNAME: 'novalitera', THREADS_ACCESS_TOKEN: 'fixture' };
  const paths = [];
  const send = extraAdapter(post('threads'), book, env, { fetcher: async (target, options) => {
    const url = new URL(target);
    paths.push(url.pathname);
    if (url.pathname.endsWith('/me')) return value({ id: '123', username: 'novalitera' });
    if (url.pathname.endsWith('/123/threads')) {
      assert.equal(options.body.get('media_type'), 'TEXT');
      assert.match(options.body.get('text'), /utm_source=threads/);
      return value({ id: '456' });
    }
    if (url.pathname.endsWith('/123/threads_publish')) return value({ id: '789' });
    return value({ permalink: 'https://www.threads.com/@novalitera/post/AA' });
  } });
  assert.equal((await send()).url, 'https://www.threads.com/@novalitera/post/AA');
  assert.equal(paths.length, 4);
});

test('Tumblr requires ownership of the configured blog and posts NPF text', async () => {
  const env = { TUMBLR_BLOG: 'novalitera.tumblr.com', TUMBLR_ACCESS_TOKEN: 'fixture' };
  const fetcher = async (target, options) => {
    if (target.endsWith('/user/info')) return value({ response: { user: { blogs: [{ url: 'https://novalitera.tumblr.com/' }] } } });
    assert.ok(target.endsWith('/blog/novalitera.tumblr.com/posts'));
    const body = JSON.parse(options.body);
    assert.deepEqual(body.tags, ['Novalitera']);
    assert.match(body.content[0].text, /utm_source=tumblr/);
    return value({ response: { id_string: '12345678901234567' } });
  };
  const send = extraAdapter(post('tumblr', { hashtags: ['#Novalitera'] }), book, env, { fetcher });
  assert.equal((await send()).url, 'https://www.tumblr.com/novalitera/12345678901234567');
  await assert.rejects(verifyChannel('tumblr', { ...env, TUMBLR_BLOG: 'other.tumblr.com' }, fetcher), /cannot access/);
});

test('Meta introspection checks scopes and expiry without including secrets in status', async () => {
  const env = { META_PAGE_ID: '123', META_PAGE_ACCESS_TOKEN: 'secret-page', META_APP_ACCESS_TOKEN: 'secret-app' };
  const fetcher = async (target, options) => {
    if (target.includes('/me?')) return value({ id: '123' });
    assert.ok(target.includes('/v27.0/debug_token'));
    assert.equal(options.headers.Authorization, 'Bearer secret-app');
    return value({ data: { is_valid: true, scopes: ['pages_manage_posts','pages_read_engagement'],
      expires_at: Math.floor(Date.now() / 1000) + 3600 } });
  };
  const identity = await verifyChannel('facebook', env, fetcher);
  assert.equal(identity.account, '123');
  assert.ok(identity.tokenExpiresAt);
  assert.ok(!JSON.stringify(identity).includes('secret'));
  assert.ok(!JSON.stringify(channelStatus(emptyState(), overview(emptyState()), env, new Map())).includes('secret'));
  assert.equal(isEnabled('facebook', env), false);
  assert.equal(isEnabled('bluesky', env), true);
  assert.equal(isEnabled('x', { MARKETING_X_ENABLED: 'true' }), false);
});

test('Search Console and social imports report only supplied metrics', () => {
  const state = emptyState();
  assert.equal(importStatistics(state, 'search', 'Datum;Kliknutí;Zobrazení\n2026-12-01;5;37'), 1);
  assert.equal(importStatistics(state, 'traffic', 'date,platform,reactions,shares\n2026-12-01,threads,8,2'), 1);
  const report = overview(state);
  assert.deepEqual(report.search, { clicks: 5, impressions: 37 });
  assert.deepEqual(report.activity.threads, { reactions: 8, shares: 2 });
});
