import { readFile } from 'node:fs/promises';
import { marketingCatalog, normalizePost } from './model.mjs';
import { hasApproval, hasDeliveryAuthorization } from './state.mjs';

export function validateState(state, catalog) {
  const object = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  if (!object(state) || state.version !== 1 || !object(state.queue) || !object(state.imports)) {
    throw new Error('Unsupported marketing state.');
  }
  const statuses = new Set(['draft', 'approved', 'publishing', 'published', 'closed', 'needs-review']);
  for (const [id, post] of Object.entries(state.queue)) {
    if (!object(post) || post.id !== id || !statuses.has(post.status) ||
        normalizePost(post, catalog).id !== id || (post.status === 'approved' && !hasApproval(post)) ||
        (!['draft', 'approved'].includes(post.status) && !hasDeliveryAuthorization(post))) {
      throw new Error('Invalid entry in the marketing queue.');
    }
    if (post.status === 'published') {
      const url = new URL(post.receipt?.url);
      if (url.protocol !== 'https:' || url.username || url.password || !Number.isFinite(Date.parse(post.receipt.publishedAt))) {
        throw new Error('Invalid publication receipt.');
      }
    }
  }
  return Object.keys(state.queue).length;
}

if (process.argv[1]?.endsWith('/validate-state.mjs')) {
  try {
    const raw = await readFile(process.argv[2] || '/dev/stdin', 'utf8');
    console.log(validateState(JSON.parse(raw), await marketingCatalog()));
  } catch {
    console.error('marketing-state.json není kompatibilní s Marketing Engine. Původní stav byl zachován.');
    process.exitCode = 1;
  }
}
