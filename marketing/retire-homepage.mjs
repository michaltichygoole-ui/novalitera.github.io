import { bearer, connect, PlatformError } from './connection.mjs';
import { connectMeta } from './meta.mjs';

export async function retireHomepage(post, env = process.env, fetcher = fetch) {
  async function send(url, options) {
    const response = await fetcher(url, { signal: AbortSignal.timeout(20000), redirect: 'error', ...options });
    if (!response.ok) throw new PlatformError('Original post removal', response);
    return response;
  }

  const receipt = post.receipt;
  if (post.platform === 'instagram') return false;
  if (post.platform === 'bluesky') {
    const { xrpc, did, auth } = await connect('bluesky', env, fetcher);
    const collection = 'app.bsky.feed.post';
    const match = /^at:\/\/([^/]+)\/app\.bsky\.feed\.post\/([a-z0-9]+)$/.exec(receipt.platformId);
    if (!match || match[1] !== did) throw new Error('Original Bluesky post owner mismatch.');
    await send(xrpc + 'com.atproto.repo.deleteRecord', {
      method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ repo: did, collection, rkey: match[2] }),
    });
    return true;
  }
  if (post.platform === 'mastodon') {
    const { origin, auth } = await connect('mastodon', env, fetcher);
    if (!/^\d+$/.test(receipt.platformId) || new URL(receipt.url).origin !== origin) {
      throw new Error('Original Mastodon receipt mismatch.');
    }
    await send(origin + '/api/v1/statuses/' + receipt.platformId, { method: 'DELETE', headers: auth });
    return true;
  }
  if (post.platform !== 'facebook') throw new Error('Unsupported original post platform.');
  const { page, api } = await connectMeta('facebook', env, fetcher);
  const photo = new URL(receipt.url).searchParams.get('fbid');
  const [owner, postId] = receipt.platformId.split('_');
  if (owner !== page || !/^\d+$/.test(postId) || !/^\d+$/.test(photo ?? '')) {
    throw new Error('Original Facebook receipt mismatch.');
  }
  const record = await api(photo, { fields: 'from' });
  if (record.from?.id !== page) throw new Error('Original Facebook photo owner mismatch.');
  const result = await send(`https://graph.facebook.com/${env.META_GRAPH_VERSION || 'v27.0'}/${photo}`, {
    method: 'DELETE', headers: bearer(env.META_PAGE_ACCESS_TOKEN.trim()),
  });
  if ((await result.json()).success !== true) throw new Error('Facebook did not confirm removal.');
  return true;
}
