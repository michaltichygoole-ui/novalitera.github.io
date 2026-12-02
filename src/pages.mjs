import { card, cover, formatDate, isFree } from './books.mjs';
import { facets } from './filters.mjs';
import { genreLabel } from './genres.mjs';
import { icon } from './icons.mjs';
import { renderMarkdown } from './journal.mjs';
import { bookPath, escape, journalPath, localPath } from './markup.mjs';

export const journalName = 'Novalitera Journal';

export function home({ lang, t, base, books, articles }) {
  const local = books.filter(book => book.language === lang);
  const picks = local.filter(book => [1, 3, 5].includes(book.position)).slice(0, 3);
  const free = local.filter(isFree);
  const latest = local.filter(book => book.details?.publishedOn).sort((a, b) =>
    b.details.publishedOn.localeCompare(a.details.publishedOn) || (b.position ?? 0) - (a.position ?? 0)).slice(0, 3);
  const catalogHref = base + localPath(lang, 'catalog/');
  const section = (id, heading, intro, items) => items.length ? `
    <section class="shelf" id="${id}" aria-labelledby="${id}-heading">
      <div class="container">
        <div class="section-top"><div><h2 id="${id}-heading">${heading}</h2><p class="section-intro">${intro}</p></div>
        <a class="text-link section-link" href="${catalogHref}">${t.browse}${icon('arrow')}</a></div>
        <div class="shop-grid home-grid">${items.map(book => card(book, lang, t, base)).join('')}</div>
      </div>
    </section>` : '';

  return `<section class="hero" aria-labelledby="hero-heading">
    <img class="hero-photo" src="${base}assets/book-hero.webp" alt="" width="1450" height="967" fetchpriority="high">
    <div class="container hero-inner">
      <p class="eyebrow">${t.heroLabel}</p>
      <h1 id="hero-heading">${t.hero1}<br><em>${t.hero2}</em></h1>
      <p class="hero-intro">${t.intro}</p>
      <a class="button" href="${catalogHref}">${t.browse}${icon('arrow')}</a>
    </div>
  </section>
  ${section('catalog', t.featured, t.featuredIntro, picks)}
  ${free.length ? `<section class="free-shelf" id="free" aria-labelledby="free-heading">
    <div class="container free-inner">
      <div class="free-copy">
        <h2 id="free-heading">${t.free}</h2>
        <p>${t.freeIntro}</p>
        <p class="market-note">${t.freeMarket.replace('{date}', formatDate(free[0].details.free.checkedOn, lang))}</p>
      </div>
      <div class="free-books">${free.slice(0, 3).map(book => `<div class="free-feature">
        <a class="free-cover" href="${base}${bookPath(lang, book.id)}" tabindex="-1" aria-hidden="true">${cover(book, base)}</a>
        <div><h3 lang="${escape(book.language)}"><a href="${base}${bookPath(lang, book.id)}">${escape(book.title)}</a></h3>
        <a class="button" href="${escape(book.url)}">${t.readFree}${icon('external')}</a></div>
      </div>`).join('')}</div>
    </div>
  </section>` : ''}
  ${section('latest', t.latest, t.latestIntro, latest)}
  <section class="editions" id="editions" aria-labelledby="editions-heading">
    <div class="container">
      <div class="center-heading"><h2 id="editions-heading">${t.discover}</h2><p>${t.editionIntro}</p></div>
      <div class="edition-grid">${t.editionCards.map(({ name, description }) =>
        `<article class="edition"><span class="edition-icon">${icon(name.toLowerCase())}</span><h3 lang="en">${name}</h3><p>${description}</p></article>`).join('')}</div>
    </div>
  </section>
  <section class="about" id="about" aria-labelledby="about-heading">
    <div class="container about-inner">
      <h2 id="about-heading">${t.philosophy}</h2><p>${t.philosophyCopy}</p>
    </div>
  </section>
  <section class="journal-panel" aria-labelledby="home-journal-heading">
    <div class="container journal-panel-inner">
      <div><h2 id="home-journal-heading">${journalName}</h2><p>${t.journalIntro}</p></div>
      <div>${articles.length ? articleLinks(articles.slice(0, 2), base) : `<p>${t.journalEmpty}</p>`}
      <a class="text-link" href="${base}${journalPath(lang)}">${t.journalOpen}${icon('arrow')}</a></div>
    </div>
  </section>`;
}

export function catalogPage({ lang, t, base, books, groups }) {
  const languageNames = new Intl.DisplayNames([lang], { type: 'language' });
  const facetsOptions = {
    language: [...books.flatMap(book => book.language ?? []), lang],
    genre: books.flatMap(book => book.genres ?? []),
    author: books.flatMap(book => book.authors ?? []),
  };
  const labels = { language: code => languageNames.of(code), genre: genre => genreLabel(lang, genre), author: name => name };
  const controls = facets.map(key => {
    const options = [...new Set(facetsOptions[key])].map(value => [value, labels[key](value)])
      .sort((a, b) => a[1].localeCompare(b[1], lang));
    return `<label>${t[key]}<select name="${key}"><option value="">${t.all}</option>${options.map(
      ([value, label]) => `<option value="${escape(value)}"${key === 'language' && value === lang ? ' selected' : ''}>${escape(label)}</option>`).join('')}</select></label>`;
  }).join('');
  return `<div class="container catalog-page">
    <div class="page-heading"><h1>${t.catalog}</h1><p>${t.catalogLead}</p></div>
    <form class="filters" id="catalog-filters" hidden>${controls}<button type="reset">${t.reset}</button></form>
    <p id="result-count" class="result-count" role="status" data-label="${escape(t.results)}"></p>
    <p id="no-results" hidden>${t.noResults}</p>
    ${groups.filter(({ books }) => books.length).map(({ series, books }) => `
      <section class="series-shelf" data-series${books.some(book => book.language === lang) ? '' : ' hidden'} aria-labelledby="series-${series.id}">
        <div class="section-top series-top">
          <div><p class="eyebrow">${t.series}${series.language ? ' · ' + escape(languageNames.of(series.language)) : ''}</p>
          <h2 id="series-${series.id}" lang="${escape(series.language ?? lang)}">${escape(series.title ?? series.id)}</h2></div>
          <a class="text-link" href="${escape(series.url)}">${t.seriesStore}${icon('external')}</a>
        </div>
        <div class="shop-grid">${books.map(book => card(book, lang, t, base, true)).join('')}</div>
      </section>`).join('')}
    <button class="button show-more" id="show-more" type="button" hidden>${t.more}${icon('chevron')}</button>
  </div>`;
}

export function bookPage({ lang, t, base, book, series, articles }) {
  const language = book.language ?? lang;
  const display = new Intl.DisplayNames([lang], { type: 'language' });
  const date = book.details?.publishedOn;
  const free = isFree(book);
  return `<div class="container detail-page">
    <a class="back-link text-link" href="${base}${localPath(lang, 'catalog/')}#series-${series.id}">← ${t.catalogBack}</a>
    <div class="detail-grid">
      <div class="detail-cover">${cover(book, base, true)}</div>
      <div class="detail-copy">
        <p class="eyebrow" lang="${escape(series.language ?? language)}">${escape(series.title ?? series.id)}</p>
        <h1 lang="${escape(language)}">${escape(book.title)}</h1>
        ${book.authors ? `<p class="detail-author">${escape(book.authors.join(', '))}</p>` : ''}
        <dl class="book-facts">
          ${book.language ? `<div><dt>${t.bookLanguage}</dt><dd>${escape(display.of(book.language))}</dd></div>` : ''}
          ${date ? `<div><dt>${t.releaseDate}</dt><dd><time datetime="${date}">${formatDate(date, lang)}</time></dd></div>` : ''}
          ${book.genres ? `<div><dt>${t.genre}</dt><dd>${book.genres.map(genre => escape(genreLabel(lang, genre))).join(' · ')}</dd></div>` : ''}
        </dl>
        <div id="read">
          <a class="button" href="${escape(book.url)}">${free ? t.readFree : t.distributor}${icon('external')}</a>
          ${free ? `<p class="market-note">${t.freeMarket.replace('{date}', formatDate(book.details.free.checkedOn, lang))}</p>` : ''}
        </div>
      </div>
    </div>
    ${book.details ? `<section class="reading-column annotation"><h2>${t.annotation}</h2>
      <div lang="${escape(language)}">${book.details.description.split(/\n+/).map(paragraph => `<p>${escape(paragraph)}</p>`).join('')}</div>
      <a class="source" href="${escape(book.url)}">${t.source}</a>
    </section>` : ''}
    ${articles.length ? `<section class="reading-column annotation"><h2>${t.journalRelated}</h2>${articleLinks(articles, base)}</section>` : ''}
  </div>`;
}

export function articleLinks(articles, base) {
  return `<ul class="article-list">${articles.map(article =>
    `<li><time datetime="${article.publishedOn}">${formatDate(article.publishedOn, article.lang)}</time>
    <a href="${base}${journalPath(article.lang, article.slug)}">${escape(article.title)}</a>
    <p>${escape(article.summary)}</p></li>`).join('')}</ul>`;
}

export function journalHome({ lang, t, base, articles }) {
  return `<div class="container journal-page">
    <div class="page-heading"><h1>${journalName}</h1><p>${t.journalIntro}</p></div>
    <div class="journal-body">
      ${articles.length ? articleLinks(articles, base) : `<p>${t.journalEmpty}</p>`}
      <a class="text-link" href="${base}${journalPath(lang)}rss.xml">${t.rss}${icon('external')}</a>
    </div>
  </div>`;
}

export function journalArticle({ lang, t, base, article, books }) {
  return `<article class="container article-page">
    <a class="text-link back-link" href="${base}${journalPath(lang)}">← ${t.journalBack}</a>
    <header class="page-heading reading-column">
      <time datetime="${article.publishedOn}">${formatDate(article.publishedOn, lang)}</time>
      <h1>${escape(article.title)}</h1><p>${escape(article.summary)}</p>
    </header>
    <div class="reading-column markdown">${renderMarkdown(article.body, base)}</div>
    ${books.length ? `<section class="shelf"><h2>${t.journalRelated}</h2><div class="shop-grid home-grid">${books.map(book => card(book, lang, t, base)).join('')}</div></section>` : ''}
  </article>`;
}

export function collectionSchema({ title, description, lang, url, books, absolute }) {
  return {
    '@type': 'CollectionPage', name: title, description, url, inLanguage: lang,
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: books.map((book, index) => ({
        '@type': 'ListItem', position: index + 1,
        item: { '@type': 'Book', name: book.title, url: absolute(bookPath(lang, book.id)), inLanguage: book.language },
      })),
    },
  };
}
