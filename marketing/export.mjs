import { material } from './model.mjs';

const markdown = text => text.replace(/[[\]\\`*_{}<>#+.!|~-]/g, '\\$&');
export function journalDraft(post, book) {
  const info = material(post, book);
  const metadata = { title: book.title, summary: post.text.replace(/\s+/gu, ' ').slice(0, 200),
    publishedOn: post.scheduledFor, status: 'draft', books: [book.id] };
  return `---\n${JSON.stringify(metadata, null, 2)}\n---\n\n${post.kind === 'slogan' ? '' : markdown(info.label) + ': '}${markdown(post.text)}\n\n${post.source ? markdown(post.source) + '\n\n' : ''}[NOVALITERA](${info.url}) · [Google Play Books](${book.url})\n`;
}
