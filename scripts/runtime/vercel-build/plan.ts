export type BuildPlan =
  | { kind: 'build'; reason: string }
  | { kind: 'migrate-then-build' }
  | { kind: 'refuse'; message: string };

type Environment = Record<string, string | undefined>;

export function buildPlan(env: Environment): BuildPlan {
  const target = env.VERCEL_ENV;
  if (target !== 'production')
    return {
      kind: 'build',
      reason: `VERCEL_ENV is ${target ? `"${target}"` : 'not set'}, not "production"`,
    };
  if (!env.DATABASE_URL_UNPOOLED)
    return {
      kind: 'refuse',
      message:
        'DATABASE_URL_UNPOOLED is not set for this production build. Migrations need the direct (unpooled) connection and are never run over the pooled one.',
    };
  if (!env.DATABASE_URL)
    return {
      kind: 'refuse',
      message:
        'DATABASE_URL is not set for this production build. The deployed app opens the database through it and has no other store.',
    };
  return { kind: 'migrate-then-build' };
}
