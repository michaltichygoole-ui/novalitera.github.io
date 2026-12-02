import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { coverPath } from '../src/books.mjs';
import { escape } from '../src/markup.mjs';
import { formats, material, publisherArtwork, root } from './model.mjs';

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
  if (post.destination === 'homepage') {
    const [width, height] = formats[format];
    return sharp(fileURLToPath(new URL(publisherArtwork(format), root)))
      .resize(width, height, { fit: 'contain', background: ink }).png().toBuffer();
  }
  if (!book.coverSource) throw new Error('This book has no verified cover.');
  const [width, height] = formats[format];
  const landscape = format === 'landscape';
  const square = format === 'square' || landscape;
  const styles = {
    classic: [ink, paper, gold], daily: [ink, gold, paper], discover: [paper, ink, '#67573b'],
    free: [gold, ink, '#364e4f'], lines: ['#203b3d', paper, gold], journal: ['#e9dfcd', ink, '#67573b'],
  };
  const template = post.template || 'classic';
  const [background, foreground, accent] = styles[template];
  const mirrored = square && ['discover', 'journal'].includes(template);
  const pad = 64;
  const coverWidth = landscape ? 210 : square ? 365 : format === 'story' ? 485 : 395;
  const coverHeight = Math.round(coverWidth * 1.48);
  const coverX = mirrored ? pad : square ? width - pad - coverWidth : Math.round((width - coverWidth) / 2);
  const coverY = landscape ? 161 : square ? 270 : format === 'story' ? 210 : 160;
  const copyX = mirrored ? pad + coverWidth + 45 : pad;
  const slogan = post.kind === 'slogan';
  const copyY = (landscape ? 191 : square ? 288 : coverY + coverHeight + 75) - (slogan ? 20 : 0);
  const copyWidth = square ? width - coverWidth - 2 * pad - 45 : width - 2 * pad;
  const info = material(post, book);
  const sourceText = post.kind === 'intro' ? book.title : post.text;
  const segments = [...new Intl.Segmenter(post.lang).segment(sourceText)];
  const short = segments.length > 150 ? segments.slice(0, 150).map(part => part.segment).join('').trimEnd() + '…' : sourceText;
  const display = post.graphicText || short;
  const ornament = {
    classic: '',
    daily: `<path d="M32 132V${height - 140}" stroke="${accent}" stroke-width="8"/>`,
    discover: `<rect x="${coverX - 25}" y="${coverY - 25}" width="${coverWidth + 50}" height="${coverHeight + 50}" fill="none" stroke="${accent}"/>`,
    free: `<circle cx="${width / 2}" cy="${coverY + coverHeight / 2}" r="${coverWidth / 2 + 40}" fill="${accent}" opacity=".17"/>`,
    lines: `<path d="M64 145H${width - 64} M64 ${height - 150}H${width - 64}" stroke="${accent}" opacity=".42"/>`,
    journal: `<path d="M40 43H${width - 40}" stroke="${accent}" stroke-width="3"/>`,
  };
  const palette = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <rect width="${width}" height="${height}" fill="${background}"/>
    <rect x="28" y="28" width="${width - 56}" height="${height - 56}" fill="none" stroke="${accent}" stroke-opacity=".5" stroke-width="2"/>
    <path d="M64 128H${width - 64}" stroke="${accent}" stroke-opacity=".55"/>
    <path d="M64 ${height - 136}H${width - 64}" stroke="${accent}" stroke-opacity=".55"/>
    ${ornament[template]}
    <rect x="${coverX - 18}" y="${coverY - 18}" width="${coverWidth + 36}" height="${coverHeight + 36}" fill="${paper}"/>
  </svg>`);
  const logo = await sharp(fileURLToPath(new URL('assets/logo.svg', root))).resize(55).png().toBuffer();
  const cover = await sharp(fileURLToPath(new URL(coverPath(book), root)))
    .resize(coverWidth, coverHeight, { fit: 'contain', background: paper }).png().toBuffer();
  const title = await text(display, { width: copyWidth, height: landscape ? 135 : square ? 282 : 230, size: (square ? 46 : 54) + (slogan ? 4 : 0), serif: true, color: foreground }, { left: copyX, top: copyY });
  const titleHeight = (await sharp(title.input).metadata()).height;
  const layers = [
    { input: logo, left: pad, top: 53 },
    await text('NOVALITERA', { width: 440, height: 45, size: 31, serif: true, color: foreground }, { left: 133, top: 63 }),
    { input: cover, left: coverX, top: coverY },
    title,
  ];
  if (!slogan) layers.push(await text(info.label.toLocaleUpperCase(post.lang), { width: copyWidth, height: 35, size: 19, bold: true, color: accent }, { left: copyX, top: copyY - 44 }));
  const byline = [display !== book.title ? book.title : '', book.authors?.join(', '), post.kind === 'excerpt' ? post.source : ''].filter(Boolean).join(' · ');
  if (byline) layers.push(await text(byline, { width: copyWidth, height: landscape ? 62 : square ? 142 : 95, size: 22, color: accent },
    { left: copyX, top: copyY + titleHeight + 24 }));
  if (info.freeNote) layers.push(await text(info.freeNote, { width: width - 2 * pad, height: 28, size: 17, color: accent }, { left: pad, top: height - 108 }));
  layers.push(await text('Ideas without borders.', { width: width - 2 * pad, height: 33, size: 22, serif: true, color: foreground },
    { left: pad, top: height - 71 }));
  return sharp(palette).composite(layers).png().toBuffer();
}

export async function socialImage(post, book) {
  if (post.destination === 'homepage') {
    const format = post.platform === 'instagram' ? 'feed' : post.platform === 'facebook' ? 'landscape' : 'square';
    return sharp(fileURLToPath(new URL(publisherArtwork(format), root)))
      .jpeg({ quality: 87, mozjpeg: true }).toBuffer();
  }
  const png = await graphic(post, book);
  return sharp(png).resize({ width: 950, height: 1300, fit: 'inside' }).jpeg({ quality: 80, mozjpeg: true }).toBuffer();
}

export function imageAlt(post, book) {
  if (post.destination === 'homepage') return post.alt || 'NOVALITERA. Ideas without borders. Independent digital publishing. An open book with golden pages.';
  const { label } = material(post, book);
  const isSlogan = post.kind === 'slogan';
  const prefix = `NOVALITERA · ${label} · `;
  if (post.alt) return isSlogan && post.alt.startsWith(prefix)
    ? 'NOVALITERA · ' + post.alt.slice(prefix.length)
    : post.alt;
  return ['NOVALITERA', isSlogan ? '' : label, post.graphicText, book.title, book.authors?.join(', ')].filter(Boolean).join(' · ');
}
