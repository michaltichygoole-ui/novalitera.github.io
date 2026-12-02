import { imageAlt, socialImage } from './graphics.mjs';
import { metaAdapter, metaPlatforms } from './meta.mjs';
import { extraAdapter, extraPlatforms } from './extra-channels.mjs';
import { material } from './model.mjs';

import { connect, PlatformError } from './connection.mjs';

async function request(fetcher, url, stage, options) {
  const response = await fetcher(url, { signal: AbortSignal.timeout(20000), redirect: 'error', ...options });
  if (!response.ok) {
    const error = new PlatformError(stage, response);
    if (stage === 'Bluesky record lookup' && response.status === 400) {
      const body = await response.json().catch(() => null);
      error.notFound = body?.error === 'RecordNotFound';
    }
    throw error;
  }
  return response.json();
}

const bearer = token => ({ Authorization: `Bearer ${token}` });
const jsonPost = (body, headers = {}) => ({ method: 'POST',
  headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export function checkCaption(post, book, instanceLimit = 500) {
  const info = material(post, book);
  const limit = post.platform === 'bluesky' ? 300 : post.platform === 'mastodon' ? instanceLimit : 0;
  if (!limit) throw new Error('This channel uses manual export.');
  const segmenter = new Intl.Segmenter(post.lang, { granularity: 'grapheme' });
  if ([...segmenter.segment(info.text)].length > limit ||
      (post.platform === 'bluesky' && Buffer.byteLength(info.text) > 3000)) {
    throw new Error(`The caption and tracking URL exceed the ${limit}-character channel limit.`);
  }
  return info;
}

const alphabet = '234567abcdefghijklmnopqrstuvwxyz';
export function recordKey(id, instant) {
  let bits = BigInt(Date.parse(instant)) * 1000n * 1024n + BigInt(parseInt(id.slice(0, 5), 16));
  let key = '';
  for (let i = 0; i < 13; i++) {
    key = alphabet[Number(bits & 31n)] + key;
    bits >>= 5n;
  }
  return key;
}

export function linkFacets(info, hashtags = []) {
  const offset = index => Buffer.byteLength(info.text.slice(0, index));
  const end = Buffer.byteLength(info.text);
  const facets = [{ index: { byteStart: end - Buffer.byteLength(info.url), byteEnd: end },
    features: [{ $type: 'app.bsky.richtext.facet#link', uri: info.url }] }];
  const tagLine = hashtags.join(' ');
  let index = info.text.length - info.url.length - 2 - tagLine.length;
  for (const tag of hashtags) {
    facets.push({ index: { byteStart: offset(index), byteEnd: offset(index + tag.length) },
      features: [{ $type: 'app.bsky.richtext.facet#tag', tag: tag.slice(1) }] });
    index += tag.length + 1;
  }
  return facets.sort((a, b) => a.index.byteStart - b.index.byteStart);
}

export function socialAdapter(post, book, env = process.env, { fetcher = fetch, image = socialImage, pause = ms => new Promise(resolve => setTimeout(resolve, ms)) } = {}) {
  if (extraPlatforms.includes(post.platform)) return extraAdapter(post, book, env, { fetcher, image });
  if (metaPlatforms.includes(post.platform)) return metaAdapter(post, book, env, { fetcher, image, pause });
  const info = post.platform === 'mastodon' ? material(post, book) : checkCaption(post, book);
  if (post.platform === 'bluesky') {
    return async (reservation = {}) => {
      const { xrpc, did, auth } = await connect('bluesky', env, fetcher);
      const timestamp = reservation.attemptedAt || new Date().toISOString();
      const rkey = reservation.recordKey || recordKey(post.id, timestamp);
      const collection = 'app.bsky.feed.post';
      let posted;
      try {
        const query = new URLSearchParams({ repo: did, collection, rkey });
        posted = await request(fetcher, xrpc + 'com.atproto.repo.getRecord?' + query, 'Bluesky record lookup', { headers: auth });
        if (posted.value?.text !== info.text) throw new Error('Bluesky record key conflict.');
      } catch (error) {
        if (error.status !== 404 && !error.notFound) throw error;
      }
      if (!posted) {
        const record = { $type: collection, text: info.text, langs: [post.lang], createdAt: timestamp,
          facets: linkFacets(info, post.hashtags) };
        if (!post.textOnly) {
          const file = await image(post, book);
          if (file.length > 1_000_000) throw new Error('Bluesky artwork exceeds the image byte limit.');
          const data = await request(fetcher, xrpc + 'com.atproto.repo.uploadBlob', 'Bluesky artwork',
            { method: 'POST', headers: { ...auth, 'Content-Type': 'image/jpeg' }, body: file });
          record.embed = { $type: 'app.bsky.embed.images', images: [{ image: data.blob, alt: imageAlt(post, book),
            ...(post.destination === 'homepage' && { aspectRatio: { width: 1080, height: 1080 } }) }] };
        }
        posted = await request(fetcher, xrpc + 'com.atproto.repo.createRecord', 'Bluesky publication',
          jsonPost({ repo: did, collection, rkey, record }, auth));
      }
      const repos = posted.uri?.match(/^at:\/\/(did:[A-Za-z0-9._:%-]+)\/app\.bsky\.feed\.post\/([a-z0-9]+)$/);
      if (!repos || repos[1] !== did || repos[2] !== rkey) throw new Error('Bluesky did not return a valid publication receipt.');
      return { platformId: posted.uri, url: `https://bsky.app/profile/${repos[1]}/post/${repos[2]}` };
    };
  }
  return async () => {
    const { origin, auth } = await connect('mastodon', env, fetcher);
    const api = path => new URL(path, origin).href;
    const instance = await request(fetcher, api('/api/v2/instance'), 'Mastodon limits', {});
    const { statuses, media_attachments: mediaSettings } = instance.configuration ?? {};
    const max = statuses?.max_characters;
    if (!Number.isInteger(max) || max < 1) throw new Error('Mastodon did not report its caption limit.');
    const reserved = statuses.characters_reserved_per_url;
    const count = [...new Intl.Segmenter(post.lang).segment(info.text.slice(0, -info.url.length))].length;
    if (count + (Number.isInteger(reserved) ? reserved : info.url.length) > max) throw new Error('Caption exceeds the Mastodon instance limit.');
    let media;
    if (!post.textOnly) {
      const file = await image(post, book);
      if (mediaSettings?.image_size_limit && file.length > mediaSettings.image_size_limit) throw new Error('Artwork exceeds the Mastodon image limit.');
      if (mediaSettings?.supported_mime_types && !mediaSettings.supported_mime_types.includes('image/jpeg')) throw new Error('Instance does not accept JPEG.');
      const form = new FormData();
      form.set('file', new Blob([file], { type: 'image/jpeg' }), 'novalitera.jpg');
      form.set('description', imageAlt(post, book));
      media = await request(fetcher, api('/api/v2/media'), 'Mastodon artwork', { method: 'POST', headers: auth, body: form });
      if (!/^[\w-]{1,120}$/.test(media.id ?? '')) throw new Error('Invalid Mastodon media identifier.');
      for (let attempt = 0; !media.url && attempt < 4; attempt++) {
        await pause(1500);
        media = await request(fetcher, api(`/api/v1/media/${media.id}`), 'Mastodon media processing', { headers: auth });
        if (!/^[\w-]{1,120}$/.test(media.id ?? '')) throw new Error('Invalid Mastodon media identifier.');
      }
      if (!media.url) throw new Error('The Mastodon image has not finished processing.');
    }
    const published = await request(fetcher, api('/api/v1/statuses'), 'Mastodon publication',
      jsonPost({ status: info.text, media_ids: media ? [media.id] : [], language: post.lang, visibility: 'public' }, { ...auth, 'Idempotency-Key': post.id }));
    const url = new URL(published.url);
    if (!published.id || url.protocol !== 'https:' || url.username || url.password) throw new Error('Invalid Mastodon publication receipt.');
    return { platformId: String(published.id), url: url.href };
  };
}
