import 'server-only';

import { randomUUID } from 'node:crypto';

import { and, eq } from 'drizzle-orm';

import {
  beingUndone,
  cellsOfBlock,
  isStanding,
  landed,
  prepareWrite,
  READ_BACK_DIFFERS,
  sameBlock,
  stillWriting,
  unconfirmed,
  type DecisionMade,
  type LastWrite,
  type OutputSheet,
  type Prepared,
} from '@/lib/engine/apply';
import { profiledFor } from '@/lib/engine/profile';
import { sourceOf, type KeptRead } from '@/lib/engine/records';
import {
  applicationSchema,
  type Application,
  type DefinitionProcess,
  type DefinitionSet,
  type Proposal,
} from '@/lib/engine/types';

import { database, type Database } from '@/server/db/client';
import { ensureProcess } from '@/server/db/scope';
import { applications, proposals } from '@/server/db/schema';

import {
  HEARTBEAT_MS,
  insertRow,
  latestOfProcess,
  latestRow,
  leavePending,
  markUndo,
  releaseLease,
  renewLease,
  rowById,
  settleUndo,
  settleWrite,
  standsAlready,
  undoneUnmarked,
  type Row,
} from './application-rows';
import { readProcessOf } from '@/server/storage/reads/run-reads';
import { lockRunKey, type RunKey } from '@/server/storage/run-key';
import { parseStored } from '@/server/storage/stored';

const keyOf = (
  owner: DefinitionProcess,
  readId: string,
  fingerprint: string,
): RunKey => ({ process: owner.id, readId, fingerprint });

const iso = (at: Date | null) => (at ? at.toISOString() : null);

export const recordFields = (a: {
  [key: string]: unknown;
  proposedAt: string;
  tab: string;
  at: string;
  status: string;
  error: string | null;
  undoneAt: string | null;
  range: string;
  before: unknown;
  after: unknown;
  changes: unknown;
  decisions: unknown;
  addsResource?: boolean | undefined;
  undoStartedAt?: string | undefined;
}) => ({
  proposedAt: a.proposedAt,
  tab: a.tab,
  at: a.at,
  status: a.status,
  error: a.error,
  undoneAt: a.undoneAt,
  range: a.range,
  before: a.before,
  after: a.after,
  changes: a.changes,
  decisions: a.decisions,
  ...(a.addsResource === undefined ? {} : { addsResource: a.addsResource }),
  ...(a.undoStartedAt === undefined ? {} : { undoStartedAt: a.undoStartedAt }),
});

export function recordOf(key: RunKey, row: Row): Application {
  return parseStored(
    recordFields({
      proposedAt: row.proposedAt.toISOString(),
      tab: row.resource,
      at: row.writtenAt.toISOString(),
      status: row.status,
      error: row.error,
      undoneAt: iso(row.undoneAt),
      range: row.range,
      before: row.before,
      after: row.after,
      changes: row.changes,
      decisions: row.decisions,
      addsResource: row.addsResource ?? undefined,
      undoStartedAt: row.undoStartedAt?.toISOString(),
    }),
    applicationSchema,
    `The kept write ${key.process}/${key.readId}.${key.fingerprint}`,
  );
}

type Kept = { id: number; record: Application; live: boolean };

const keptOf = (key: RunKey, row: Row | null): Kept | null =>
  row && { id: row.id, record: recordOf(key, row), live: row.live };

const latest = async (db: Database, key: RunKey) =>
  keptOf(key, await latestRow(db, key));

const undoMarked = (record: Application) =>
  record.undoStartedAt !== undefined && isStanding(record);

export async function keptApplication(
  owner: DefinitionProcess,
  readId: string,
  fingerprint: string,
  sheet?: OutputSheet,
): Promise<Application | null> {
  const db = await database();
  const key = keyOf(owner, readId, fingerprint);
  const kept = sheet
    ? await settled(db, owner, key, sheet)
    : await latest(db, key);
  return kept?.record ?? null;
}

export async function lastWrite(
  owner: DefinitionProcess,
): Promise<LastWrite | null> {
  const row = await latestOfProcess(await database(), owner.id);
  if (!row) return null;
  return {
    at: row.writtenAt.toISOString(),
    tab: row.resource,
    status: row.status as Application['status'],
    undoneAt: iso(row.undoneAt),
    cells: Array.isArray(row.changes) ? row.changes.length : 0,
  };
}

async function settled(
  db: Database,
  owner: DefinitionProcess,
  key: RunKey,
  sheet: OutputSheet,
): Promise<Kept | null> {
  const kept = await latest(db, key);
  if (!kept || kept.live) return kept;
  const { record } = kept;
  if (record.status !== 'pending' && !undoMarked(record)) return kept;
  const { data } = owner.subject;
  let grid: unknown[][] | null;
  try {
    grid = await sheet.readTab(record.tab);
  } catch {
    return kept;
  }
  if (record.status === 'pending') {
    const status = landed(record, grid, data);
    await settleWrite(
      db,
      kept.id,
      {
        status,
        error:
          status === 'verified'
            ? null
            : (record.error ??
              (status === 'failed'
                ? 'The write stopped before it landed.'
                : READ_BACK_DIFFERS)),
      },
      null,
    );
  } else {
    const cells = grid && cellsOfBlock(grid, record, data);
    if (cells && sameBlock(record.before, cells))
      await settleUndo(
        db,
        kept.id,
        { undoneAt: new Date().toISOString() },
        null,
      );
    else if (cells && sameBlock(record.after, cells))
      await settleUndo(db, kept.id, 'cleared', null);
    else return kept;
  }
  return latest(db, key);
}

function heartbeat(db: Database, id: number, holder: string) {
  const timer = setInterval(() => {
    void renewLease(db, id, holder).catch(() => undefined);
  }, HEARTBEAT_MS);
  timer.unref?.();
  return () => clearInterval(timer);
}

const stillHeld = (db: Database, id: number, holder: string) =>
  renewLease(db, id, holder);

async function proposalIdOf(
  db: Database,
  key: RunKey,
  proposal: Proposal,
): Promise<number> {
  const [row] = await db
    .select({ id: proposals.id })
    .from(proposals)
    .where(
      and(
        eq(proposals.process, key.process),
        eq(proposals.readId, key.readId),
        eq(proposals.fingerprint, key.fingerprint),
        eq(proposals.proposedAt, new Date(proposal.at)),
      ),
    );
  if (!row) throw new Error('This run has no proposal kept.');
  return row.id;
}

function inTheWay(owner: DefinitionProcess, kept: Kept | null): string | null {
  if (!kept) return null;
  const { record } = kept;
  const { output } = owner.subject.data;
  if (record.status === 'pending')
    return kept.live ? stillWriting(owner, record) : unconfirmed(owner, record);
  if (!isStanding(record)) return null;
  if (undoMarked(record) && kept.live) return beingUndone(owner, record);
  return `This run has already written to the ${output!.tab} ${sourceOf(owner.subject.data).resource.singular}. Undo that first to write again.`;
}

export const DECIDED_SINCE =
  'A decision was changed while this write was being prepared. Look at the decisions again and write.';

export type WriteOutcome =
  | { kind: 'written'; application: Application }
  | { kind: 'refused'; prepared: Prepared };

export async function applyDecisions(
  owner: DefinitionProcess,
  set: DefinitionSet,
  read: KeptRead,
  fingerprint: string,
  proposal: Proposal,
  decisions: Record<string, DecisionMade>,
  acknowledged: string[],
  sheet: OutputSheet,
  through?: {
    runId: string;
    unchanged: (db: Database) => Promise<boolean>;
  },
  headers: Record<string, string> = {},
): Promise<WriteOutcome> {
  owner = profiledFor(owner, set);
  const { output } = owner.subject.data;
  if (!output) throw new Error('This process declares no output.');
  const db = await database();
  const key = keyOf(owner, read.id, fingerprint);
  const kept = await settled(db, owner, key, sheet);
  const prepared = await prepareWrite(
    owner,
    set,
    read,
    proposal,
    decisions,
    sheet,
    headers,
  );
  const inWay = inTheWay(owner, kept);
  if (inWay) prepared.problems.push(inWay);
  if (!prepared.block) prepared.problems.push('There is nothing to write.');
  const held = prepared.newlyFailing.filter(
    (failing) => !acknowledged.includes(failing.id),
  );
  if (prepared.problems.length || held.length || !prepared.block)
    return { kind: 'refused', prepared };

  const { block } = prepared;
  const pending: Application = {
    proposedAt: proposal.at,
    tab: output.tab,
    at: new Date().toISOString(),
    status: 'pending',
    error: null,
    undoneAt: null,
    range: block.range,
    before: block.before,
    after: block.after,
    changes: prepared.changes,
    decisions: prepared.decisions,
    ...(prepared.tabExists ? {} : { addsResource: true }),
  };
  const proposalId = await proposalIdOf(db, key, proposal);
  await ensureProcess(db, owner.id);
  const holder = randomUUID();
  const row = {
    key,
    readProcess: readProcessOf(owner),
    proposalId,
    runId: through?.runId ?? null,
    application: pending,
    holder,
  };
  let id: number;
  try {
    const claimed = through
      ? await db.transaction(async (tx) => {
          await lockRunKey(tx, key);
          return (await through.unchanged(tx)) ? insertRow(tx, row) : null;
        })
      : await insertRow(db, row);
    if (claimed === null) {
      prepared.problems.push(DECIDED_SINCE);
      return { kind: 'refused', prepared };
    }
    id = claimed;
  } catch (error) {
    if (!standsAlready(error)) throw error;
    prepared.problems.push(
      inTheWay(owner, await latest(db, key)) ?? unconfirmed(owner, pending),
    );
    return { kind: 'refused', prepared };
  }
  const stop = heartbeat(db, id, holder);
  try {
    let error: string | null = null;
    try {
      if (!prepared.tabExists) {
        if (!(await stillHeld(db, id, holder)))
          return await lost(db, owner, key, id, null);
        await sheet.addTab(output.tab);
      }
      if (!(await stillHeld(db, id, holder)))
        return await lost(db, owner, key, id, null);
      await sheet.writeRange(output.tab, block.range, block.after);
    } catch (caught) {
      error = caught instanceof Error ? caught.message : 'The write failed.';
    }
    let back: unknown[][] | null;
    try {
      back = await sheet.readTab(output.tab);
    } catch {
      const unread: Application = { ...pending, error };
      if (!(await leavePending(db, id, error, holder)))
        return await lost(db, owner, key, id, null);
      return { kind: 'written', application: unread };
    }
    const status = landed(pending, back, owner.subject.data);
    const application: Application = {
      ...pending,
      status,
      error: error ?? (status === 'verified' ? null : READ_BACK_DIFFERS),
    };
    if (await settleWrite(db, id, { status, error: application.error }, holder))
      return { kind: 'written', application };
    return await lost(db, owner, key, id, application);
  } finally {
    stop();
    await releaseLease(db, id, holder).catch(() => undefined);
  }
}

async function lost(
  db: Database,
  owner: DefinitionProcess,
  key: RunKey,
  id: number,
  readBack: Application | null,
): Promise<WriteOutcome> {
  const kept = recordOf(key, (await rowById(db, id))!);
  if (!readBack || kept.status !== 'failed' || readBack.status === 'failed')
    return { kind: 'written', application: kept };
  const [scope] = await db
    .select({
      readProcess: applications.readProcess,
      proposalId: applications.proposalId,
      runId: applications.runId,
    })
    .from(applications)
    .where(eq(applications.id, id));
  try {
    await insertRow(db, {
      key,
      readProcess: scope!.readProcess,
      proposalId: scope!.proposalId,
      runId: scope!.runId,
      application: readBack,
      holder: null,
    });
  } catch (error) {
    if (!standsAlready(error)) throw error;
    throw new Error(
      `This write landed after it was recorded as failed, and another write of this run began since. Check the ${readBack.tab} ${sourceOf(owner.subject.data).resource.singular} by hand.`,
    );
  }
  return { kind: 'written', application: readBack };
}

export type UndoOutcome =
  | { kind: 'undone'; application: Application }
  | { kind: 'refused'; problem: string };

export async function undoApplication(
  owner: DefinitionProcess,
  readId: string,
  fingerprint: string,
  sheet: OutputSheet,
): Promise<UndoOutcome> {
  const db = await database();
  const key = keyOf(owner, readId, fingerprint);
  const found = await latest(db, key);
  let kept = await settled(db, owner, key, sheet);
  if (
    kept &&
    found?.record.status !== 'undone' &&
    kept.record.status === 'undone'
  )
    return { kind: 'undone', application: kept.record };
  if (kept && !kept.live && undoMarked(kept.record)) {
    await sheet.readTab(kept.record.tab);
    kept = await settled(db, owner, key, sheet);
    if (kept?.record.status === 'undone')
      return { kind: 'undone', application: kept.record };
  }
  const refusal = undoRefusal(owner, kept);
  if (refusal) return { kind: 'refused', problem: refusal };
  const { id, record: last } = kept!;
  const { data } = owner.subject;
  const { singular } = sourceOf(data).resource;
  const grid = await sheet.readTab(last.tab);
  if (!grid || !sameBlock(last.after, cellsOfBlock(grid, last, data)))
    return {
      kind: 'refused',
      problem: `The ${last.tab} ${singular} has changed since this was written, so undoing it could overwrite someone's work. Change it by hand.`,
    };
  const undoing: Application = {
    ...last,
    undoStartedAt: new Date().toISOString(),
  };
  const holder = randomUUID();
  if (!(await markUndo(db, id, undoing.undoStartedAt!, holder)))
    return {
      kind: 'refused',
      problem:
        undoRefusal(owner, await latest(db, key)) ?? beingUndone(owner, last),
    };
  const stop = heartbeat(db, id, holder);
  try {
    if (!(await stillHeld(db, id, holder)))
      return {
        kind: 'refused',
        problem:
          undoRefusal(owner, await latest(db, key)) ?? beingUndone(owner, last),
      };
    await sheet.writeRange(last.tab, last.range, last.before);
    const back = await sheet.readTab(last.tab);
    if (!back || !sameBlock(last.before, cellsOfBlock(back, last, data)))
      return {
        kind: 'refused',
        problem: `The ${last.tab} ${singular} did not read back as it was before the write. Check it by hand.`,
      };
    const application: Application = {
      ...undoing,
      status: 'undone',
      undoneAt: new Date().toISOString(),
    };
    if (
      (await settleUndo(db, id, { undoneAt: application.undoneAt! }, holder)) ||
      (await undoneUnmarked(db, id, application.undoneAt!))
    )
      return { kind: 'undone', application };
    const now = recordOf(key, (await rowById(db, id))!);
    return now.status === 'undone'
      ? { kind: 'undone', application: now }
      : {
          kind: 'refused',
          problem: beingUndone(owner, now),
        };
  } finally {
    stop();
    await releaseLease(db, id, holder).catch(() => undefined);
  }
}

function undoRefusal(
  owner: DefinitionProcess,
  kept: Kept | null,
): string | null {
  if (kept?.record.status === 'pending')
    return kept.live
      ? stillWriting(owner, kept.record)
      : unconfirmed(owner, kept.record);
  if (!kept || !isStanding(kept.record)) return 'There is no write to undo.';
  if (undoMarked(kept.record))
    return kept.live
      ? beingUndone(owner, kept.record)
      : unconfirmed(owner, kept.record);
  return null;
}
