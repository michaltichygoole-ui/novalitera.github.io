export class PlatformError extends Error {
  constructor(stage, response) {
    super(`${stage} failed (HTTP ${response.status}).`);
    this.status = response.status;
    const retry = response.headers.get('retry-after') || (response.status === 429 && response.headers.get('x-ratelimit-reset'));
    if (retry && /^\d+$/.test(retry)) this.retryAt = Date.now() + Number(retry) * 1000;
    else if (retry && Number.isFinite(Date.parse(retry))) this.retryAt = Date.parse(retry);
  }
}


export const blueskyService = env => {
  const url = env.BLUESKY_SERVICE || 'https://bsky.social';
  if (new URL(url).href !== 'https://bsky.social/') throw new Error('Use the official Bluesky service.');
  return 'https://bsky.social/xrpc/';
};

export const mastodonOrigin = env => {
  const value = new URL(env.MASTODON_BASE_URL || env.MASTODON_INSTANCE || 'https://mastodon.social');
  if (value.protocol !== 'https:' || value.username || value.password || value.search || value.hash ||
      value.pathname !== '/' || value.port || !value.hostname.includes('.')) throw new Error('Use an HTTPS Mastodon origin.');
  return value.origin;
};

export const bearer = token => ({ Authorization: `Bearer ${token}` });
export async function connect(platform, env = process.env, fetcher = fetch) {
  async function get(url, options = {}) {
    const response = await fetcher(url, { signal: AbortSignal.timeout(15000), redirect: 'error', ...options });
    if (!response.ok) throw new PlatformError('Account verification', response);
    return response.json();
  }
  if (platform === 'bluesky') {
    const handle = (env.BLUESKY_HANDLE || 'novalitera.bsky.social').toLowerCase();
    if (!env.BLUESKY_APP_PASSWORD) throw new Error('Missing Bluesky app password.');
    const xrpc = blueskyService(env);
    const session = await get(xrpc + 'com.atproto.server.createSession', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: handle, password: env.BLUESKY_APP_PASSWORD }),
    });
    if (!session.accessJwt || session.handle?.toLowerCase() !== handle ||
        !/^did:[a-z0-9]+:[A-Za-z0-9._:%-]+$/.test(session.did)) throw new Error('Bluesky identity mismatch.');
    return { xrpc, did: session.did, auth: bearer(session.accessJwt) };
  }
  if (platform !== 'mastodon') throw new Error('Select Bluesky or Mastodon.');
  const token = env.MASTODON_ACCESS_TOKEN || env.MASTODON_TOKEN;
  if (!token) throw new Error('Missing Mastodon access token.');
  const origin = mastodonOrigin(env);
  const auth = bearer(token);
  const account = await get(origin + '/api/v1/accounts/verify_credentials', { headers: auth });
  const expected = (env.MASTODON_HANDLE || 'novalitera').toLowerCase();
  if (!account.id || account.username?.toLowerCase() !== expected ||
      ![expected, `${expected}@${new URL(origin).hostname}`].includes(account.acct?.toLowerCase())) {
    throw new Error('Mastodon identity mismatch.');
  }
  return { origin, auth };
}
