import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export async function resolvePageToken(input, { page, version = 'v27.0' }, fetcher = fetch) {
  const cleaned = input.trim();
  if (!/^\d{1,32}$/.test(page ?? '') || !/^v\d{2}\.0$/.test(version) || !cleaned || /\s/.test(cleaned)) {
    throw new Error('Zkontroluj formát tokenu a nastavení stránky Meta.');
  }
  async function get(path, fields, token) {
    const url = new URL(`https://graph.facebook.com/${version}/${path}`);
    url.searchParams.set('fields', fields);
    let response;
    try {
      response = await fetcher(url.href, { headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(15000), redirect: 'error' });
    } catch {
      throw new Error('Přímé spojení s Meta Graph API selhalo.');
    }
    const result = await response.json().catch(() => null);
    if (!response.ok || !result || result.error) {
      const code = result?.error?.code;
      throw new Error(`Meta ověření odmítla (HTTP ${response.status}${Number.isInteger(code) ? ', kód ' + code : ''}).`);
    }
    return result;
  }

  if ((await get('me', 'id', cleaned)).id === page) return cleaned;
  const entry = await get(page, 'id,access_token', cleaned);
  const token = entry.access_token;
  if (entry.id !== page || typeof token !== 'string' || !token || /\s/.test(token) ||
      (await get('me', 'id', token)).id !== page) {
    throw new Error('Meta neposkytla platný token stránky NOVALITERA. Ověř přístup ke stránce a oprávnění pages_show_list.');
  }
  return token;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const input = await readFile('/dev/stdin', 'utf8');
    const token = await resolvePageToken(String(input), { page: process.argv[2], version: process.argv[3] });
    process.stderr.write('Ověřen token cílové Facebook stránky.\n');
    process.stdout.write(token);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
