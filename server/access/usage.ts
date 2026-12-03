import 'server-only';

import { and, eq, inArray, lt, sql } from 'drizzle-orm';
import { z } from 'zod';

import { database, type Database } from '@/server/db/client';
import { usageCounts, type USAGE_KINDS } from '@/server/db/schema';

export type UsageKind = (typeof USAGE_KINDS)[number];
type Limits = { visitor: number; ip: number; all: number };

const DEFAULTS: Record<UsageKind, Limits> = {
  runs: { visitor: 15, ip: 40, all: 400 },
  model: { visitor: 15, ip: 40, all: 250 },
  reads: { visitor: 40, ip: 100, all: 600 },
  writes: { visitor: 15, ip: 40, all: 300 },
};

const overrideSchema = z
  .partialRecord(
    z.enum(['runs', 'model', 'reads', 'writes']),
    z
      .object({
        visitor: z.number().int().positive(),
        ip: z.number().int().positive(),
        all: z.number().int().positive(),
      })
      .partial(),
  )
  .catch({});

export function dailyLimits(
  env: Partial<Record<string, string>> = process.env,
): Record<UsageKind, Limits> {
  let parsed: unknown = {};
  try {
    parsed = JSON.parse(env.SAFEPOINT_DAILY_LIMITS ?? '{}');
  } catch {
    parsed = {};
  }
  const override = overrideSchema.parse(parsed);
  return Object.fromEntries(
    (Object.keys(DEFAULTS) as UsageKind[]).map((kind) => [
      kind,
      { ...DEFAULTS[kind], ...override[kind] },
    ]),
  ) as Record<UsageKind, Limits>;
}

const WHAT: Record<UsageKind, string> = {
  runs: 'runs started',
  model: 'model requests',
  reads: 'sheet reads',
  writes: 'sheet writes',
};

export const usageRefusal = (kind: UsageKind, whose: 'yours' | 'everyone') =>
  whose === 'yours'
    ? `That is today's limit of ${WHAT[kind]} for one visitor in this demo. It resets at midnight UTC.`
    : `This demo has reached today's limit of ${WHAT[kind]} for everyone. It resets at midnight UTC.`;

const today = (now: Date) => now.toISOString().slice(0, 10);

async function hashed(address: string, secret: string): Promise<string> {
  const bytes = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`${secret}:${address}`),
  );
  return Array.from(new Uint8Array(bytes).slice(0, 12), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}

export function addressOf(request: Request): string {
  return (
    request.headers.get('x-real-ip') ??
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    'unknown'
  );
}

class Refusal extends Error {}

async function take(
  db: Pick<Database, 'insert'>,
  kind: UsageKind,
  subject: string,
  limit: number,
  day: string,
): Promise<boolean> {
  const rows = await db
    .insert(usageCounts)
    .values({ kind, subject, day, count: 1 })
    .onConflictDoUpdate({
      target: [usageCounts.kind, usageCounts.subject, usageCounts.day],
      set: { count: sql`${usageCounts.count} + 1`, updatedAt: sql`now()` },
      setWhere: lt(usageCounts.count, limit),
    })
    .returning({ count: usageCounts.count });
  return rows.length > 0;
}

export async function spend(
  kind: UsageKind,
  who: { visitor: string | null; address: string; secret: string },
  {
    now = new Date(),
    env = process.env as Partial<Record<string, string>>,
  }: { now?: Date; env?: Partial<Record<string, string>> } = {},
): Promise<
  { ok: true; refund: () => Promise<void> } | { ok: false; message: string }
> {
  const limits = dailyLimits(env)[kind];
  const day = today(now);
  type Tier = { subject: string; limit: number; whose: 'yours' | 'everyone' };
  const tiers: Tier[] = [
    {
      subject: `ip:${await hashed(who.address, who.secret)}`,
      limit: limits.ip,
      whose: 'yours',
    },
    { subject: 'all', limit: limits.all, whose: 'everyone' },
  ];
  if (who.visitor)
    tiers.unshift({
      subject: `visitor:${who.visitor}`,
      limit: limits.visitor,
      whose: 'yours',
    });
  try {
    await (
      await database()
    ).transaction(async (tx) => {
      for (const { subject, limit, whose } of tiers)
        if (!(await take(tx, kind, subject, limit, day)))
          throw new Refusal(usageRefusal(kind, whose));
    });
    return {
      ok: true,
      refund: () =>
        giveBack(
          kind,
          tiers.map((tier) => tier.subject),
          day,
        ),
    };
  } catch (error) {
    if (error instanceof Refusal) return { ok: false, message: error.message };
    throw error;
  }
}

async function giveBack(kind: UsageKind, subjects: string[], day: string) {
  await (
    await database()
  )
    .update(usageCounts)
    .set({
      count: sql`greatest(${usageCounts.count} - 1, 0)`,
      updatedAt: sql`now()`,
    })
    .where(
      and(
        eq(usageCounts.kind, kind),
        eq(usageCounts.day, day),
        inArray(usageCounts.subject, subjects),
      ),
    );
}
