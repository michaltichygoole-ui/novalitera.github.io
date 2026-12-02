import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { marketingCatalog, normalizePost, importPosts, material, root } from './model.mjs';
import { approve, enqueue, findPost, importStatistics, localStore, overview, recordManual } from './state.mjs';
import { graphic, imageAlt } from './graphics.mjs';
import { journalDraft } from './export.mjs';
import { channelRegistry, channelStatus, verifyChannel } from './channels.mjs';
import { checkCaption } from './adapters.mjs';

const ui = new URL('./ui/', import.meta.url);
const assets = new Map([
  ['/', [new URL('index.html', ui), 'text/html; charset=utf-8']],
  ['/admin.js', [new URL('admin.js', ui), 'text/javascript; charset=utf-8']],
  ['/admin.css', [new URL('admin.css', ui), 'text/css; charset=utf-8']],
  ['/logo.svg', [new URL('assets/logo.svg', root), 'image/svg+xml']],
  ['/serif.woff', [new URL('assets/fonts/serif.woff', root), 'font/woff']],
]);

async function readJson(request) {
  const buffers = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > 2_000_000) throw new Error('Request exceeds the 2 MB import limit.');
    buffers.push(chunk);
  }
  return JSON.parse(Buffer.concat(buffers).toString('utf8'));
}

export function createAdmin({ catalog, store }) {
  const checks = new Map();
  function output(response, status, type, content, filename) {
    response.writeHead(status, { 'Content-Type': type,
      ...(filename && { 'Content-Disposition': `attachment; filename="${filename}"` }) });
    response.end(content);
  }
  const json = (response, data, status = 200) =>
    output(response, status, 'application/json; charset=utf-8', JSON.stringify(data));

  const server = createServer(async (request, response) => {
    const address = `127.0.0.1:${server.address().port}`;
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    if (request.headers.host !== address || (request.headers.origin && request.headers.origin !== `http://${address}`)) {
      return json(response, { error: 'Local requests only.' }, 403);
    }
    try {
      const url = new URL(request.url, `http://${address}`);
      const path = url.pathname;
      if (request.method === 'GET' && assets.has(path)) {
        const [file, type] = assets.get(path);
        return output(response, 200, type, await readFile(file));
      }
      if (!path.startsWith('/api/') || request.headers['x-novalitera-admin'] !== '1') {
        return json(response, { error: 'Route not found.' }, 404);
      }
      if (request.method === 'GET' && path === '/api/overview') {
        const state = await store.read();
        const statistics = overview(state);
        return json(response, { books: [...catalog.values()].map(({ id, title, language, details }) =>
          ({ id, title, language, free: Boolean(details?.free) })),
          queue: Object.values(state.queue).map(post => ({ ...post, caption: material(post, catalog.get(post.bookId)).text })),
          statistics, channels: channelStatus(state, statistics, process.env, checks) });
      }
      if (request.method === 'GET' && path === '/api/statistics') {
        const state = await store.read();
        const report = overview(state);
        const publications = Object.values(state.queue).filter(post => post.receipt).map(post =>
          ({ id: post.id, platform: post.platform, lang: post.lang, ...post.receipt }));
        if (url.searchParams.get('format') === 'csv') {
          const quote = value => '"' + String(value ?? '').replaceAll('"', '""') + '"';
          const rows = [
            ...Object.entries(report.activity).flatMap(([key, stats]) => Object.entries(stats).map(([metric, value]) => ['traffic', key, metric, value])),
            ...Object.entries(report.search).map(([key, count]) => ['search-console', 'google', key, count]),
            ...Object.entries(report.byBook).map(([key, units]) => ['sales', key, 'units', units]),
            ...Object.entries(report.sales).map(([key, amount]) => ['sales', key, 'net revenue', amount]),
            ...publications.map(post => ['publication', post.id, post.platform, post.publishedAt, post.url]),
          ];
          return output(response, 200, 'text/csv; charset=utf-8', 'kind,key,metric,value,url\n' +
            rows.map(row => row.map(quote).join(',')).join('\n'), 'novalitera-statistics.csv');
        }
        return output(response, 200, 'application/json; charset=utf-8', JSON.stringify({ ...report, publications }, null, 2), 'novalitera-statistics.json');
      }
      if (request.method === 'GET' && path === '/api/export') {
        const post = findPost(await store.read(), url.searchParams.get('id'));
        const book = catalog.get(post.bookId);
        const type = url.searchParams.get('type');
        if (type === 'png') {
          const format = url.searchParams.get('format') || post.format;
          return output(response, 200, 'image/png', await graphic(post, book, format), `novalitera-${post.id}-${format}.png`);
        }
        if (type === 'caption') {
          const info = material(post, book);
          const content = [info.text, 'ALT', imageAlt(post, book), 'BOOK', info.bookUrl, 'SERIES', info.seriesUrl].join('\n\n');
          return output(response, 200, 'text/plain; charset=utf-8', content, `novalitera-${post.id}.txt`);
        }
        if (type === 'journal') return output(response, 200, 'text/markdown; charset=utf-8',
          journalDraft(post, book), `novalitera-${post.id}.md`);
      }
      if (request.method !== 'POST') return json(response, { error: 'Route not found.' }, 404);
      if (request.headers['content-type'] !== 'application/json') return json(response, { error: 'JSON required.' }, 415);
      const body = await readJson(request);
      switch (path) {
        case '/api/draft':
          return json(response, { added: await store.transaction(state => enqueue(state, [normalizePost(body, catalog)])) });
        case '/api/import': {
          if (!['csv', 'json'].includes(body.type)) throw new Error('Choose a CSV or JSON import.');
          const posts = importPosts(body.payload, body.type, catalog);
          return json(response, { added: await store.transaction(state => enqueue(state, posts)) });
        }
        case '/api/edit':
          await store.transaction(state => {
            const post = findPost(state, body.id);
            if (post.status !== 'draft') throw new Error('Return the post to draft before editing.');
            const updated = normalizePost({ ...post, text: body.text, scheduledFor: body.scheduledFor }, catalog);
            if (updated.id !== post.id && Object.hasOwn(state.queue, updated.id)) throw new Error('Duplicate post.');
            delete state.queue[post.id];
            enqueue(state, [updated]);
          });
          return json(response, { ok: true });
        case '/api/verify': {
          if (!Object.hasOwn(channelRegistry, body.platform) || !channelRegistry[body.platform].secret) {
            throw new Error('Tento kanál používá export.');
          }
          try {
            checks.set(body.platform, { status: 'verified', ...await verifyChannel(body.platform) });
          } catch {
            checks.set(body.platform, { status: 'failed' });
            throw new Error('Ověření selhalo. Zkontroluj místní konfiguraci.');
          }
          return json(response, { ok: true });
        }
        case '/api/approve-batch':
          if (!Array.isArray(body.ids) || !body.ids.length || body.ids.length > 200 ||
              new Set(body.ids).size !== body.ids.length) throw new Error('Vyber 1–200 různých konceptů.');
          await store.transaction(state => {
            for (const id of body.ids) {
              const post = findPost(state, id);
              if (['bluesky', 'mastodon'].includes(post.platform)) checkCaption(post, catalog.get(post.bookId));
              approve(state, id);
            }
          });
          return json(response, { ok: true });
        case '/api/approve':
          await store.transaction(state => {
            const post = findPost(state, body.id);
            if (['bluesky', 'mastodon'].includes(post.platform)) checkCaption(post, catalog.get(post.bookId));
            approve(state, body.id);
          });
          return json(response, { ok: true });
        case '/api/discard':
          await store.transaction(state => {
            if (findPost(state, body.id).status !== 'draft') throw new Error('Only drafts can be discarded.');
            delete state.queue[body.id];
          });
          return json(response, { ok: true });
        case '/api/cancel':
          await store.transaction(state => {
            const post = findPost(state, body.id);
            if (post.status !== 'approved') throw new Error('Only approved posts can be returned to draft.');
            post.status = 'draft';
            delete post.approvedAt;
            delete post.approvedDigest;
          });
          return json(response, { ok: true });
        case '/api/reconcile':
          await store.transaction(state => {
            const post = findPost(state, body.id);
            if (!['needs-review', 'publishing'].includes(post.status)) throw new Error('Only uncertain publications can be closed.');
            post.status = 'closed';
          });
          return json(response, { ok: true });
        case '/api/record':
          await store.transaction(state => recordManual(state, body.id, body.url));
          return json(response, { ok: true });
        case '/api/stats':
          return json(response, { added: await store.transaction(state => importStatistics(state, body.kind, body.payload)) });
        default:
          return json(response, { error: 'Route not found.' }, 404);
      }
    } catch (error) {
      if (!response.headersSent) json(response, { error: error.message }, 400);
      else response.end();
    }
  });
  return server;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const port = Number(process.env.MARKETING_PORT || 4177);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid admin port.');
  const server = createAdmin({ catalog: await marketingCatalog(), store: localStore(process.env.MARKETING_STATE) });
  server.listen(port, '127.0.0.1', () => console.log(`NOVALITERA Marketing Engine — http://127.0.0.1:${port}`));
}
