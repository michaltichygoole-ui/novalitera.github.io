export const facets = ['language', 'genre', 'author'];

export function matches(book, selection) {
  return (!selection.language || book.language === selection.language) &&
    (!selection.genre || book.genres?.includes(selection.genre)) &&
    (!selection.author || book.authors?.includes(selection.author));
}

if (typeof document !== 'undefined') {
  const form = document.querySelector('#catalog-filters');
  const groups = [...document.querySelectorAll('[data-series]')].map(section => ({
    section,
    entries: [...section.querySelectorAll('[data-book]')].map(card => [card, JSON.parse(card.dataset.book)]),
  }));
  const empty = document.querySelector('#no-results');
  const status = document.querySelector('#result-count');
  const more = document.querySelector('#show-more');
  const pageSize = 24;
  let limit = pageSize;

  function update() {
    const selection = Object.fromEntries(new FormData(form));
    let count = 0;
    for (const { section, entries } of groups) {
      let visible = false;
      for (const [card, book] of entries) {
        const match = matches(book, selection);
        if (match) count++;
        card.hidden = !match || count > limit;
        if (!card.hidden) visible = true;
      }
      section.hidden = !visible;
    }
    empty.hidden = count > 0;
    more.hidden = count <= limit;
    status.textContent = `${status.dataset.label} — ${count}`;
  }

  function reset() {
    limit = pageSize;
    update();
  }

  form.addEventListener('change', reset);
  form.addEventListener('reset', () => queueMicrotask(reset));
  form.addEventListener('submit', event => event.preventDefault());
  more.addEventListener('click', () => {
    const previous = [...document.querySelectorAll('[data-book]:not([hidden])')].at(-1);
    limit += pageSize;
    update();
    const visible = [...document.querySelectorAll('[data-book]:not([hidden])')];
    visible[visible.indexOf(previous) + 1]?.querySelector('h3 a')?.focus();
  });
  const anchor = document.getElementById(location.hash.slice(1));
  const target = groups.find(group => group.section.contains(anchor));
  if (target) {
    if (target.section.hidden) form.elements.language.value = '';
    // A detail-page backlink must reach its series even beyond the first batch.
    const selection = Object.fromEntries(new FormData(form));
    const preceding = groups.slice(0, groups.indexOf(target)).flatMap(group => group.entries);
    limit = Math.max(limit, preceding.filter(([, book]) => matches(book, selection)).length + pageSize);
    requestAnimationFrame(() => anchor.scrollIntoView());
  }
  form.hidden = false;
  update();
}
