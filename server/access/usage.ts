import 'server-only';

import { lt, sql } from 'drizzle-orm';
import { z } from 'zod';

import { database } from '@/server/db/client';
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

async function take(
  kind: UsageKind,
  subject: string,
  limit: number,
  day: string,
): Promise<boolean> {
  const db = await database();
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
): Promise<{ ok: true } | { ok: false; message: string }> {
  const limits = dailyLimits(env)[kind];
  const day = today(now);
  if (
    who.visitor &&
    !(await take(kind, `visitor:${who.visitor}`, limits.visitor, day))
  )
    return { ok: false, message: usageRefusal(kind, 'yours') };
  const ip = `ip:${await hashed(who.address, who.secret)}`;
  if (!(await take(kind, ip, limits.ip, day)))
    return { ok: false, message: usageRefusal(kind, 'yours') };
  if (!(await take(kind, 'all', limits.all, day)))
    return { ok: false, message: usageRefusal(kind, 'everyone') };
  return { ok: true };
}
