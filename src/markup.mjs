const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escape = value => String(value).replace(/[&<>"']/g, char => entities[char]);
export const json = value => JSON.stringify(value).replaceAll('<', '\\u003c');

export function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

export const localPath = (lang, suffix = '') => (lang === 'en' ? '' : `${lang}/`) + suffix;
export const bookPath = (lang, id) => localPath(lang, `books/${id}/`);
export const journalPath = (lang, slug = '') => localPath(lang, slug ? `journal/${slug}/` : 'journal/');
export const fromRoot = path => '../'.repeat(path.split('/').filter(Boolean).length) || './';
