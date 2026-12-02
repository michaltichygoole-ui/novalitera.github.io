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
  const controls = node('div', undefined, 'actions');
  if (post.status === 'draft') {
    controls.append(action('Schválit', () => update('approve', { id: post.id }, 'Příspěvek je schválený.')),
      action('Zahodit koncept', () => update('discard', { id: post.id }, 'Koncept byl odstraněn.')));
  }
  if (post.status === 'approved') controls.append(action('Vrátit do konceptů', () => update('cancel', { id: post.id }, 'Vráceno do konceptů.')));
  controls.append(action('Text TXT', () => download(post.id, 'caption')),
    action('PNG 1080 × 1080', () => download(post.id, 'png', 'square')),
    action('PNG 1000 × 1500', () => download(post.id, 'png', 'portrait')),
    action('PNG 1080 × 1920', () => download(post.id, 'png', 'story')));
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
  const { activity, sales, byBook } = data.statistics;
  document.querySelector('#report').replaceChildren(
    reportGroup('Návštěvnost', activity, (key, value) => `${key} · ${value.visits} návštěv, ${value.clicks} kliknutí, ${value.impressions} zobrazení, ${value.engagements} interakcí`),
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

draft.elements.scheduledFor.value = new Date().toISOString().slice(0, 10);
handle('draft', values => update('draft', values, result => result.added ? 'Koncept byl uložen.' : 'Stejný příspěvek už v kalendáři existuje.'));
handle('import', async ({ file }) => update('import', { payload: await file.text(), type: file.name.toLowerCase().endsWith('.csv') ? 'csv' : 'json' },
  result => `Importováno konceptů: ${result.added}.`));
handle('stats', async ({ kind, file }) => update('stats', { kind, payload: await file.text() }, result => `Importováno řádků: ${result.added}.`));
perform(refresh);
