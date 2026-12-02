const headers = { 'X-Novalitera-Admin': '1' };
const status = document.querySelector('#status');
const draft = document.querySelector('#draft');
const stateNames = { draft: 'Koncept', approved: 'Schváleno', publishing: 'Odesílání', published: 'Publikováno', closed: 'Uzavřeno bez publikace', 'needs-review': 'Vyžaduje kontrolu' };
const action = (label, run) => {
  const button = node('button', label);
  button.type = 'button';
  button.addEventListener('click', () => perform(run));
  return button;
};

function node(tag, content, className) {
  const element = document.createElement(tag);
  if (content !== undefined) element.textContent = content;
  if (className) element.className = className;
  return element;
}

async function request(path, body) {
  return fetch(path, body === undefined ? { headers } : { method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(async response => {
    if (!response.ok) throw new Error((await response.json()).error);
    return response;
  });
}

async function perform(run) {
  delete status.dataset.error;
  status.textContent = '';
  try {
    const message = await run();
    status.textContent = message || '';
  } catch (error) {
    status.dataset.error = '';
    status.textContent = error.message;
  }
}

async function download(id, type, format = '') {
  const query = new URLSearchParams({ id, type, format });
  const result = await request('/api/export?' + query);
  const object = URL.createObjectURL(await result.blob());
  const link = node('a');
  link.href = object;
  link.download = result.headers.get('Content-Disposition').match(/filename="([^"]+)"/)[1];
  link.click();
  setTimeout(() => URL.revokeObjectURL(object), 1000);
  return 'Materiál je připraven ke stažení.';
}

async function update(path, data, message) {
  const result = await (await request('/api/' + path, data)).json();
  await refresh();
  return typeof message === 'function' ? message(result) : message;
}

function entry(post, book) {
  const item = node('article', undefined, 'entry');
  item.append(node('h3', book.title), node('p', `${post.scheduledFor} · ${post.lang.toUpperCase()} · ${post.platform} · ${stateNames[post.status] ?? post.status}`, 'meta'));
  const details = node('details');
  details.append(node('summary', 'Zobrazit text příspěvku'), node('p', post.caption, 'caption'));
  item.append(details);
  if (post.status === 'draft') {
    const label = node('label');
    const select = node('input');
    select.type = 'checkbox';
    select.value = post.id;
    select.className = 'batch-selection';
    label.append(select, ' Vybrat ke schválení');
    item.append(label);
  }
  const preview = node('img');
  preview.alt = post.alt || book.title;
  preview.className = 'art-preview';
  item.append(action('Náhled grafiky', async () => {
    const response = await request('/api/export?' + new URLSearchParams({ id: post.id, type: 'png' }));
    if (preview.src) URL.revokeObjectURL(preview.src);
    preview.src = URL.createObjectURL(await response.blob());
    return 'Náhled je připraven.';
  }), preview);
  if (post.status === 'draft') {
    const edit = node('details');
    const text = node('textarea');
    text.value = post.text;
    text.setAttribute('aria-label', 'Text příspěvku');
    const date = node('input');
    date.type = 'date';
    date.value = post.scheduledFor;
    date.setAttribute('aria-label', 'Termín publikace');
    edit.append(node('summary', 'Upravit koncept'), text, date, action('Uložit změny', () =>
      update('edit', { id: post.id, text: text.value, scheduledFor: date.value }, 'Koncept byl upraven.')));
    item.append(edit);
  }
  const controls = node('div', undefined, 'actions');
  if (post.status === 'draft') {
    controls.append(action('Schválit', () => update('approve', { id: post.id }, 'Příspěvek je schválený.')),
      action('Zahodit koncept', () => update('discard', { id: post.id }, 'Koncept byl odstraněn.')));
  }
  if (post.status === 'approved') controls.append(action('Vrátit do konceptů', () => update('cancel', { id: post.id }, 'Vráceno do konceptů.')));
  controls.append(action('Text TXT', () => download(post.id, 'caption')),
    action('PNG 1080 × 1080', () => download(post.id, 'png', 'square')),
    action('PNG 1000 × 1500', () => download(post.id, 'png', 'portrait')),
    action('PNG 1080 × 1920', () => download(post.id, 'png', 'story')),
    action('PNG 1200 × 630', () => download(post.id, 'png', 'landscape')),
    action('PNG 1080 × 1350', () => download(post.id, 'png', 'feed')));
  if (post.platform === 'journal') controls.append(action('Koncept Markdown', () => download(post.id, 'journal')));
  if (['approved', 'needs-review', 'publishing'].includes(post.status)) {
    const label = node('label', 'Adresa zveřejněného příspěvku');
    const input = node('input');
    input.type = 'url';
    label.append(input);
    controls.append(label, action('Zapsat publikaci', () => update('record', { id: post.id, url: input.value }, 'Publikace byla zaznamenána.')));
  }
  if (['needs-review', 'publishing'].includes(post.status)) controls.append(action('Potvrdit, že příspěvek nevznikl', () =>
    update('reconcile', { id: post.id }, 'Položka byla uzavřena a nebude se odesílat znovu.')));
  if (post.receipt) {
    const url = node('a', 'Zveřejněný příspěvek');
    url.href = post.receipt.url;
    url.rel = 'noreferrer';
    const itemReceipt = node('p', new Date(post.receipt.publishedAt).toLocaleString('cs') + ' · ', 'receipt');
    itemReceipt.append(url);
    item.append(itemReceipt);
  }
  if (post.error) item.append(node('p', post.error, 'meta'));
  item.append(controls);
  return item;
}

function reportGroup(title, data, format) {
  const panel = node('div');
  panel.append(node('h3', title));
  const rows = Object.entries(data);
  if (!rows.length) panel.append(node('p', 'Zatím bez dat.'));
  for (const [key, value] of rows) panel.append(node('p', format(key, value)));
  return panel;
}

async function refresh() {
  const data = await (await request('/api/overview')).json();
  const books = new Map(data.books.map(book => [book.id, book]));
  const select = draft.elements.bookId;
  const previous = select.value;
  select.replaceChildren(...data.books.map(book => {
    const option = node('option', `${book.free ? 'Zdarma v USA · ' : ''}${book.language.toUpperCase()} · ${book.title}`);
    option.value = book.id;
    return option;
  }));
  if (books.has(previous)) select.value = previous;
  else select.value = data.books.find(book => book.language === draft.elements.lang.value)?.id ?? data.books[0]?.id ?? '';
  const queue = [...data.queue].sort((a, b) => a.scheduledFor.localeCompare(b.scheduledFor));
  document.querySelector('#entries').replaceChildren(...(queue.length ? queue.map(post => entry(post, books.get(post.bookId))) : [node('p', 'V kalendáři zatím nejsou žádné příspěvky.')]));
  document.querySelector('#channel-cards').replaceChildren(...data.channels.map(channel => {
    const panel = node('div');
    const auth = { verified:'ověřeno', failed:'selhalo', unknown:'neověřeno' };
    panel.append(node('h3', channel.label),
      node('p', channel.available
        ? `${channel.configured ? 'Místní údaje připravené' : 'Místní údaje chybějí'} · ${auth[channel.authentication]}`
        : 'Ruční export'),
      node('p', `Automatizace: ${channel.automation ? 'zapnutá' : 'vypnutá'} · Ve frontě: ${channel.planned}`),
      node('p', channel.capabilities.map(key => capabilityLabels[key] ?? key).join(', ')));
    if (channel.account) panel.append(node('p', channel.account));
    if (channel.lastPublishedAt) panel.append(node('p', 'Poslední publikace: ' + new Date(channel.lastPublishedAt).toLocaleString('cs')));
    if (channel.lastError) panel.append(node('p', channel.lastError));
    if (channel.tokenExpiresAt) panel.append(node('p', 'Platnost tokenu do: ' + new Date(channel.tokenExpiresAt).toLocaleDateString('cs')));
    if (Object.keys(channel.metrics).length) panel.append(node('p', metricText(channel.metrics)));
    if (channel.configured) panel.append(action('Ověřit účet', async () => {
      try { await request('/api/verify', { platform: channel.platform }); }
      finally { await refresh(); }
      return 'Identita účtu ověřena.';
    }));
    return panel;
  }));
  const { activity, sales, byBook, search } = data.statistics;
  document.querySelector('#report').replaceChildren(
    reportGroup('Návštěvnost', activity, (key, value) => `${key} · ${metricText(value)}`),
    reportGroup('Search Console', search, (key, value) => `${metricLabels[key]}: ${value}`),
    reportGroup('Příjmy', sales, (key, value) => `${value} ${key}`),
    reportGroup('Prodeje podle knih', byBook, (key, value) => `${books.get(key)?.title ?? key} · ${value} ks`),
  );
}

function handle(id, callback) {
  document.querySelector('#' + id).addEventListener('submit', event => {
    event.preventDefault();
    const form = event.target;
    return perform(async () => callback(Object.fromEntries(new FormData(form))));
  });
}

const formatForChannel = { instagram:'feed', pinterest:'portrait', tiktok:'story',
  facebook:'landscape', linkedin:'landscape', youtube:'landscape', x:'landscape' };
draft.elements.platform.addEventListener('change', () => {
  draft.elements.format.value = formatForChannel[draft.elements.platform.value] || 'square';
});
draft.elements.scheduledFor.value = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Prague' }).format(new Date());
const capabilityLabels = { text:'Text', image:'Obrázky', alt:'Alternativní text', links:'Odkazy', hashtags:'Hashtagy', language:'Jazyk',
  export:'Export', 'video-metadata':'Podklady pro video', markdown:'Markdown', rss:'RSS' };
const metricLabels = { visits:'návštěvy', clicks:'kliknutí', impressions:'zobrazení',
  engagements:'interakce', reactions:'reakce', shares:'sdílení' };
const metricText = metrics => Object.entries(metrics).map(([key,value]) => `${metricLabels[key]}: ${value}`).join(', ');
document.querySelector('#batch-actions').append(action('Schválit vybrané koncepty', () => {
  const ids = [...document.querySelectorAll('.batch-selection:checked')].map(input => input.value);
  return update('approve-batch', { ids }, `Schváleno: ${ids.length}.`);
}));
for (const format of ['csv', 'json']) document.querySelector('#statistics-exports').append(
  action('Export ' + format.toUpperCase(), async () => {
    const response = await request('/api/statistics?format=' + format);
    const object = URL.createObjectURL(await response.blob());
    const link = node('a');
    link.href = object;
    link.download = 'novalitera-statistics.' + format;
    link.click();
    setTimeout(() => URL.revokeObjectURL(object), 1000);
  }));
handle('draft', values => update('draft', values, result => result.added ? 'Koncept byl uložen.' : 'Stejný příspěvek už v kalendáři existuje.'));
handle('import', async ({ file }) => update('import', { payload: await file.text(), type: file.name.toLowerCase().endsWith('.csv') ? 'csv' : 'json' },
  result => `Importováno konceptů: ${result.added}.`));
handle('stats', async ({ kind, file }) => update('stats', { kind, payload: await file.text() }, result => `Importováno řádků: ${result.added}.`));
perform(refresh);
