import { access, cp, mkdir, writeFile } from 'node:fs/promises';
import { locales, languages } from './locales.mjs';
import { readCatalog } from './catalog.mjs';
import { genreLabel } from './genres.mjs';
import { facets } from './filters.mjs';
import { icon } from './icons.mjs';
import { marketingFeed } from './marketing.mjs';

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
const site = new URL(process.env.SITE_URL || 'https://michaltichygoole-ui.github.io/novalitera.github.io/');
if (site.protocol !== 'https:' || site.search || site.hash || site.username || site.password) {
  throw new Error('SITE_URL must be an HTTPS base URL');
}
if (!site.pathname.endsWith('/')) site.pathname += '/';

const chars = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = value => String(value).replace(/[&<>"']/g, char => chars[char]);
const json = value => JSON.stringify(value).replaceAll('<', '\\u003c');
const path = lang => lang === 'en' ? './' : `./${lang}/`;
const canonical = lang => new URL(path(lang), site).href;

const { books, series } = await readCatalog();
await Promise.all(books.filter(book => book.coverSource).map(book =>
  access(new URL(`assets/covers/${book.id}.webp`, root))));

function brand(base) {
  return `<a class="brand" href="${base}"><img src="${base}assets/logo.svg" width="38" height="38" alt=""><span>NOVALITERA</span></a>`;
}

function orderByLocale(items, lang) {
  return [...items].sort((a, b) => Number(b.language === lang) - Number(a.language === lang));
}

function render(lang, t) {
  const base = lang === 'en' ? './' : '../';
  const url = canonical(lang);
  const title = `NOVALITERA — ${t.hero1} ${t.hero2}`;
  const localizedNames = new Intl.DisplayNames([lang], { type: 'language' });
  const localeTags = { en: 'en_US', cs: 'cs_CZ', es: 'es_ES', fr: 'fr_FR', ru: 'ru_RU' };
  const nav = `<a href="#editions">${t.editions}</a><a href="#catalog">${t.catalog}</a><a href="#about">${t.about}</a>`;
  const alternates = Object.keys(locales).map(code =>
    `<link rel="alternate" hreflang="${code}" href="${escape(canonical(code))}">`).join('\n');
  const links = Object.entries(languages).map(([code, name]) =>
    `<li><a href="${base}${path(code).slice(2)}" lang="${code}" hreflang="${code}"${lang === code ? ' aria-current="page"' : ''}>${name}</a></li>`).join('');

  const data = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Organization', '@id': `${site.href}#publisher`, name: 'NOVALITERA', url: site.href, slogan: 'Ideas without borders.', logo: new URL('assets/logo.svg', site).href },
      { '@type': 'WebSite', '@id': `${site.href}#website`, url: site.href, name: 'NOVALITERA', inLanguage: Object.keys(locales), publisher: { '@id': `${site.href}#publisher` } },
      { '@type': 'CollectionPage', url, name: title, description: t.intro, inLanguage: lang, isPartOf: { '@id': `${site.href}#website` }, mainEntity: {
        '@type': 'ItemList',
        itemListElement: orderByLocale(books, lang).map((book, i) => ({
          '@type': 'ListItem', position: i + 1, item: {
            '@type': 'Book', name: book.title, url: book.url, inLanguage: book.language, genre: book.genres,
            author: book.authors?.map(name => ({ '@type': 'Person', name })),
            isPartOf: { '@type': 'BookSeries', name: series.find(entry => entry.id === book.seriesId).title,
              url: series.find(entry => entry.id === book.seriesId).url },
          },
        })),
      } },
    ],
  };

  const values = {
    language: books.flatMap(book => book.language ?? []),
    genre: books.flatMap(book => book.genres ?? []),
    author: books.flatMap(book => book.authors ?? []),
  };
  const format = {
    language: code => localizedNames.of(code),
    genre: value => genreLabel(lang, value),
    author: value => value,
  };
  const controls = facets.map(key => {
    const options = [...new Set(values[key])].map(value => [value, format[key](value)])
      .sort((a, b) => a[1].localeCompare(b[1], lang));
    return `<label>${t[key]}<select name="${key}"${options.length ? '' : ' disabled'}><option value="">${t.all}</option>${options.map(
      ([value, label]) => `<option value="${escape(value)}">${escape(label)}</option>`).join('')}</select></label>`;
  }).join('');

  const cards = orderByLocale(books, lang).map(book => {
    const filterData = { language: book.language, genres: book.genres, authors: book.authors };
    return `<article class="book" data-book="${escape(json(filterData))}">
      <div class="book-cover">${book.coverSource ? `<img src="${base}assets/covers/${book.id}.webp" width="320" height="480" loading="lazy" decoding="async" alt="">` : icon('fiction')}</div>
      <div class="book-copy">
        <p class="book-meta">${[book.language && localizedNames.of(book.language), book.genres?.[0] && genreLabel(lang, book.genres[0])].filter(Boolean).map(escape).join(' · ')}</p>
        <h3 lang="${escape(book.language || lang)}">${escape(book.title)}</h3>
        ${book.authors ? `<p class="author">${book.authors.map(escape).join(', ')}</p>` : ''}
        <a class="book-link" href="${escape(book.url)}" aria-label="${escape(`${t.store} — ${book.title}`)}">${t.store}${icon('external')}</a>
      </div>
    </article>`;
  }).join('');

  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="#172C2E">
<title>${escape(title)}</title>
<meta name="description" content="${escape(t.intro)}">
<link rel="canonical" href="${escape(url)}">
${alternates}
<link rel="alternate" hreflang="x-default" href="${escape(canonical('en'))}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="NOVALITERA">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(t.intro)}">
<meta property="og:url" content="${escape(url)}">
<meta property="og:locale" content="${localeTags[lang]}">
${Object.entries(localeTags).filter(([code]) => code !== lang).map(([, tag]) => `<meta property="og:locale:alternate" content="${tag}">`).join('\n')}
<meta property="og:image" content="${escape(new URL('assets/social.jpg', site).href)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${base}assets/logo.svg" type="image/svg+xml">
<link rel="preload" href="${base}assets/fonts/serif.woff" as="font" type="font/woff" crossorigin>
<link rel="stylesheet" href="${base}assets/site.css">
<script type="application/ld+json">${json(data)}</script>
<script type="module" src="${base}assets/filters.mjs"></script>
</head>
<body>
<a class="skip" href="#main">${t.skip}</a>
<header class="site-header">
  <div class="container header-inner">
    ${brand(base)}
    <nav class="navigation" aria-label="NOVALITERA">${nav}</nav>
    <details class="locale">
      <summary aria-label="${t.language}">${icon('globe')} <span>${lang.toUpperCase()}</span>${icon('chevron')}</summary>
      <ul>${links}</ul>
    </details>
  </div>
</header>
<main id="main">
  <section class="hero" aria-labelledby="hero-heading">
    <img class="hero-photo" src="${base}assets/book-hero.webp" alt="" width="1450" height="967" fetchpriority="high">
    <div class="container hero-inner">
      <p class="eyebrow">${t.heroLabel}</p>
      <h1 id="hero-heading">${t.hero1}<br><em>${t.hero2}</em></h1>
      <p class="hero-intro">${t.intro}</p>
      <a class="button" href="#catalog">${t.browse}${icon('arrow')}</a>
    </div>
  </section>
  <section class="editions" id="editions" aria-labelledby="editions-heading">
    <div class="container">
      <div class="center-heading"><p class="eyebrow">${t.editions}</p><h2 id="editions-heading">${t.discover}</h2><p>${t.editionIntro}</p></div>
      <div class="edition-grid">${t.editionCards.map(({ name, description }) =>
        `<article class="edition"><span class="edition-icon">${icon(name.toLowerCase())}</span><h3>${name}</h3><p>${description}</p></article>`).join('')}</div>
    </div>
  </section>
  <section class="catalog" id="catalog" aria-labelledby="catalog-heading">
    <div class="container">
      <h2 id="catalog-heading">${t.catalog}</h2>
      <p class="section-intro">${t.catalogIntro}</p>
      <form class="filters" id="catalog-filters">${controls}<button type="reset">${t.reset}</button></form>
      <p id="result-count" class="result-count" role="status" data-label="${escape(t.results)}"></p>
      <p id="no-results" hidden>${t.noResults}</p>
      <div class="books">${cards}</div>
      <div class="series" id="series">
        <h3>${t.series}</h3>
        ${series.some(item => !item.title) ? `<p>${t.pendingNote}</p>` : ''}
        <ul>${orderByLocale(series, lang).map(item =>
          `<li><a href="${escape(item.url)}"${item.language ? ` lang="${escape(item.language)}"` : ''}>${escape(item.title ?? item.id)}${icon('external')}</a></li>`).join('')}</ul>
      </div>
    </div>
  </section>
  <section class="about" id="about" aria-labelledby="about-heading">
    <div class="container about-inner">
      <h2 id="about-heading">${t.about}</h2><p>${t.aboutIntro}</p>
    </div>
  </section>
</main>
<footer class="site-footer">
  <div class="container footer-inner">
    <div>${brand(base)}<p>${t.footer}</p></div>
    <details class="privacy"><summary>${t.privacy}</summary><p>${t.privacyText}</p></details>
  </div>
</footer>
</body>
</html>
`;
}

await mkdir(dist, { recursive: true });
await Promise.all([
  cp(new URL('assets/', root), new URL('assets/', dist), { recursive: true }),
  ...Object.entries(locales).map(async ([lang, t]) => {
    const dir = new URL(path(lang), dist);
    await mkdir(dir, { recursive: true });
    await writeFile(new URL('index.html', dir), render(lang, t));
  }),
  writeFile(new URL('.nojekyll', dist), ''),
  writeFile(new URL('catalog.json', dist), JSON.stringify(marketingFeed({ site: site.href, languages: Object.keys(locales), series, books }), null, 2) + '\n'),
  writeFile(new URL('robots.txt', dist), `User-agent: *\nAllow: /\nSitemap: ${new URL('sitemap.xml', site).href}\n`),
  writeFile(new URL('sitemap.xml', dist), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${Object.keys(locales).map(lang => `  <url><loc>${escape(canonical(lang))}</loc>${Object.keys(locales).map(code => `<xhtml:link rel="alternate" hreflang="${code}" href="${escape(canonical(code))}"/>`).join('')}<xhtml:link rel="alternate" hreflang="x-default" href="${escape(canonical('en'))}"/></url>`).join('\n')}
</urlset>\n`),
]);
await cp(new URL('./filters.mjs', import.meta.url), new URL('assets/filters.mjs', dist));
console.log(`Built ${Object.keys(locales).length} languages, ${series.length} series, ${books.length} verified books.`);
