import { createHash, randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { csvRows, platforms } from './model.mjs';
import { validDate } from '../src/markup.mjs';

export const emptyState = () => ({ version: 1, queue: {}, imports: {} });
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const fields = ['id', 'bookId', 'lang', 'platform', 'kind', 'format', 'scheduledFor', 'campaign', 'text', 'graphicText', 'source'];
export const approvedDigest = post => digest([...fields.map(key => post[key]),
  ...['template','hashtags','alt','textOnly','destination'].filter(key => post[key] !== undefined).map(key => [key, post[key]])]);

function stateFrom(json) {
  const state = JSON.parse(json);
  if (state.version !== 1 || !state.queue || !state.imports) throw new Error('Unsupported marketing state.');
  return state;
}

export function localStore(path = '.marketing/state.json') {
  const file = resolve(path);
  const lock = `${file}.lock`;
  const read = async () => {
    try { return stateFrom(await readFile(file, 'utf8')); }
    catch (error) { if (error.code === 'ENOENT') return emptyState(); throw error; }
  };
  return {
    read,
    async transaction(update) {
      await mkdir(dirname(file), { recursive: true, mode: 0o700 });
      const handle = await open(lock, 'wx', 0o600).catch(error => {
        if (error.code === 'EEXIST') throw new Error('The marketing queue is busy or locked.');
        throw error;
      });
      const temp = `${file}.${randomUUID()}.tmp`;
      try {
        const state = await read();
        const result = update(state);
        await writeFile(temp, JSON.stringify(state, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
        await rename(temp, file);
        return result;
      } finally {
        await rm(temp, { force: true });
        await handle.close();
        await rm(lock, { force: true });
      }
    },
  };
}

export class PrivateStateError extends Error {
  constructor(stage, status) {
    super(stage === 'privacy' ? 'State repository must be private.' : 'Private state request failed.');
    this.stage = stage;
    this.status = status;
  }
}

export async function privateGitHubStore({ repo, token, branch = 'main', fetcher = fetch }) {
  if (!/^[A-Za-z0-9][\w-]*\/[A-Za-z0-9][\w.-]*$/.test(repo ?? '') || !token) throw new PrivateStateError('configuration');
  const url = `https://api.github.com/repos/${repo}`;
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' };
  const request = async (stage, target, options = {}) => {
    try {
      const response = await fetcher(target, { headers, signal: AbortSignal.timeout(15000), redirect: 'error', ...options });
      if (!response.ok) throw new PrivateStateError(stage, response.status);
      return await response.json();
    } catch (error) {
      if (error instanceof PrivateStateError) throw error;
      throw new PrivateStateError(stage);
    }
  };
  const assertPrivate = async () => {
    const info = await request('repository', url);
    if (info.private !== true || info.visibility !== 'private') throw new PrivateStateError('privacy');
  };
  const read = async () => {
    await assertPrivate();
    const item = await request('queue-read', `${url}/contents/marketing-state.json?ref=${encodeURIComponent(branch)}`);
    try {
      if (item.type !== 'file' || item.encoding !== 'base64') throw new Error();
      return { sha: item.sha, state: stateFrom(Buffer.from(item.content, 'base64').toString('utf8')) };
    } catch {
      throw new PrivateStateError('queue-format');
    }
  };
  return {
    read: async () => (await read()).state,
    async transaction(update) {
      const { state, sha } = await read();
      const result = update(state);
      await assertPrivate();
      await request('queue-write', `${url}/contents/marketing-state.json`, { method: 'PUT', body: JSON.stringify({
        branch, sha, message: 'Update marketing queue state',
        content: Buffer.from(JSON.stringify(state) + '\n').toString('base64'),
      }) });
      return result;
    },
  };
}

export function enqueue(state, posts) {
  let added = 0;
  for (const post of posts) {
    if (Object.hasOwn(state.queue, post.id)) continue;
    state.queue[post.id] = { ...post, status: 'draft' };
    added++;
  }
  return added;
}

export function approve(state, id, now = new Date()) {
  const entry = findPost(state, id);
  if (entry.status !== 'draft') throw new Error('Only drafts can be approved.');
  entry.status = 'approved';
  entry.approvedAt = now.toISOString();
  entry.approvedDigest = approvedDigest(entry);
}

export function findPost(state, id) {
  if (!/^[a-f0-9]{32}$/.test(id ?? '') || !Object.hasOwn(state.queue, id)) throw new Error('Post not found.');
  return state.queue[id];
}

export const hasApproval = entry => Boolean(entry.approvedAt) && entry.approvedDigest === approvedDigest(entry);

export const hasDeliveryAuthorization = post => hasApproval(post) ||
  (Boolean(post.attemptedAt) && post.deliveryDigest === approvedDigest(post));

export function recordManual(state, id, publishedUrl, now = new Date()) {
  const entry = findPost(state, id);
  if (!['approved', 'needs-review', 'publishing'].includes(entry.status) || !hasDeliveryAuthorization(entry)) {
    throw new Error('Manual recording requires approval or a prior delivery attempt.');
  }
  const url = new URL(publishedUrl);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Use an HTTPS publication URL.');
  entry.status = 'published';
  entry.receipt = { publishedAt: now.toISOString(), url: url.href };
}

const columns = {
  traffic: { date: ['date'], platform: ['platform', 'utm_source'], visits: ['visits', 'sessions'], clicks: ['clicks'],
    impressions: ['impressions'], engagements: ['engagements', 'interactions'], reactions: ['reactions', 'likes'], shares: ['shares'] },
  search: { date: ['date','datum'], clicks: ['clicks','kliknutí','počet kliknutí'], impressions: ['impressions','zobrazení'] },
  sales: { date: ['date', 'transaction date', 'transaction_date'], book: ['book id', 'book_id', 'primary isbn', 'primary isbn or other id', 'isbn', 'product id'],
    units: ['units', 'quantity', 'qty'], amount: ['net revenue', 'net_revenue', 'publisher revenue'],
    currency: ['currency', 'currency code', 'currency of publisher revenue'] },
};

export function importStatistics(state, kind, source) {
  if (!Object.hasOwn(columns, kind)) throw new Error('Unknown statistics type.');
  const parsed = csvRows(source);
  if (!parsed.length || parsed.length > 20000) throw new Error('Import between 1 and 20,000 statistics rows.');
  const rows = parsed.map(raw => {
    const lower = Object.fromEntries(Object.entries(raw).map(([key, value]) => [key.toLowerCase(), value.trim()]));
    const row = Object.fromEntries(Object.entries(columns[kind]).map(([key, aliases]) =>
      [key, aliases.map(alias => lower[alias]).find(Boolean) || '']));
    if (!validDate(row.date)) throw new Error('Statistics require dates in YYYY-MM-DD format.');
    if (kind === 'sales') {
      if (!/^[\w-]{1,60}$/.test(row.book) || !/^-?\d{1,9}$/.test(row.units) ||
          (row.amount && !/^-?\d{1,12}(?:\.\d{1,6})?$/.test(row.amount)) ||
          (row.amount && !/^[A-Z]{3}$/.test(row.currency))) throw new Error('Invalid units, book ID, amount or currency.');
      if (!row.amount) row.currency = '';
    } else if (kind === 'search') {
      if (![row.clicks, row.impressions].every(value => /^\d{1,9}$/.test(value))) throw new Error('Invalid Search Console metrics.');
    } else {
      const metrics = ['visits', 'clicks', 'impressions', 'engagements', 'reactions', 'shares'].map(key => row[key]);
      if (!platforms.includes(row.platform) || !metrics.some(Boolean) ||
          metrics.some(value => value && !/^\d{1,9}$/.test(value))) throw new Error('Invalid traffic metrics or platform.');
    }
    return row;
  });
  const result = { kind, rows };
  const id = digest(result);
  if (Object.hasOwn(state.imports, id)) return 0;
  state.imports[id] = result;
  return rows.length;
}

export function overview(state) {
  const activity = {};
  const sales = {};
  const search = {};
  const byBook = Object.create(null);
  for (const { kind, rows } of Object.values(state.imports)) {
    for (const row of rows) {
      if (kind === 'traffic') {
        const channel = activity[row.platform] ??= {};
        for (const key of ['visits','clicks','impressions','engagements','reactions','shares']) {
          if (row[key] !== undefined && row[key] !== '') channel[key] = (channel[key] ?? 0) + Number(row[key]);
        }
      } else if (kind === 'search') {
        for (const key of ['clicks','impressions']) search[key] = (search[key] ?? 0) + Number(row[key]);
      } else if (kind === 'sales') {
        byBook[row.book] = (byBook[row.book] ?? 0) + Number(row.units);
        if (row.currency) sales[row.currency] = Math.round(((sales[row.currency] ?? 0) + Number(row.amount)) * 1e6) / 1e6;
      }
    }
  }
  return { activity, sales, byBook, search };
}
