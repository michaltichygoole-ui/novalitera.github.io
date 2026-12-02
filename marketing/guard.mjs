export function trustedRun(env) {
  return env.GITHUB_ACTIONS === 'true' && env.GITHUB_REF === 'refs/heads/main' &&
    ['schedule', 'workflow_dispatch'].includes(env.GITHUB_EVENT_NAME);
}
export const canPublish = env => trustedRun(env) && env.MARKETING_ENABLED === 'true';
