import { bearer, PlatformError } from './connection.mjs';
import { imageAlt, socialImage } from './graphics.mjs';
import { publisherArtwork, material } from './model.mjs';
import { instagramCoverPath } from '../src/social-media.mjs';

export const metaPlatforms = ['facebook', 'instagram'];
const numeric = value => /^\d{1,32}$/.test(value ?? '');
const idFrom = data => {
  if (!numeric(data?.id)) throw new Error('Meta did not return a valid identifier.');
  return data.id;
};

export class MetaDiagnostic extends Error {
  constructor(stage, message, status, code, subcode) {
    super(message);
    this.stage = stage;
    this.status = status;
    this.code = Number.isInteger(code) ? code : undefined;
    this.subcode = Number.isInteger(subcode) ? subcode : undefined;
  }
}

export async function connectMeta(platform, env = process.env, fetcher = fetch) {
  const page = env.META_PAGE_ID;
  const token = env.META_PAGE_ACCESS_TOKEN?.trim();
  const version = env.META_GRAPH_VERSION || 'v27.0';
  if (!numeric(page)) throw new MetaDiagnostic('configuration', 'META_PAGE_ID is missing or invalid.');
  if (!token) throw new MetaDiagnostic('configuration', 'META_PAGE_ACCESS_TOKEN is missing.');
  if (!/^v\d{2}\.0$/.test(version)) throw new MetaDiagnostic('configuration', 'META_GRAPH_VERSION is invalid.');
  const auth = bearer(token);
  const api = async (path, params, body, requestAuth = auth) => {
    const url = new URL(`https://graph.facebook.com/${version}/${path}`);
    url.search = new URLSearchParams(params);
    const stage = path === 'me' ? 'identity' : path === 'debug_token' ? 'token-introspection' : 'publication';
    let response;
    try {
      response = await fetcher(url.href, { headers: requestAuth, signal: AbortSignal.timeout(20000), redirect: 'error',
        ...(body && { method: 'POST', body }) });
    } catch {
      throw new MetaDiagnostic(stage, 'Could not reach Meta Graph API.');
    }
    const result = await response.json().catch(() => null);
    if (!response.ok || result?.error) {
      const error = new MetaDiagnostic(stage, 'Meta Graph API rejected the request.', response.status,
        result?.error?.code, result?.error?.error_subcode);
      error.retryAt = new PlatformError('Meta Graph API', response).retryAt;
      throw error;
    }
    if (!result) throw new MetaDiagnostic(stage, 'Meta Graph API returned an invalid response.');
    return result;
  };
  if (!metaPlatforms.includes(platform)) throw new Error('Select Facebook or Instagram.');
  const identity = await api('me', { fields: platform === 'instagram' ? 'id,instagram_business_account{id,username}' : 'id' });
  if (identity.id !== page) throw new MetaDiagnostic('identity', 'Unexpected Facebook Page identity. Use the Page Access Token.');
  let tokenExpiresAt;
  let permissions;
  if (env.META_APP_ACCESS_TOKEN) {
    const { data } = await api('debug_token', { input_token: token }, undefined, bearer(env.META_APP_ACCESS_TOKEN));
    if (data?.is_valid !== true) throw new MetaDiagnostic('token-introspection', 'Meta Page token is invalid.');
    const expires = [data.expires_at, data.data_access_expires_at].filter(value => Number.isInteger(value) && value > 0);
    if (expires.length) tokenExpiresAt = new Date(Math.min(...expires) * 1000).toISOString();
    if (tokenExpiresAt && Date.parse(tokenExpiresAt) <= Date.now()) throw new MetaDiagnostic('token-introspection', 'Meta Page token has expired.');
    permissions = Array.isArray(data.scopes) ? data.scopes.filter(value => /^[a-z_]+$/.test(value)) : [];
    const required = platform === 'facebook' ? ['pages_manage_posts', 'pages_read_engagement'] :
      ['instagram_basic', 'instagram_content_publish', 'pages_read_engagement'];
    if (!required.every(scope => permissions.includes(scope))) throw new MetaDiagnostic('token-introspection', 'Meta token lacks required permissions.');
  }
  if (platform === 'facebook') return { api, page, account: page, tokenExpiresAt, permissions };
  const expected = env.INSTAGRAM_USERNAME?.toLowerCase();
  const account = identity.instagram_business_account;
  if (!expected || !numeric(account?.id) || account.username?.toLowerCase() !== expected ||
      (env.META_INSTAGRAM_ID && account.id !== env.META_INSTAGRAM_ID)) {
    throw new MetaDiagnostic('identity', 'Unexpected Instagram professional account.');
  }
  return { api, page, ig: account.id, account: account.username, tokenExpiresAt, permissions };
}

export function metaAdapter(post, book, env = process.env, {
  fetcher = fetch, image = socialImage, pause = ms => new Promise(resolve => setTimeout(resolve, ms)),
} = {}) {
  const info = material(post, book);
  if (post.platform === 'instagram' && ([...info.text].length > 2200 || post.textOnly || (post.destination !== 'homepage' && !book.coverSource))) {
    throw new Error('Instagram requires a book cover and a caption up to 2,200 characters.');
  }
  return async () => {
    const { api, page, ig, tokenExpiresAt } = await connectMeta(post.platform, env, fetcher);
    if (tokenExpiresAt && Date.parse(tokenExpiresAt) - Date.now() < 7 * 86400000) {
      console.warn('::warning title=Meta token::Access token expires within seven days.');
    }
    if (post.platform === 'facebook') {
      if (post.textOnly) {
        const { id } = await api(page + '/feed', {}, new URLSearchParams({ message: info.text }));
        const parsed = /^(\d+)_(\d+)$/.exec(id ?? '');
        if (!parsed || parsed[1] !== page) throw new Error('Unexpected Facebook post receipt.');
        return { platformId: id, url: `https://www.facebook.com/${page}/posts/${parsed[2]}` };
      }
      const fields = new FormData();
      fields.set('source', new Blob([await image(post, book)], { type: 'image/jpeg' }), 'novalitera.jpg');
      fields.set('message', info.text);
      fields.set('alt_text_custom', imageAlt(post, book));
      const posted = await api(page + '/photos', {}, fields);
      const photo = idFrom(posted);
      const permalink = `https://www.facebook.com/photo/?fbid=${photo}`;
      const postId = new RegExp(`^${page}_\\d+$`).test(posted.post_id ?? '') ? posted.post_id : photo;
      return { platformId: postId, url: permalink };
    }
    const quota = (await api(ig + '/content_publishing_limit', { fields: 'quota_usage,config' })).data?.[0];
    if (!Number.isInteger(quota?.quota_usage) || !Number.isInteger(quota.config?.quota_total) ||
        quota.quota_usage >= quota.config.quota_total) throw new Error('Instagram publishing quota unavailable or exhausted.');
    // Use a public JPEG derived from the verified cover. Never upload queued drafts to Pages.
    const cover = new URL(post.destination === 'homepage' ? publisherArtwork('feed') : instagramCoverPath(book.id), book.site);
    const response = await fetcher(cover.href, { method: 'HEAD', signal: AbortSignal.timeout(15000), redirect: 'error' });
    if (!response.ok || !response.headers.get('content-type')?.toLowerCase().startsWith('image/jpeg')) {
      throw new Error('The public Instagram JPEG is unavailable.');
    }
    const creation = idFrom(await api(ig + '/media', {}, new URLSearchParams({
      image_url: cover.href, caption: info.text, alt_text: imageAlt(post, book),
    })));
    let ready = false;
    for (let attempt = 0; attempt < 8; attempt++) {
      const media = await api(creation, { fields: 'status_code' });
      if (media.status_code === 'FINISHED') { ready = true; break; }
      if (media.status_code !== 'IN_PROGRESS') break;
      if (attempt < 7) await pause(5000);
    }
    if (!ready) throw new Error('Instagram did not finish preparing the image.');
    const published = idFrom(await api(ig + '/media_publish', {}, new URLSearchParams({ creation_id: creation })));
    const result = await api(published, { fields: 'permalink' });
    const url = new URL(result.permalink);
    if (url.protocol !== 'https:' || !['www.instagram.com', 'instagram.com'].includes(url.hostname) ||
        url.username || url.password) throw new Error('Unexpected Instagram permalink.');
    return { platformId: published, url: url.href };
  };
}
