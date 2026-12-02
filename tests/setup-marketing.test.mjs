import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { promisify } from 'node:util';
import { marketingCatalog, normalizePost } from '../marketing/model.mjs';
import { validateState } from '../marketing/validate-state.mjs';

const exec = promisify(execFile);
const cwd = new URL('../', import.meta.url);
const catalog = await marketingCatalog();
const post = normalizePost({ bookId: 'q8olEgAAQBAJ', lang: 'cs', platform: 'bluesky', kind: 'intro',
  format: 'square', scheduledFor: '2026-12-03', text: 'Instalační test.' }, catalog);
const state = { version: 1, queue: { [post.id]: { ...post, status: 'draft' } }, imports: {} };
const encoded = Buffer.from(JSON.stringify(state)).toString('base64');

test('state validation accepts existing drafts and rejects invalid approval and unknown IDs', () => {
  assert.equal(validateState(state, catalog), 1);
  assert.throws(() => validateState({ ...state, version: 2 }, catalog), /Unsupported/);
  const bad = structuredClone(state);
  bad.queue[post.id].status = 'approved';
  assert.throws(() => validateState(bad, catalog), /Invalid entry/);
  bad.queue[post.id].bookId = 'unknown';
  assert.throws(() => validateState(bad, catalog), /Invalid/);
});

const mockGH = `#!/usr/bin/env bash
set -eu
printf '%s\\n' "$*" >> "$MOCK_LOG"
case "$1 $2" in
  'api --hostname') echo login ;;
  'api repos/michaltichygoole-ui/novalitera.github.io') echo public ;;
  'api repos/michaltichygoole-ui/novalitera-marketing-state') printf 'true\\tprivate\\n' ;;
  'api repos/michaltichygoole-ui/novalitera.github.io/environments/marketing-live') printf 'true\\tfalse\\n' ;;
  'api repos/michaltichygoole-ui/novalitera.github.io/contents/scripts/setup-marketing.sh?ref=main') echo file ;;
  'api repos/michaltichygoole-ui/novalitera-marketing-state/contents/marketing-state.json?ref=main') echo "$MOCK_STATE" ;;
  'api repos/michaltichygoole-ui/novalitera.github.io/actions/variables/MARKETING_ENABLED') echo false ;;
  'api --paginate')
    case "$3" in
      */deployment-branch-policies) printf 'main\\tbranch\\n'; if [[ -n \${MOCK extra:-} ]]; then printf 'wildcard\\tbranch\\n'; fi ;;
      */actions/variables) cat "$MOCK_VARIABLES" ;;
      */secrets) printf '%s\\n' MARKETING_STATE_TOKEN BLUESKY_APP_PASSWORD MASTODON_ACCESS_TOKEN ;;
      *) exit 88 ;;
    esac ;;
  'api --method') printf '%s\\t%s\\n' "\${6#name=}" "\${8#value=}" >> "$MOCK_VARIABLES" ;;
  'workflow run') printf '%s' "\${*: -1}" > "$MOCK_MARKER" ;;
  'api repos/michaltichygoole-ui/novalitera.github.io/actions/workflows/marketing.yml/runs') marker=$(cat "$MOCK_MARKER"); [[ "${'$'}*" == *"\${marker#setup_id=}"* ]]; echo 123 ;;
  'run watch') [[ \${MOCK_WATCH:-success} == success ]] ;;
  *) exit 89 ;;
esac
`.replace('MOCK extra', 'MOCK_EXTRA');

async function mockSetup() {
  const dir = await mkdtemp(join(tmpdir(), 'novalitera-setup-'));
  const bin = join(dir, 'bin');
  await mkdir(bin);
  for (const [name, content] of [['gh', mockGH], ['npm', '#!/usr/bin/env bash\nexit 0\n'], ['fc-match', '#!/usr/bin/env bash\nexit 0\n']]) {
    const path = join(bin, name);
    await writeFile(path, content);
    await chmod(path, 0o700);
  }
  const env = { ...process.env, PATH: bin + ':' + process.env.PATH, MARKETING_STATE: join(dir, 'state.json'),
    MOCK_LOG: join(dir, 'log'), MOCK_STATE: encoded, MOCK_VARIABLES: join(dir, 'vars'), MOCK_MARKER: join(dir, 'marker') };
  await writeFile(env.MOCK_VARIABLES, 'MARKETING_SITE_URL\thttps://example.test/\n');
  const run = (extra = {}) => exec('bash', ['scripts/setup-marketing.sh'], { cwd, env: { ...env, ...extra } });
  return { dir, env, run };
}

test('installer uses existing secrets, looks up the correlated checks, and preserves local state on repeat', async t => {
  const { dir, env, run } = await mockSetup();
  t.after(() => rm(dir, { recursive: true, force: true }));
  const first = await run();
  assert.match(first.stdout, /Bluesky: ověřeno .* Mastodon: ověřeno .* dry-run: prošel/);
  assert.deepEqual(JSON.parse(await readFile(env.MARKETING_STATE, 'utf8')), state);
  const changed = { ...state, imports: { retained: {} } };
  await writeFile(env.MARKETING_STATE, JSON.stringify(changed));
  const second = await run();
  assert.match(second.stdout, /Existující lokální stav byl zachován/);
  assert.deepEqual(JSON.parse(await readFile(env.MARKETING_STATE, 'utf8')), changed);
  const log = await readFile(env.MOCK_LOG, 'utf8');
  assert.equal((log.match(/name=MARKETING_ENABLED/g) || []).length, 0);
  assert.ok(!log.includes('name=MARKETING_SITE_URL'));
  assert.ok(!log.includes('secret set'));
  assert.ok(!log.includes('mode=publish'));
  assert.equal((log.match(/workflow run/g) || []).length, 6);
});

test('installer fails closed on a malformed private state or extra deployment policy', async t => {
  const { dir, env, run } = await mockSetup();
  t.after(() => rm(dir, { recursive: true, force: true }));
  await assert.rejects(run({ MOCK_EXTRA: '1' }), error => /pouze větev main/.test(error.stderr));
  await assert.rejects(run({ MOCK_STATE: Buffer.from('config: not JSON').toString('base64') }),
    error => /není kompatibilní/.test(error.stderr));
  await assert.rejects(readFile(env.MARKETING_STATE), { code: 'ENOENT' });
  assert.doesNotMatch(await readFile(env.MOCK_LOG, 'utf8'), /workflow run/);
});
