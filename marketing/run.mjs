import { marketingCatalog } from './model.mjs';
import { localStore, privateGitHubStore } from './state.mjs';
import { publishNext } from './delivery.mjs';

try {
  const catalog = await marketingCatalog();
  const live = process.argv[2] === '--publish';
  if (process.argv.length > 2 && !live && process.argv[2] !== '--catalog-only') throw new Error('Unknown command.');
  if (live && (process.env.GITHUB_ACTIONS !== 'true' || process.env.GITHUB_EVENT_NAME !== 'workflow_dispatch' ||
      process.env.GITHUB_REF !== 'refs/heads/main' || process.env.NOVALITERA_LIVE !== 'true')) {
    throw new Error('Publishing requires the manually dispatched live workflow on main.');
  }
  if (process.argv[2] === '--catalog-only') {
    console.log(JSON.stringify({ mode: 'dry-run', catalogSize: catalog.size,
      verifiedFree: [...catalog.values()].filter(book => book.details?.free).length }));
  } else {
    const store = live ? await privateGitHubStore({ repo: process.env.MARKETING_STATE_REPO,
      token: process.env.MARKETING_STATE_TOKEN }) : localStore(process.env.MARKETING_STATE);
    const result = await publishNext({ catalog, store, live });
    console.log(JSON.stringify(result));
    if (result.outcome === 'needs-review') process.exitCode = 1;
  }
} catch (error) {
  // Avoid logging API payloads, private content or secret-bearing configuration.
  console.error('Marketing run failed. Check the configured private state, approvals and channel settings.');
  process.exitCode = 1;
}
