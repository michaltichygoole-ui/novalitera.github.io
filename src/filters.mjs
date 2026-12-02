export const facets = ['language', 'genre', 'author'];

export function matches(book, selection) {
  return (!selection.language || book.language === selection.language) &&
    (!selection.genre || book.genres?.includes(selection.genre)) &&
    (!selection.author || book.authors?.includes(selection.author));
}

if (typeof document !== 'undefined') {
  const form = document.querySelector('#catalog-filters');
  const cards = [...document.querySelectorAll('[data-book]')];
  const series = document.querySelector('#series');
  const empty = document.querySelector('#no-results');
  const status = document.querySelector('#result-count');
  const entries = cards.map(card => [card, JSON.parse(card.dataset.book)]);
  function update() {
    const selection = Object.fromEntries(new FormData(form));
    const active = facets.some(key => selection[key]);
    let count = 0;
    for (const [card, book] of entries) {
      card.hidden = !matches(book, selection);
      if (!card.hidden) count++;
    }
    series.hidden = active;
    empty.hidden = !active || count > 0;
    status.textContent = cards.length ? `${status.dataset.label} — ${count}` : '';
  }
  form.addEventListener('change', update);
  form.addEventListener('reset', () => queueMicrotask(update));
  update();
}
