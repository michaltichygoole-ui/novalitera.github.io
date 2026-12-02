import { bearer, PlatformError } from './connection.mjs';
import { imageAlt, socialImage } from './graphics.mjs';
import { material } from './model.mjs';

export const extraPlatforms = ['telegram', 'threads', 'tumblr'];
const numeric = id => /^\d{1,32}$/.test(String(id ?? ''));
const postBody = fields => ({ method: 'POST', body: new URLSearchParams(fields) });

async function jsonRequest(fetcher, url, options = {}) {
  let response;
  try {
    response = await fetcher(url, { signal: AbortSignal.timeout(20000), redirect: 'error', ...options });
  } catch {
    throw new Error('Channel request failed.');
  }
  if (!response.ok) throw new PlatformError('Channel request', response);
  return response.json();
}

export async function connectExtra(platform, env = process.env, fetcher = fetch) {
  if (platform === 'telegram') {
    const channel = env.TELEGRAM_CHANNEL;
    const token = env.TELEGRAM_BOT_TOKEN;
    if (!/^@[A-Za-z][A-Za-z0-9_]{4,31}$/.test(channel ?? '') ||
        !/^\d+:[A-Za-z0-9_-]+$/.test(token ?? '')) throw new Error('Missing Telegram channel or bot token.');
    const call = async (method, fields = {}) => {
      const body = fields instanceof FormData ? fields : new URLSearchParams(fields);
      const data = await jsonRequest(fetcher, `https://api.telegram.org/bot${token}/${method}`, { method: 'POST', body });
      if (data.ok !== true) throw new Error('Telegram rejected the request.');
      return data.result;
    };
    const bot = await call('getMe');
    if (!bot.is_bot || !numeric(bot.id)) throw new Error('Unexpected Telegram bot identity.');
    const chat = await call('getChat', { chat_id: channel });
    if (chat.type !== 'channel' || '@' + chat.username?.toLowerCase() !== channel.toLowerCase()) {
      throw new Error('Unexpected Telegram channel.');
    }
    const member = await call('getChatMember', { chat_id: channel, user_id: bot.id });
    if (member.status !== 'creator' && !(member.status === 'administrator' && member.can_post_messages)) {
      throw new Error('The Telegram bot cannot publish to this channel.');
    }
    return { account: channel, call };
  }
  if (platform === 'threads') {
    const expected = env.THREADS_USERNAME?.toLowerCase();
    if (!env.THREADS_ACCESS_TOKEN || !expected) throw new Error('Missing Threads account or token.');
    const call = (path, params, options) => {
      const url = new URL(`https://graph.threads.net/v1.0/${path}`);
      url.search = new URLSearchParams(params);
      return jsonRequest(fetcher, url.href, { headers: bearer(env.THREADS_ACCESS_TOKEN), ...options });
    };
    const account = await call('me', { fields: 'id,username' });
    if (!numeric(account.id) || account.username?.toLowerCase() !== expected) throw new Error('Unexpected Threads identity.');
    return { account: account.username, id: account.id, call };
  }
  if (platform !== 'tumblr') throw new Error('Unsupported automatic channel.');
  const blog = env.TUMBLR_BLOG?.toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]*\.tumblr\.com$/.test(blog ?? '') || !env.TUMBLR_ACCESS_TOKEN) {
    throw new Error('Missing Tumblr blog or token.');
  }
  const call = (path, options) => jsonRequest(fetcher, `https://api.tumblr.com/v2/${path}`, {
    ...options, headers: { ...bearer(env.TUMBLR_ACCESS_TOKEN), ...options?.headers },
  });
  const result = await call('user/info');
  const matched = result.response?.user?.blogs?.find(item => {
    try { return new URL(item.url).hostname.toLowerCase() === blog; } catch { return false; }
  });
  if (!matched) throw new Error('The Tumblr account cannot access the configured blog.');
  return { account: blog, call };
}

export function extraAdapter(post, book, env = process.env, { fetcher = fetch, image = socialImage } = {}) {
  const channel = post.platform;
  const info = material(post, book);
  const text = channel === 'telegram' && !post.textOnly ? info.text + '\n\n' + imageAlt(post, book) : info.text;
  const limit = channel === 'threads' ? 500 : channel === 'telegram' && !post.textOnly ? 1024 : 4096;
  if (text.length > limit) throw new Error('The channel caption exceeds its limit.');
  return async () => {
    const { account, id: owner, call } = await connectExtra(channel, env, fetcher);
    if (channel === 'telegram') {
      let result;
      if (post.textOnly) result = await call('sendMessage', { chat_id: account, text });
      else {
        const body = new FormData();
        body.set('chat_id', account);
        body.set('caption', text);
        body.set('photo', new Blob([await image(post, book)], { type: 'image/jpeg' }), 'novalitera.jpg');
        result = await call('sendPhoto', body);
      }
      if (!numeric(result.message_id) || '@' + result.chat?.username?.toLowerCase() !== account.toLowerCase()) {
        throw new Error('Invalid Telegram publication receipt.');
      }
      return { platformId: String(result.message_id), url: `https://t.me/${account.slice(1)}/${result.message_id}` };
    }
    if (channel === 'threads') {
      const container = await call(owner + '/threads', {}, postBody({ media_type: 'TEXT', text }));
      if (!numeric(container.id)) throw new Error('Unexpected Threads container.');
      const published = await call(owner + '/threads_publish', {}, postBody({ creation_id: container.id }));
      if (!numeric(published.id)) throw new Error('Unexpected Threads publication.');
      const result = await call(published.id, { fields: 'permalink' });
      return receipt(published.id, result.permalink, ['threads.net', 'www.threads.net', 'threads.com', 'www.threads.com']);
    }
    const published = await call('blog/' + account + '/posts', { method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ state: 'published', content: [{ type: 'text', text }], tags: post.hashtags?.map(tag => tag.slice(1)) ?? [] }) });
    const id = published.response?.id_string ?? published.response?.id;
    if (!numeric(id)) throw new Error('Unexpected Tumblr publication.');
    return receipt(id, `https://www.tumblr.com/${account.split('.')[0]}/${id}`, ['www.tumblr.com']);
  };
}

function receipt(id, value, hosts) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || !hosts.includes(url.hostname) || url.username || url.password) {
    throw new Error('Unexpected publication permalink.');
  }
  return { platformId: String(id), url: url.href };
}
