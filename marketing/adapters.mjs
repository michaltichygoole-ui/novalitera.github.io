import { imageAlt, socialImage } from './graphics.mjs';
import { material } from './model.mjs';

export class PlatformError extends Error {
  constructor(stage, response) {
    super(`${stage} failed (HTTP ${response.status}).`);
    this.status = response.status;
    const retry = response.headers.get('retry-after') || (response.status === 429 && response.headers.get('x-ratelimit-reset'));
    if (retry && /^\d+$/.test(retry)) this.retryAt = Date.now() + Number(retry) * 1000;
    else if (retry && Number.isFinite(Date.parse(retry))) this.retryAt = Date.parse(retry);
  }
}

async function request(fetcher, url, stage, options) {
  const response = await fetcher(url, { signal: AbortSignal.timeout(20000), redirect: 'error', ...options });
  if (!response.ok) throw new PlatformError(stage, response);
  return response.json();
}

const bearer = token => ({ Authorization: `Bearer ${token}` });
const jsonPost = (body, headers = {}) => ({ method: 'POST',
  headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export function checkCaption(post, book) {
  const info = material(post, book);
  const limit = post.platform === 'bluesky' ? 300 : post.platform === 'mastodon' ? 500 : 0;
  if (!limit) throw new Error('This channel uses manual export.');
  const segmenter = new Intl.Segmenter(post.lang, { granularity: 'grapheme' });
  if ([...segmenter.segment(info.text)].length > limit ||
      (post.platform === 'bluesky' && Buffer.byteLength(info.text) > 3000)) {
    throw new Error(`The caption and tracking URL exceed the ${limit}-character channel limit.`);
  }
  return info;
}

function instanceUrl(value) {
  const host = new URL(value ?? '');
  if (host.protocol !== 'https:' || host.username || host.password || host.search || host.hash || host.pathname !== '/' ||
      !host.hostname.includes('.')) throw new Error('Mastodon requires an HTTPS instance origin.');
  return host;
}

export function socialAdapter(post, book, env = process.env, { fetcher = fetch, image = socialImage, pause = ms => new Promise(resolve => setTimeout(resolve, ms)) } = {}) {
  const info = checkCaption(post, book);
  if (post.platform === 'bluesky') {
    if (!env.BLUESKY_HANDLE || !env.BLUESKY_APP_PASSWORD) throw new Error('Configure the Bluesky account secrets.');
    return async () => {
      const file = await image(post, book);
      if (file.length > 1_000_000) throw new Error('Bluesky artwork exceeds the image byte limit.');
      const xrpc = 'https://bsky.social/xrpc/';
      const session = await request(fetcher, xrpc + 'com.atproto.server.createSession', 'Bluesky session',
        jsonPost({ identifier: env.BLUESKY_HANDLE, password: env.BLUESKY_APP_PASSWORD }));
      if (!session.accessJwt || !/^did:[a-z0-9]+:[A-Za-z0-9._:%-]+$/.test(session.did)) throw new Error('Invalid Bluesky session.');
      const auth = bearer(session.accessJwt);
      const data = await request(fetcher, xrpc + 'com.atproto.repo.uploadBlob', 'Bluesky artwork',
        { method: 'POST', headers: { ...auth, 'Content-Type': 'image/jpeg' }, body: file });
      const end = Buffer.byteLength(info.text);
      const posted = await request(fetcher, xrpc + 'com.atproto.repo.createRecord', 'Bluesky publication', jsonPost({
        repo: session.did, collection: 'app.bsky.feed.post',
        record: { $type: 'app.bsky.feed.post', text: info.text, langs: [post.lang], createdAt: new Date().toISOString(),
          facets: [{ index: { byteStart: end - Buffer.byteLength(info.url), byteEnd: end },
            features: [{ $type: 'app.bsky.richtext.facet#link', uri: info.url }] }],
          embed: { $type: 'app.bsky.embed.images', images: [{ image: data.blob, alt: imageAlt(post, book) }] },
        },
      }, auth));
      const repos = posted.uri?.match(/^at:\/\/(did:[A-Za-z0-9._:%-]+)\/app\.bsky\.feed\.post\/([a-z0-9]+)$/);
      if (!repos || repos[1] !== session.did) throw new Error('Bluesky did not return a valid publication receipt.');
      return { platformId: posted.uri, url: `https://bsky.app/profile/${repos[1]}/post/${repos[2]}` };
    };
  }
  if (!env.MASTODON_TOKEN) throw new Error('Configure the Mastodon token secret.');
  const host = instanceUrl(env.MASTODON_INSTANCE);
  const api = path => new URL(path, host).href;
  const auth = bearer(env.MASTODON_TOKEN);
  return async () => {
    const form = new FormData();
    form.set('file', new Blob([await image(post, book)], { type: 'image/jpeg' }), 'novalitera.jpg');
    form.set('description', imageAlt(post, book));
    let media = await request(fetcher, api('/api/v2/media'), 'Mastodon artwork', { method: 'POST', headers: auth, body: form });
    if (!/^[\w-]{1,120}$/.test(media.id ?? '')) throw new Error('Invalid Mastodon media identifier.');
    for (let attempt = 0; !media.url && attempt < 4; attempt++) {
      await pause(1500);
      media = await request(fetcher, api(`/api/v1/media/${media.id}`), 'Mastodon media processing', { headers: auth });
      if (!/^[\w-]{1,120}$/.test(media.id ?? '')) throw new Error('Invalid Mastodon media identifier.');
    }
    if (!media.url) throw new Error('The Mastodon image has not finished processing.');
    const published = await request(fetcher, api('/api/v1/statuses'), 'Mastodon publication',
      jsonPost({ status: info.text, media_ids: [media.id], language: post.lang, visibility: 'public' }, { ...auth, 'Idempotency-Key': post.id }));
    const url = new URL(published.url);
    if (!published.id || url.protocol !== 'https:' || url.username || url.password) throw new Error('Invalid Mastodon publication receipt.');
    return { platformId: String(published.id), url: url.href };
  };
}
