import { automatedPlatforms, marketingCatalog } from './model.mjs';
import { findPost, hasApproval, localStore, privateGitHubStore, PrivateStateError } from './state.mjs';
import { duePosts, publishNext } from './delivery.mjs';
import { canPublish, trustedRun } from './guard.mjs';
import { isEnabled, verifyChannel } from './channels.mjs';
import { MetaDiagnostic } from './meta.mjs';
import { retireHomepage } from './retire-homepage.mjs';
import { graphic } from './graphics.mjs';

try {
  const env = process.env;
  const mode = process.argv[2] || '--dry-run';
  const platform = env.MARKETING_PLATFORM || undefined;
  const id = env.MARKETING_POST_ID || undefined;
  const requireApproval = channel => !['bluesky','mastodon'].includes(channel) || env.MARKETING_REQUIRE_APPROVAL !== 'false';
  const channels = automatedPlatforms.filter(channel => isEnabled(channel, env));
  if (platform && !automatedPlatforms.includes(platform)) throw new Error('Invalid platform.');
  if (id && !/^[a-f0-9]{32}$/.test(id)) throw new Error('Invalid post ID.');
  if (mode === '--verify-state') {
    if (!trustedRun(env) || env.GITHUB_EVENT_NAME !== 'workflow_dispatch') throw new Error('Untrusted workflow.');
    const store = await privateGitHubStore({ repo: env.MARKETING_STATE_REPO, token: env.MARKETING_STATE_TOKEN });
    const state = await store.read();
    console.log(JSON.stringify({ mode: 'verify-state', count: Object.keys(state.queue).length }));
  } else if (mode === '--verify-connection') {
    if (env.GITHUB_ACTIONS === 'true' && (!trustedRun(env) || env.GITHUB_EVENT_NAME !== 'workflow_dispatch')) throw new Error('Untrusted workflow.');
    for (const channel of platform ? [platform] : channels) {
      const identity = await verifyChannel(channel, env);
      console.log(JSON.stringify({ mode: 'verify-connection', platform: channel, verified: true, ...identity }));
      if (identity.tokenExpiresAt && Date.parse(identity.tokenExpiresAt) - Date.now() < 7 * 86400000)
        console.warn('::warning title=Meta token::Access token expires within seven days.');
    }
  } else {
    const catalog = await marketingCatalog();
    if (mode === '--publish') {
      if (!canPublish(env) || (platform && !channels.includes(platform))) throw new Error('Publishing is disabled.');
      const store = await privateGitHubStore({ repo: env.MARKETING_STATE_REPO, token: env.MARKETING_STATE_TOKEN });
      const homepageNow = env.GITHUB_EVENT_NAME === 'workflow_dispatch' && env.MARKETING_PUBLISH_HOMEPAGE_NOW === 'true';
      if (homepageNow && (!platform || !id)) throw new Error('Immediate homepage publishing requires a channel and post ID.');
      const replaces = env.MARKETING_REPLACES_HOMEPAGE || undefined;
      if (replaces) {
        const state = await store.read();
        const original = findPost(state, replaces);
        const replacement = findPost(state, id);
        if (!homepageNow || id === replaces || !hasApproval(replacement) ||
            replacement.destination !== 'homepage' || original.destination !== 'homepage' ||
            original.platform !== platform || replacement.platform !== platform ||
            original.campaign !== replacement.campaign || original.lang !== replacement.lang ||
            original.status !== 'published' || !original.receipt?.platformId) throw new Error('Invalid homepage replacement.');
      }
      const result = await publishNext({ catalog, store, live: true, platform, id, requireApproval, channels, homepageNow, replaces });
      if (replaces) {
        const state = await store.read();
        const replacement = findPost(state, id);
        const original = findPost(state, replaces);
        if (replacement.status === 'published' && replacement.receipt && !original.receipt.withdrawnAt) {
          if (await retireHomepage(original, env)) {
            await store.transaction(current => {
              findPost(current, replaces).receipt.withdrawnAt = new Date().toISOString();
            });
          } else {
            console.warn('Instagram original must be archived in the Instagram app.');
          }
        }
      }
      console.log(JSON.stringify(result));
      if (result.outcome === 'needs-review') process.exitCode = 1;
    } else if (['--catalog-only', '--dry-run'].includes(mode)) {
      const state = await localStore(env.MARKETING_STATE).read();
      const due = duePosts(state, catalog, new Date(), { platform, id, requireApproval, channels });
      const examples = due.length ? due.slice(0, 2) : [...catalog.values()].slice(0, 1)
        .map(book => ({ bookId: book.id, lang: book.language, platform: 'bluesky', kind: 'intro', format: 'feed', text: book.title, campaign: 'preview' }));
      for (const post of examples) if (!post.textOnly) await graphic(post, catalog.get(post.bookId));
      console.log(JSON.stringify({ mode: 'dry-run', due: due.length, checkedArtwork: examples.filter(post => !post.textOnly).length,
        catalogSize: catalog.size, verifiedFree: [...catalog.values()].filter(book => book.details?.free).length }));
    } else throw new Error('Unknown command.');
  }
} catch (error) {
  const phase = error instanceof PrivateStateError ? `Private state: ${error.stage}. ` :
    error instanceof MetaDiagnostic ? `Meta: ${error.stage}. ` : '';
  const status = Number.isInteger(error.status) ? `HTTP ${error.status}. ` : '';
  const codes = error instanceof MetaDiagnostic && error.code !== undefined
    ? `Graph code ${error.code}${error.subcode === undefined ? '' : `, subcode ${error.subcode}`}. ` : '';
  const detail = error instanceof MetaDiagnostic ? error.message : 'Check settings and the private queue.';
  const message = `Marketing run failed. ${phase}${status}${codes}${detail}`;
  if (process.env.GITHUB_ACTIONS === 'true' && (error instanceof PrivateStateError || error instanceof MetaDiagnostic)) {
    const title = error instanceof MetaDiagnostic ? 'Marketing Meta verification' : 'Marketing private queue';
    console.error(`::error title=${title}::${message}`);
  }
  console.error(message);
  process.exitCode = 1;
}
