import { normalizePost } from './model.mjs';
import { approvedDigest, findPost, hasApproval } from './state.mjs';
import { socialAdapter } from './adapters.mjs';

const day = 24 * 60 * 60 * 1000;
const social = post => ['bluesky', 'mastodon'].includes(post.platform);

export function duePosts(state, catalog, now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  return Object.values(state.queue).filter(post => catalog.has(post.bookId) && social(post) &&
    post.status === 'approved' && hasApproval(post) && post.scheduledFor <= today)
    .sort((a, b) => Number(Boolean(catalog.get(b.bookId).details?.free)) -
      Number(Boolean(catalog.get(a.bookId).details?.free)) ||
      a.scheduledFor.localeCompare(b.scheduledFor) || a.id.localeCompare(b.id));
}

export async function publishNext({ store, catalog, live = false, now = new Date(), adapter = socialAdapter }) {
  const state = await store.read();
  const due = duePosts(state, catalog, now);
  if (!live) return { mode: 'dry-run', due: due.length };
  if (!due.length) return { mode: 'live', outcome: 'nothing-due' };
  const entry = due[0];
  const book = catalog.get(entry.bookId);
  const normalized = normalizePost(entry, catalog);
  if (approvedDigest(normalized) !== entry.approvedDigest) throw new Error('Post changed after approval.');
  const publish = adapter(entry, book);
  const reserved = await store.transaction(current => {
    const post = findPost(current, entry.id);
    const busy = Object.values(current.queue).some(other =>
      other.status === 'publishing' || (other.attemptedAt && now - Date.parse(other.attemptedAt) < day) ||
      (other.retryAt && now < Date.parse(other.retryAt)));
    if (busy || post.status !== 'approved' || post.approvedDigest !== entry.approvedDigest || !hasApproval(post)) return false;
    post.status = 'publishing';
    post.attemptedAt = now.toISOString();
    return true;
  });
  if (!reserved) return { mode: 'live', outcome: 'held' };

  let receipt;
  try {
    receipt = await publish();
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
    post.receipt = { ...receipt, publishedAt: new Date().toISOString() };
  });
  return { mode: 'live', outcome: 'published' };
}
