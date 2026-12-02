import { readdir, readFile } from 'node:fs/promises';
import MarkdownIt from 'markdown-it';
import { escape, validDate } from './markup.mjs';

export function parseArticle(text, { lang, slug, bookIds }) {
  const match = text.match(/^---\r?\n([\s\S]+?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) throw new Error(`Missing JSON front matter: ${lang}/${slug}`);
  const { title, summary, publishedOn, status, books = [] } = JSON.parse(match[1]);
  const body = match[2].trim();
  if (![title, summary, body].every(value => typeof value === 'string' && value.trim()) ||
      !validDate(publishedOn) || !['published', 'draft'].includes(status) ||
      !Array.isArray(books) || !books.every(id => bookIds.has(id)) || new Set(books).size !== books.length) {
    throw new Error(`Invalid article metadata: ${lang}/${slug}`);
  }
  return { lang, slug, title, summary, publishedOn, status, books, body };
}

export async function readJournal(root, languages, bookIds) {
  const lists = await Promise.all(languages.map(async lang => {
    const dir = new URL(`${lang}/`, root);
    const files = await readdir(dir).catch(error => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
    const parsed = await Promise.all(files.filter(name => name.endsWith('.md')).map(async name => {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*\.md$/.test(name)) throw new Error(`Invalid journal filename: ${name}`);
      return parseArticle(await readFile(new URL(name, dir), 'utf8'), { lang, slug: name.slice(0, -3), bookIds });
    }));
    return parsed.filter(article => article.status === 'published')
      .sort((a, b) => b.publishedOn.localeCompare(a.publishedOn) || a.slug.localeCompare(b.slug));
  }));
  return lists.flat();
}

const markdown = new MarkdownIt({ html: false });
markdown.renderer.rules.image = (tokens, index, options, { base }) => {
  const token = tokens[index];
  const src = token.attrGet('src');
  if (!/^assets\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.(?:webp|png|jpe?g|gif|avif)$/i.test(src)) {
    throw new Error(`Journal images must use local assets: ${src}`);
  }
  const alt = token.children.map(child => child.content).join('');
  return `<img src="${escape(base + src)}" alt="${escape(alt)}" loading="lazy">`;
};
export const renderMarkdown = (body, base) => markdown.render(body, { base });
