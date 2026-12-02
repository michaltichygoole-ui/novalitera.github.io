import { automatedPlatforms, normalizePost } from './model.mjs';
import { approvedDigest, findPost, hasApproval } from './state.mjs';
import { recordKey, socialAdapter } from './adapters.mjs';

const day = 24 * 60 * 60 * 1000;
const pragueDay = date => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Prague' }).format(date);

function eligible(post, requireApproval) {
  const required = typeof requireApproval === 'function' ? requireApproval(post.platform) : requireApproval;
  return post.status === 'approved' ? hasApproval(post) :
    !required && post.status === 'draft' && !post.attemptedAt && !post.receipt;
}

export function duePosts(state, catalog, now = new Date(), { platform, id, requireApproval = true, channels = automatedPlatforms } = {}) {
  const today = pragueDay(now);
  const last = channel => Object.values(state.queue).filter(post => post.platform === channel && post.receipt?.publishedAt)
    .sort((a, b) => b.receipt.publishedAt.localeCompare(a.receipt.publishedAt))[0];
  const history = Object.fromEntries(channels.map(channel => [channel, last(channel)]));
  return Object.values(state.queue).filter(post => catalog.has(post.bookId) && channels.includes(post.platform) &&
    (!platform || post.platform === platform) && (!id || post.id === id) && eligible(post, requireApproval) && post.scheduledFor <= today)
    .sort((a, b) => Number(a.lang === history[a.platform]?.lang) - Number(b.lang === history[b.platform]?.lang) ||
      Number(a.template === history[a.platform]?.template && Boolean(history[a.platform])) -
      Number(b.template === history[b.platform]?.template && Boolean(history[b.platform])) || Number(Boolean(catalog.get(b.bookId).details?.free)) -
      Number(Boolean(catalog.get(a.bookId).details?.free)) ||
      a.scheduledFor.localeCompare(b.scheduledFor) || a.id.localeCompare(b.id));
}

export async function publishNext({ store, catalog, live = false, now = new Date(), adapter = socialAdapter, platform, id, requireApproval = true, channels, homepageNow = false, replaces }) {
  const state = await store.read();
  const due = duePosts(state, catalog, now, { platform, id, requireApproval, channels })
    .filter(post => !homepageNow || (platform && id && post.destination === 'homepage' && hasApproval(post)));
  if (!live) return { mode: 'dry-run', due: due.length };
  if (!due.length) return { mode: 'live', outcome: 'nothing-due' };
  const busy = (current, post) => Object.values(current.queue).some(other =>
    other.platform === post.platform && (other.status === 'publishing' ||
    (!other.receipt && other.attemptedAt && now - Date.parse(other.attemptedAt) < day) ||
    (other.receipt && !(id && other.receipt.withdrawnAt) &&
      (!homepageNow || (other.destination === 'homepage' && other.id !== replaces)) &&
      pragueDay(new Date(other.receipt.publishedAt)) === pragueDay(now)) ||
    (other.retryAt && now < Date.parse(other.retryAt))));
  const entry = due.find(post => !busy(state, post));
  if (!entry) return { mode: 'live', outcome: 'held' };
  const book = catalog.get(entry.bookId);
  const normalized = normalizePost(entry, catalog);
  const digest = approvedDigest(normalized);
  if (normalized.id !== entry.id || digest !== approvedDigest(entry)) throw new Error('Invalid publication content.');
  const publish = adapter(entry, book);
  const reservation = await store.transaction(current => {
    const post = findPost(current, entry.id);
    if (busy(current, post) || !eligible(post, requireApproval) || approvedDigest(post) !== digest) return false;
    if (post.status === 'draft') post.deliveryDigest = digest;
    post.status = 'publishing';
    post.attemptedAt = now.toISOString();
    if (post.platform === 'bluesky') post.recordKey = recordKey(post.id, post.attemptedAt);
    return { attemptedAt: post.attemptedAt, recordKey: post.recordKey };
  });
  if (!reservation) return { mode: 'live', outcome: 'held' };

  let receipt;
  try {
    receipt = await publish(reservation);
  } catch (error) {
    await store.transaction(current => {
      const post = findPost(current, entry.id);
      if (post.status !== 'publishing') throw new Error('Unexpected state while recording publication failure.');
      post.status = 'needs-review';
      post.error = Number.isInteger(error.status) ? `HTTP ${error.status}` : 'Publication outcome requires review.';
      if (Number.isFinite(error.retryAt) && Math.abs(error.retryAt) <= 8.64e15) post.retryAt = new Date(error.retryAt).toISOString();
    });
    return { mode: 'live', outcome: 'needs-review' };
  }
  await store.transaction(current => {
    const post = findPost(current, entry.id);
    if (post.status !== 'publishing') throw new Error('Unexpected state while recording publication.');
    post.status = 'published';
    post.receipt = { ...receipt, publishedAt: now.toISOString() };
  });
  return { mode: 'live', outcome: 'published' };
}
