import { connect } from './connection.mjs';
import { connectMeta, metaPlatforms } from './meta.mjs';
import { connectExtra, extraPlatforms } from './extra-channels.mjs';

const social = (label, capabilities, account, secret, options = {}) => ({ label, capabilities, account, secret, ...options });
const manual = (label, capabilities = []) => ({ label, capabilities: ['export', ...capabilities] });
export const channelRegistry = {
  bluesky: social('Bluesky', ['text', 'image', 'alt', 'links', 'hashtags', 'language'], 'BLUESKY_HANDLE', 'BLUESKY_APP_PASSWORD',
    { defaultAccount: 'novalitera.bsky.social', legacy: true }),
  mastodon: social('Mastodon', ['text', 'image', 'alt', 'links', 'hashtags', 'language'], 'MASTODON_HANDLE', 'MASTODON_ACCESS_TOKEN',
    { defaultAccount: 'novalitera@mastodon.social', legacy: true }),
  facebook: social('Facebook', ['text', 'image', 'alt', 'links', 'hashtags'], 'META_PAGE_ID', 'META_PAGE_ACCESS_TOKEN'),
  instagram: social('Instagram', ['image', 'alt', 'hashtags'], 'INSTAGRAM_USERNAME', 'META_PAGE_ACCESS_TOKEN'),
  threads: social('Threads', ['text', 'links'], 'THREADS_USERNAME', 'THREADS_ACCESS_TOKEN'),
  telegram: social('Telegram', ['text', 'image', 'links', 'hashtags'], 'TELEGRAM_CHANNEL', 'TELEGRAM_BOT_TOKEN'),
  tumblr: social('Tumblr', ['text', 'links', 'hashtags'], 'TUMBLR_BLOG', 'TUMBLR_ACCESS_TOKEN'),
  pinterest: manual('Pinterest', ['image', 'links']),
  reddit: manual('Reddit', ['text', 'links']),
  linkedin: manual('LinkedIn', ['text', 'image', 'links']),
  youtube: manual('YouTube', ['video-metadata']),
  tiktok: manual('TikTok', ['image', 'video-metadata']),
  x: manual('X', ['text', 'image', 'links']),
  journal: manual('Novalitera Journal', ['markdown', 'rss']),
};

export const flagName = platform => `MARKETING_${platform.toUpperCase()}_ENABLED`;
export const isEnabled = (platform, env) => {
  const channel = channelRegistry[platform];
  return Boolean(channel?.secret && (channel.legacy ? env[flagName(platform)] !== 'false' : env[flagName(platform)] === 'true'));
};

export async function verifyChannel(platform, env = process.env, fetcher = fetch) {
  if (extraPlatforms.includes(platform)) {
    const { account } = await connectExtra(platform, env, fetcher);
    return { account };
  }
  if (metaPlatforms.includes(platform)) {
    const { account, tokenExpiresAt, permissions } = await connectMeta(platform, env, fetcher);
    return { account, tokenExpiresAt, permissions };
  }
  await connect(platform, env, fetcher);
  return { account: env[channelRegistry[platform].account] || channelRegistry[platform].defaultAccount };
}

export function channelStatus(state, statistics, env, checks) {
  return Object.entries(channelRegistry).map(([platform, channel]) => {
    const rows = Object.values(state.queue).filter(post => post.platform === platform);
    const latest = rows.filter(post => post.receipt?.publishedAt).map(post => post.receipt.publishedAt).sort().at(-1);
    const error = rows.filter(post => post.error).sort((a,b) => (b.attemptedAt ?? '').localeCompare(a.attemptedAt ?? ''))[0]?.error;
    return {
      platform, label: channel.label, capabilities: channel.capabilities,
      account: env[channel.account] || channel.defaultAccount,
      configured: Boolean(channel.secret && (env[channel.secret] || (platform === 'mastodon' && env.MASTODON_TOKEN)) &&
        (env[channel.account] || channel.defaultAccount) && (platform !== 'instagram' || env.META_PAGE_ID)),
      authentication: checks.get(platform)?.status ?? 'unknown',
      tokenExpiresAt: checks.get(platform)?.tokenExpiresAt,
      automation: Boolean(env.MARKETING_ENABLED === 'true' && isEnabled(platform, env)),
      available: Boolean(channel.secret), lastPublishedAt: latest, lastError: error,
      planned: rows.filter(post => ['approved','draft'].includes(post.status)).length,
      metrics: statistics.activity[platform] ?? {},
    };
  });
}
