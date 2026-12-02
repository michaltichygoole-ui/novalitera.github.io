import { createHash } from 'node:crypto';
import { readBooks } from '../src/books.mjs';
import { locales } from '../src/locales.mjs';
import { bookPath, validDate } from '../src/markup.mjs';

export const root = new URL('../', import.meta.url);
export const languages = Object.keys(locales);
export const platforms = ['bluesky', 'mastodon', 'pinterest', 'instagram', 'facebook', 'threads', 'tumblr',
  'telegram', 'reddit', 'linkedin', 'youtube', 'x', 'tiktok', 'journal'];
export const automatedPlatforms = ['bluesky', 'mastodon', 'facebook', 'instagram', 'threads', 'tumblr', 'telegram'];
export const kinds = ['slogan', 'excerpt', 'annotation', 'intro'];
export const formats = { square: [1080, 1080], portrait: [1000, 1500], story: [1080, 1920], landscape: [1200, 630], feed: [1080, 1350] };
const defaultSite = 'https://michaltichygoole-ui.github.io/novalitera.github.io/';
const defaultCampaign = 'novalitera-books';

export async function marketingCatalog(siteUrl = process.env.SITE_URL || defaultSite) {
  const site = new URL(siteUrl);
  if (site.protocol !== 'https:' || site.search || site.hash || site.username || site.password) {
    throw new Error('Provide an HTTPS SITE_URL without credentials, query or fragment.');
  }
  if (!site.pathname.endsWith('/')) site.pathname += '/';
  const { books, series } = await readBooks(root);
  const bySeries = new Map(series.map(entry => [entry.id, entry]));
  return new Map(books.sort((a, b) => Number(Boolean(b.details?.free)) - Number(Boolean(a.details?.free)))
    .map(book => [book.id, { ...book, series: bySeries.get(book.seriesId),
      site: site.href, pages: Object.fromEntries(languages.map(lang => [lang, new URL(bookPath(lang, book.id), site).href])) }]));
}

export function trackingLink(url, source, campaign, id = '') {
  const destination = new URL(url);
  destination.searchParams.set('utm_source', source);
  destination.searchParams.set('utm_medium', source === 'journal' ? 'editorial' : 'organic_social');
  destination.searchParams.set('utm_campaign', campaign);
  if (id) destination.searchParams.set('utm_content', id);
  return destination.href;
}

function clean(value, max) {
  if (typeof value !== 'string' || value.length > max || /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(value)) {
    throw new Error('Invalid text or length.');
  }
  return value.trim().normalize('NFC');
}

export function normalizePost(input, catalog) {
  const { bookId, lang, platform, kind, format = 'square', scheduledFor } = input;
  const { destination } = input;
  if (destination !== undefined && destination !== 'homepage') throw new Error('Invalid marketing destination.');
  const template = input.template || 'classic';
  const hashtags = Array.isArray(input.hashtags) ? input.hashtags : (input.hashtags || '').split(/\s+/).filter(Boolean);
  const alt = clean(input.alt || '', 1000);
  if (!['classic','daily','discover','free','lines','journal'].includes(template) || hashtags.length > 5 ||
      new Set(hashtags).size !== hashtags.length || !hashtags.every(tag => /^#[\p{L}\p{M}\p{N}_]{1,35}$/u.test(tag))) throw new Error('Invalid template or hashtags.');
  if (!catalog.has(bookId) || !languages.includes(lang) || !platforms.includes(platform) ||
      !kinds.includes(kind) || !Object.hasOwn(formats, format) || !validDate(scheduledFor)) {
    throw new Error('Invalid book, language, channel, content type, format or schedule (YYYY-MM-DD, Europe/Prague).');
  }
  const book = catalog.get(bookId);
  const campaign = clean(input.campaign || defaultCampaign, 60);
  if (!/^[a-z0-9][a-z0-9-]*$/.test(campaign)) throw new Error('Use a lowercase, hyphenated campaign identifier.');
  const source = clean(input.source || '', 240);
  if (kind === 'excerpt' && !source) throw new Error('A sourced excerpt needs a page or source reference.');
  const caption = clean(input.text || '', 2500);
  if (kind === 'annotation' && !caption && book.language !== lang) {
    throw new Error('Supply an annotation in the selected language.');
  }
  const body = caption || (kind === 'annotation' ? book.details?.description : kind === 'intro' ? book.title : '');
  if (!body) throw new Error('Provide the promotional text.');
  const graphicText = clean(input.graphicText || '', 280);
  if (kind === 'excerpt' && graphicText && !body.includes(graphicText)) throw new Error('Excerpt artwork must use text from the sourced excerpt.');
  const normalized = body.toLocaleLowerCase(lang).replace(/\s+/gu, ' ');
  const id = createHash('sha256').update(JSON.stringify([platform, lang, bookId, normalized, ...(destination ? [destination] : [])])).digest('hex').slice(0, 32);
  return { id, bookId, lang, platform, kind, format, scheduledFor, campaign, text: body, graphicText, source, ...(destination && { destination }), ...(input.template && { template }), ...(hashtags.length && { hashtags }), ...(alt && { alt }), ...((input.textOnly === true || input.textOnly === 'true') && { textOnly: true }) };
}

const labels = {
  en: ['Promotional slogan', 'Excerpt', 'Annotation', 'Book introduction', 'Read for free in the US at verification'],
  cs: ['Propagační slogan', 'Ukázka', 'Anotace', 'Představení knihy', 'Při ověření zdarma v USA'],
  es: ['Eslogan promocional', 'Extracto', 'Sinopsis', 'Presentación del libro', 'Gratis en EE. UU. al verificar'],
  fr: ['Slogan promotionnel', 'Extrait', 'Présentation', 'Découvrir le livre', 'Gratuit aux États-Unis lors de la vérification'],
  ru: ['Рекламный слоган', 'Отрывок', 'Аннотация', 'О книге', 'Бесплатно в США на момент проверки'],
};

export function publisherArtwork(format) {
  const name = format === 'landscape' ? 'landscape' : format === 'square' ? 'square' : 'feed';
  return `assets/marketing/publisher-${name}.jpg`;
}

export function material(post, book) {
  const copy = labels[post.lang];
  const label = copy[kinds.indexOf(post.kind)];
  const url = post.destination === 'homepage' ? book.site : trackingLink(book.pages[post.lang], post.platform, post.campaign, post.id);
  const text = [
    ['intro', 'slogan'].includes(post.kind) ? post.text : `${label}: ${post.text}`,
    post.kind === 'excerpt' ? post.source : '',
    post.hashtags?.join(' '),
    url,
  ].filter(Boolean).join('\n\n');
  return {
    label, url, text, bookUrl: book.url, seriesUrl: book.series.url,
    freeNote: book.details?.free ? `${copy[4]} · ${book.details.free.checkedOn}` : '',
  };
}

export function csvRows(source) {
  const cleanSource = source.replace(/^\uFEFF/, '');
  const header = cleanSource.split(/\r?\n/, 1)[0];
  const delimiter = header.includes('\t') ? '\t' : header.includes(';') && !header.includes(',') ? ';' : ',';
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  let closed = false;
  for (let i = 0; i < cleanSource.length; i++) {
    const character = cleanSource[i];
    if (quoted) {
      if (character !== '"') field += character;
      else if (cleanSource[i + 1] === '"') { field += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (character === delimiter) {
      row.push(field); field = ''; closed = false;
    } else if (character === '\n' || character === '\r') {
      if (character === '\r' && cleanSource[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = ''; closed = false;
    } else if (character === '"' && !field && !closed) {
      quoted = true;
    } else {
      if (closed || character === '"') throw new Error('Malformed CSV field.');
      field += character;
    }
  }
  if (quoted) throw new Error('Unclosed CSV field.');
  if (field || row.length || closed) rows.push([...row, field]);
  const columns = rows.shift()?.map(value => value.trim()) ?? [];
  if (!columns.length || columns.some(value => !value) || new Set(columns).size !== columns.length) {
    throw new Error('CSV needs distinct, nonempty headers.');
  }
  return rows.filter(values => values.some(value => value !== '')).map(values => {
    if (values.length !== columns.length) throw new Error('Inconsistent CSV row width.');
    return Object.fromEntries(columns.map((name, i) => [name, values[i]]));
  });
}

export function importPosts(payload, type, catalog) {
  const rows = type === 'csv' ? csvRows(payload) : JSON.parse(payload);
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > 200) throw new Error('Import between 1 and 200 rows.');
  return rows.map(row => normalizePost(row, catalog));
}
