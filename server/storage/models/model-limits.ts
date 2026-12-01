import 'server-only';

import { sql } from 'drizzle-orm';
import { z } from 'zod';

import { database, type Database } from '@/server/db/client';
import { modelLimits } from '@/server/db/schema';

const learnedSchema = z.object({ limit: z.number(), at: z.number() });
export type Learned = z.infer<typeof learnedSchema>;
export const keptLimitsSchema = z.object({
  shares: z.record(z.string(), z.string()).default({}),
  perMinute: z.record(z.string(), learnedSchema).default({}),
  perDay: z.record(z.string(), learnedSchema).default({}),
  used: z
    .record(z.string(), z.object({ day: z.string(), count: z.number() }))
    .default({}),
});
export type KeptLimits = z.infer<typeof keptLimitsSchema>;

export type LimitsStore = Database;
export const limitsStore = (): Promise<LimitsStore> => database();

type LimitsRow = Omit<typeof modelLimits.$inferSelect, 'updatedAt'>;

const inColumn = (learned: Learned | undefined) =>
  learned &&
  Number.isInteger(learned.limit) &&
  learned.limit > 0 &&
  learned.limit <= 2_147_483_647
    ? learned
    : undefined;

function rowOf(model: string, kept: KeptLimits): LimitsRow {
  const perMinute = inColumn(kept.perMinute[model]);
  const perDay = inColumn(kept.perDay[model]);
  const used = kept.used[model];
  return {
    model,
    sharesWith: kept.shares[model] ?? null,
    perMinute: perMinute?.limit ?? null,
    perMinuteLearnedAt: perMinute ? new Date(perMinute.at) : null,
    perDay: perDay?.limit ?? null,
    perDayLearnedAt: perDay ? new Date(perDay.at) : null,
    usedDay: used?.day ?? null,
    usedCount: used ? Math.max(0, Math.floor(used.count)) : 0,
  };
}

export function limitsOfRows(rows: LimitsRow[]) {
  const kept: z.input<typeof keptLimitsSchema> = {
    shares: {},
    perMinute: {},
    perDay: {},
    used: {},
  };
  for (const row of rows) {
    if (row.sharesWith) kept.shares![row.model] = row.sharesWith;
    if (row.perMinute !== null && row.perMinuteLearnedAt)
      kept.perMinute![row.model] = {
        limit: row.perMinute,
        at: row.perMinuteLearnedAt.getTime(),
      };
    if (row.perDay !== null && row.perDayLearnedAt)
      kept.perDay![row.model] = {
        limit: row.perDay,
        at: row.perDayLearnedAt.getTime(),
      };
    if (row.usedDay)
      kept.used![row.model] = { day: row.usedDay, count: row.usedCount };
  }
  return keptLimitsSchema.parse(kept);
}

export function rowsOfLimits(kept: KeptLimits): LimitsRow[] {
  const models = new Set([
    ...Object.keys(kept.shares),
    ...Object.keys(kept.perMinute),
    ...Object.keys(kept.perDay),
    ...Object.keys(kept.used),
  ]);
  return [...models].sort().map((model) => rowOf(model, kept));
}

export async function loadKeptLimits(db: LimitsStore): Promise<KeptLimits> {
  return limitsOfRows(await db.select().from(modelLimits));
}

const newer = (value: string, at: string) =>
  sql.raw(
    `case when excluded.${at} is not null and (model_limits.${at} is null or excluded.${at} >= model_limits.${at}) then excluded.${value} else model_limits.${value} end`,
  );

export async function saveKeptLimits(
  db: LimitsStore,
  models: Iterable<string>,
  held: () => KeptLimits,
): Promise<void> {
  const touched = [...new Set(models)];
  if (!touched.length) return;
  const kept = held();
  await db
    .insert(modelLimits)
    .values(touched.map((model) => rowOf(model, kept)))
    .onConflictDoUpdate({
      target: modelLimits.model,
      set: {
        sharesWith: sql`coalesce(excluded.shares_with, model_limits.shares_with)`,
        perMinute: newer('per_minute', 'per_minute_learned_at'),
        perMinuteLearnedAt: newer(
          'per_minute_learned_at',
          'per_minute_learned_at',
        ),
        perDay: newer('per_day', 'per_day_learned_at'),
        perDayLearnedAt: newer('per_day_learned_at', 'per_day_learned_at'),
        usedCount: sql`case
          when excluded.used_day is null then model_limits.used_count
          when model_limits.used_day is null or excluded.used_day > model_limits.used_day then excluded.used_count
          when excluded.used_day = model_limits.used_day then greatest(model_limits.used_count, excluded.used_count)
          else model_limits.used_count end`,
        usedDay: sql`greatest(model_limits.used_day, excluded.used_day)`,
        updatedAt: sql`now()`,
      },
    });
}

export async function countRequest(
  db: LimitsStore,
  model: string,
  day: string,
): Promise<{ day: string; count: number }> {
  const [row] = await db
    .insert(modelLimits)
    .values({ model, usedDay: day, usedCount: 1 })
    .onConflictDoUpdate({
      target: modelLimits.model,
      set: {
        usedCount: sql`case
          when model_limits.used_day = excluded.used_day then model_limits.used_count + 1
          when model_limits.used_day > excluded.used_day then model_limits.used_count
          else 1 end`,
        usedDay: sql`greatest(model_limits.used_day, excluded.used_day)`,
        updatedAt: sql`now()`,
      },
    })
    .returning({ day: modelLimits.usedDay, count: modelLimits.usedCount });
  return { day: row!.day!, count: row!.count };
}
