import { writeFile } from 'node:fs/promises';
import { escape } from './markup.mjs';

const messages = {
  en: ['This page has moved.', 'Continue to NOVALITERA'],
  cs: ['Tato stránka se přestěhovala.', 'Přejít na NOVALITERA'],
  es: ['Esta página se ha trasladado.', 'Continuar a NOVALITERA'],
  fr: ['Cette page a déménagé.', 'Continuer vers NOVALITERA'],
  ru: ['Эта страница переехала.', 'Перейти на NOVALITERA'],
};

export async function writeLegacyRedirects({ output, site, target, routes }) {
  const destination = new URL(target);
  if (destination.protocol !== 'https:' || destination.pathname !== '/' ||
      destination.search || destination.hash || destination.username || destination.password ||
      destination.origin === site.origin || destination.port) {
    throw new Error('LEGACY_REDIRECT_TARGET must be a different HTTPS site root.');
  }
  for (const { path, lang } of routes) {
    const url = escape(new URL(path, destination).href);
    const [title, link] = messages[lang];
    await writeFile(new URL(path + 'index.html', output), `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} — NOVALITERA</title>
<link rel="canonical" href="${url}">
<meta name="robots" content="noindex,follow">
<noscript><meta http-equiv="refresh" content="0;url=${url}"></noscript>
</head>
<body>
<main><h1>${title}</h1><p><a id="destination" href="${url}">${link}</a></p></main>
<script>
  const link = document.getElementById('destination');
  link.href += location.search + location.hash;
  location.replace(link.href);
</script>
</body>
</html>
`);
  }
}
