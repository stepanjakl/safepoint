import 'server-only';

import { serviceReason } from '@/server/storage/failures';

import { createHash } from 'node:crypto';
import path from 'node:path';

import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';

import {
  readWholeSheet,
  sheetReadSchema,
  tabValues,
  type SheetRead,
} from '@/lib/sheets/composio';
import {
  columnsOf,
  sourceById,
  type SourceId,
  type SourceSummary,
  type SourceValues,
} from '@/lib/sources/model';

import { database } from '@/server/db/client';
import { keptProcesses } from '@/server/operations/kept-processes';
import { sourceReads } from '@/server/db/schema';

import { readKept } from '@/server/storage/files';
import { FILE_ID } from '@/server/storage/ids';
import { parseStored } from '@/server/storage/stored';

const CAPTURED: Record<string, string> = Object.fromEntries(
  keptProcesses().flatMap(({ runs }) =>
    runs ? [[runs.reads.source, runs.reads.captured]] : [],
  ),
);

export const keptSourceReadSchema = z.object({
  readId: z.string(),
  readAt: z.string(),
  origin: z.enum(['live', 'captured']),
  title: z.string().nullable(),
  url: z.string().nullable(),
  resources: z.array(
    z.object({ name: z.string(), values: z.array(z.array(z.unknown())) }),
  ),
});
type KeptSourceRead = z.infer<typeof keptSourceReadSchema>;

function fromSheet(
  read: SheetRead,
  origin: KeptSourceRead['origin'],
): KeptSourceRead {
  const resources = read.tabs.map((name) => ({
    name,
    values: tabValues(read, name),
  }));
  const hash = createHash('sha256')
    .update(JSON.stringify(resources))
    .digest('hex')
    .slice(0, 8);
  return {
    readId:
      origin === 'captured'
        ? 'captured'
        : `${read.readAt.replace(/[:.]/g, '-')}-${hash}`,
    readAt: read.readAt,
    origin,
    title: read.spreadsheet.title,
    url: read.spreadsheet.url,
    resources,
  };
}

function summary(read: KeptSourceRead): SourceSummary {
  return {
    ...read,
    resources: read.resources.map(({ name, values }) => ({
      name,
      rows: Math.max(0, values.length - 1),
      columns: columnsOf(values),
    })),
  };
}

async function captured(id: SourceId): Promise<KeptSourceRead | null> {
  const file = CAPTURED[id];
  if (!file) return null;
  const read = await readKept(
    path.join(/*turbopackIgnore: true*/ process.cwd(), file),
    sheetReadSchema,
    { unreadableIsMissing: true },
  );
  return read && fromSheet(read, 'captured');
}

const where = (id: SourceId, readId: string) => `The kept read ${id}/${readId}`;

async function kept(
  id: SourceId,
  readId: string,
): Promise<KeptSourceRead | null> {
  if (readId === 'captured') return captured(id);
  if (!FILE_ID.test(readId)) return null;
  const [row] = await (
    await database()
  )
    .select({ body: sourceReads.body })
    .from(sourceReads)
    .where(and(eq(sourceReads.source, id), eq(sourceReads.readId, readId)));
  return row
    ? parseStored(row.body, keptSourceReadSchema, where(id, readId))
    : null;
}

async function latest(id: SourceId) {
  const [row] = await (
    await database()
  )
    .select({ readId: sourceReads.readId, body: sourceReads.body })
    .from(sourceReads)
    .where(eq(sourceReads.source, id))
    .orderBy(sql`${sourceReads.readId} collate "C" desc`)
    .limit(1);
  return row ?? null;
}

export function isSourceId(id: string): id is SourceId {
  return sourceById(id) !== undefined;
}

export async function latestSummary(
  id: SourceId,
): Promise<SourceSummary | null> {
  const last = await latest(id);
  const parsed = last && keptSourceReadSchema.safeParse(last.body);
  const read = (parsed?.success ? parsed.data : null) ?? (await captured(id));
  return read ? summary(read) : null;
}

export async function readSource(id: SourceId): Promise<SourceSummary> {
  const sheet = await readWholeSheet();
  const failed = sheet.requests.find((request) => !request.successful);
  if (failed)
    throw new Error(serviceReason(failed.error) ?? 'The read failed.');
  const read = keptSourceReadSchema.parse(fromSheet(sheet, 'live'));
  await (
    await database()
  )
    .insert(sourceReads)
    .values({
      source: id,
      readId: read.readId,
      readAt: new Date(read.readAt),
      body: read,
    })
    .onConflictDoNothing();
  return summary(read);
}

export async function sourceValues(
  id: SourceId,
  readId: string,
): Promise<SourceValues | null> {
  const read = await kept(id, readId);
  return read ? { readId: read.readId, resources: read.resources } : null;
}
