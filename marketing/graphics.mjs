import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { coverPath } from '../src/books.mjs';
import { escape } from '../src/markup.mjs';
import { formats, material, root } from './model.mjs';

const ink = '#172C2E';
const gold = '#DAC49A';
const paper = '#F4F0E7';

async function text(text, { width, height, size, serif = false, color = ink, bold = false }, position) {
  const input = await sharp({ text: {
    text: `<span foreground="${color}"${bold ? ' weight="bold"' : ''}>${escape(text)}</span>`,
    font: `${serif ? 'DejaVu Serif' : 'DejaVu Sans'} ${size}`, width, rgba: true, wrap: 'word-char',
  } }).resize({ width, height, fit: 'inside', withoutEnlargement: true }).png().toBuffer();
  return { input, ...position };
}

export async function graphic(post, book, format = post.format) {
  if (!Object.hasOwn(formats, format)) throw new Error('Unsupported graphic format.');
  if (!book.coverSource) throw new Error('This book has no verified cover.');
  const [width, height] = formats[format];
  const square = format === 'square';
  const pad = 64;
  const coverWidth = square ? 365 : format === 'story' ? 485 : 395;
  const coverHeight = Math.round(coverWidth * 1.48);
  const coverX = square ? width - pad - coverWidth : Math.round((width - coverWidth) / 2);
  const coverY = square ? 270 : format === 'story' ? 210 : 160;
  const copyX = pad;
  const copyY = square ? 288 : coverY + coverHeight + 75;
  const copyWidth = square ? coverX - pad - 45 : width - 2 * pad;
  const info = material(post, book);
  const sourceText = post.kind === 'intro' ? book.title : post.text;
  const segments = [...new Intl.Segmenter(post.lang).segment(sourceText)];
  const short = segments.length > 150 ? segments.slice(0, 150).map(part => part.segment).join('').trimEnd() + '…' : sourceText;
  const display = post.graphicText || short;
  const palette = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <rect width="${width}" height="${height}" fill="${ink}"/>
    <rect x="28" y="28" width="${width - 56}" height="${height - 56}" fill="none" stroke="${gold}" stroke-opacity=".5" stroke-width="2"/>
    <path d="M64 128H${width - 64}" stroke="${gold}" stroke-opacity=".55"/>
    <path d="M64 ${height - 136}H${width - 64}" stroke="${gold}" stroke-opacity=".55"/>
    <rect x="${coverX - 18}" y="${coverY - 18}" width="${coverWidth + 36}" height="${coverHeight + 36}" fill="${paper}"/>
  </svg>`);
  const logo = await sharp(fileURLToPath(new URL('assets/logo.svg', root))).resize(55).png().toBuffer();
  const cover = await sharp(fileURLToPath(new URL(coverPath(book), root)))
    .resize(coverWidth, coverHeight, { fit: 'contain', background: paper }).png().toBuffer();
  const title = await text(display, { width: copyWidth, height: square ? 282 : 230, size: square ? 46 : 54, serif: true, color: paper }, { left: copyX, top: copyY });
  const titleHeight = (await sharp(title.input).metadata()).height;
  const layers = [
    { input: logo, left: pad, top: 53 },
    await text('NOVALITERA', { width: 440, height: 45, size: 31, serif: true, color: paper }, { left: 133, top: 63 }),
    { input: cover, left: coverX, top: coverY },
    await text(info.label.toLocaleUpperCase(post.lang), { width: copyWidth, height: 35, size: 19, bold: true, color: gold }, { left: copyX, top: copyY - 44 }),
    title,
  ];
  const byline = [display !== book.title ? book.title : '', book.authors?.join(', '), post.kind === 'excerpt' ? post.source : ''].filter(Boolean).join(' · ');
  if (byline) layers.push(await text(byline, { width: copyWidth, height: square ? 142 : 95, size: 22, color: gold },
    { left: copyX, top: copyY + titleHeight + 24 }));
  if (info.freeNote) layers.push(await text(info.freeNote, { width: width - 2 * pad, height: 28, size: 17, color: gold }, { left: pad, top: height - 108 }));
  layers.push(await text('Ideas without borders.', { width: width - 2 * pad, height: 33, size: 22, serif: true, color: paper },
    { left: pad, top: height - 71 }));
  return sharp(palette).composite(layers).png().toBuffer();
}

export async function socialImage(post, book) {
  const png = await graphic(post, book);
  return sharp(png).resize({ width: 950, height: 1300, fit: 'inside' }).jpeg({ quality: 80, mozjpeg: true }).toBuffer();
}

export function imageAlt(post, book) {
  return ['NOVALITERA', material(post, book).label, post.graphicText, book.title, book.authors?.join(', ')].filter(Boolean).join(' · ');
}
