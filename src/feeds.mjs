import { escape, journalPath } from './markup.mjs';

const xml = value => escape(String(value).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, ''));
const header = '<?xml version="1.0" encoding="UTF-8"?>';

export function rss({ lang, title, description, articles, absolute }) {
  const index = absolute(journalPath(lang));
  return `${header}
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>${xml(title)}</title>
<link>${xml(index)}</link>
<description>${xml(description)}</description>
<language>${lang}</language>
<atom:link href="${xml(index + 'rss.xml')}" rel="self" type="application/rss+xml"/>
${articles.map(article => {
  const url = xml(absolute(journalPath(lang, article.slug)));
  return `<item><title>${xml(article.title)}</title><link>${url}</link><guid>${url}</guid><description>${xml(article.summary)}</description><pubDate>${new Date(article.publishedOn).toUTCString()}</pubDate></item>`;
}).join('\n')}
</channel></rss>
`;
}

export function sitemap(routes, absolute) {
  const localized = (code, href) => `<xhtml:link rel="alternate" hreflang="${code}" href="${xml(absolute(href))}"/>`;
  return `${header}
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${[...routes].sort((a, b) => a.path.localeCompare(b.path)).map(({ path, alternates }) =>
  `  <url><loc>${xml(absolute(path))}</loc>${Object.entries(alternates).map(([code, href]) => localized(code, href)).join('')}${alternates.en !== undefined ? localized('x-default', alternates.en) : ''}</url>`).join('\n')}
</urlset>
`;
}
