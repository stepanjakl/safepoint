import 'server-only';

import { createHash } from 'node:crypto';
import path from 'node:path';

import { and, eq } from 'drizzle-orm';

import {
  keptReadSchema,
  type DataTab,
  type KeptRead,
} from '@/lib/engine/records';
import type { OutputSheet } from '@/lib/engine/apply';
import {
  addTab,
  missingSheetEnv,
  readTab,
  readWholeSheet,
  sheetReadSchema,
  tabValues,
  writeRange,
  type SheetRead,
} from '@/lib/sheets/composio';

import { database } from '@/server/db/client';
import { ensureProcess } from '@/server/db/scope';
import { reads } from '@/server/db/schema';
import {
  keptProcesses,
  rulebookProcess,
  type RunReads,
} from '@/server/operations/kept-processes';

import { readKept, writeKept } from '@/server/storage/files';
import { FILE_ID } from '@/server/storage/ids';
import { parseStored } from '@/server/storage/stored';

export function readProcessOf(owner: { id: string }): string {
  const kept = keptProcesses().find(
    (entry) => entry.runs?.definitions.id === owner.id,
  );
  return (kept?.runs ?? rulebookProcess().runs).reads.process;
}

const capturedPath = (of: RunReads) =>
  path.join(/*turbopackIgnore: true*/ process.cwd(), of.captured);

function reasonOf(error: string | null): string | null {
  if (!error) return null;
  let said = error;
  try {
    const parsed = JSON.parse(error) as { error?: { message?: unknown } };
    if (typeof parsed.error?.message === 'string') said = parsed.error.message;
  } catch {}
  said = said.trim();
  return /[.!?]$/.test(said) ? said : `${said}.`;
}

async function load(of: RunReads, source: 'captured' | 'live') {
  const captured = capturedPath(of);
  if (source === 'live') {
    const read = await readWholeSheet();
    const failed = read.requests.find((r) => !r.successful);
    if (failed)
      throw new Error(
        `The sheet could not be read: ${reasonOf(failed.error) ?? `${failed.tool} failed`} Nothing was kept: read it again.`,
      );
    return { read, label: `Live read through Composio at ${read.readAt}` };
  }
  const read = await readKept(captured, sheetReadSchema);
  if (!read)
    throw new Error(
      `${path.relative(process.cwd(), captured)} is not kept: capture a read first.`,
    );
  return {
    read,
    label: `Captured read from ${read.readAt} (${of.captured})`,
  };
}

export async function captureRead(
  of: RunReads,
): Promise<{ file: string; readAt: string }> {
  const read = await readWholeSheet();
  if (!read.requests.every((r) => r.successful))
    throw new Error('The read failed; nothing was saved.');
  const captured = capturedPath(of);
  await writeKept(captured, read);
  return { file: path.relative(process.cwd(), captured), readAt: read.readAt };
}

function dataTabs(of: RunReads, read: SheetRead): DataTab[] {
  return of.tabs.map((name) => ({ name, values: tabValues(read, name) }));
}

const asKept = (
  of: RunReads,
  read: SheetRead,
  label: string,
  runId?: string,
): KeptRead => {
  const tabs = dataTabs(of, read);
  const hash = createHash('sha256')
    .update(JSON.stringify(tabs))
    .update(runId ?? '')
    .digest('hex')
    .slice(0, runId ? 16 : 8);
  return {
    id: `${read.readAt.replace(/[:.]/g, '-')}-${hash}`,
    readAt: read.readAt,
    source: label,
    spreadsheet: {
      title: read.spreadsheet.title ?? null,
      url: read.spreadsheet.url,
      tabIds: read.spreadsheet.tabIds,
    },
    tabs,
  };
};

async function keep(of: RunReads, read: KeptRead): Promise<KeptRead> {
  const body = keptReadSchema.parse(read);
  const db = await database();
  await ensureProcess(db, of.process);
  const inserted = await db
    .insert(reads)
    .values({
      process: of.process,
      id: body.id,
      readAt: new Date(body.readAt),
      source: body.source,
      body,
    })
    .onConflictDoNothing()
    .returning({ id: reads.id });
  return inserted.length ? body : ((await keptRead(of, body.id)) ?? body);
}

export async function readAndKeep(
  of: RunReads,
  source: 'captured' | 'live',
  runId?: string,
): Promise<KeptRead> {
  const { read, label } = await load(of, source);
  return keep(
    of,
    asKept(of, read, label, source === 'captured' ? runId : undefined),
  );
}

export const READ_GONE =
  'This run’s data is no longer kept on the server. Start a new run to read the sheet again.';

export async function keptRead(
  of: RunReads,
  id: string,
): Promise<KeptRead | null> {
  if (!FILE_ID.test(id)) return null;
  const [row] = await (
    await database()
  )
    .select({ body: reads.body })
    .from(reads)
    .where(and(eq(reads.process, of.process), eq(reads.id, id)));
  return row
    ? parseStored(row.body, keptReadSchema, `The kept read ${of.process}/${id}`)
    : null;
}

export function whyNotWritable(read: KeptRead): string | null {
  if (read.source.startsWith('Captured'))
    return 'This run used a captured read. Start a run from a live read to write to the sheet.';
  const missing = missingSheetEnv();
  return missing.length ? `Missing ${missing.join(', ')}.` : null;
}

export function liveSheetOf(of: RunReads): OutputSheet {
  let last: SheetRead | null = null;
  return {
    async readNow() {
      const read = await readWholeSheet();
      const failed = read.requests.find((r) => !r.successful);
      if (failed) throw new Error(failed.error ?? 'The read failed.');
      last = read;
      return asKept(of, read, `Live read through Composio at ${read.readAt}`);
    },
    async readTab(tab) {
      if (last) return last.tabs.includes(tab) ? tabValues(last, tab) : null;
      return readTab(tab);
    },
    async addTab(tab) {
      last = null;
      await addTab(tab);
    },
    async writeRange(tab, range, values) {
      last = null;
      await writeRange(tab, range, values);
    },
  };
}
