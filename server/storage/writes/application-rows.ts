import 'server-only';

import {
  and,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  or,
  sql,
} from 'drizzle-orm';

import type { Application } from '@/lib/engine/types';
import type { Database } from '@/server/db/client';
import { applications, proposals } from '@/server/db/schema';

import type { RunKey } from '@/server/storage/run-key';

export const HEARTBEAT_MS = 15_000;
export const LEASE_MS = 60_000;

const lapsed = sql`(${applications.holder} is null or ${applications.heartbeatAt} < now() - make_interval(secs => ${LEASE_MS / 1000}))`;

const ofKey = (key: RunKey) =>
  and(
    eq(applications.process, key.process),
    eq(applications.readId, key.readId),
    eq(applications.fingerprint, key.fingerprint),
  );

const COLUMNS = {
  id: applications.id,
  proposedAt: proposals.proposedAt,
  resource: applications.resource,
  writtenAt: applications.writtenAt,
  status: applications.status,
  error: applications.error,
  undoneAt: applications.undoneAt,
  range: applications.range,
  before: applications.before,
  after: applications.after,
  changes: applications.changes,
  decisions: applications.decisions,
  addsResource: applications.addsResource,
  undoStartedAt: applications.undoStartedAt,
  live: sql<boolean>`not ${lapsed}`,
};

export type Row = {
  id: number;
  proposedAt: Date;
  resource: string;
  writtenAt: Date;
  status: string;
  error: string | null;
  undoneAt: Date | null;
  range: string;
  before: unknown;
  after: unknown;
  changes: unknown;
  decisions: unknown;
  addsResource: boolean | null;
  undoStartedAt: Date | null;
  live: boolean;
};

const selectRows = (db: Database) =>
  db
    .select(COLUMNS)
    .from(applications)
    .innerJoin(
      proposals,
      and(
        eq(proposals.process, applications.process),
        eq(proposals.id, applications.proposalId),
      ),
    );

export async function latestRow(db: Database, key: RunKey) {
  const [row] = await selectRows(db)
    .where(ofKey(key))
    .orderBy(desc(applications.id))
    .limit(1);
  return (row as Row | undefined) ?? null;
}

export async function rowsOfKey(db: Database, key: RunKey) {
  return (await selectRows(db)
    .where(ofKey(key))
    .orderBy(applications.id)) as Row[];
}

export async function rowById(db: Database, id: number) {
  const [row] = await selectRows(db).where(eq(applications.id, id));
  return (row as Row | undefined) ?? null;
}

export async function latestOfProcess(db: Database, process: string) {
  const [row] = await selectRows(db)
    .where(eq(applications.process, process))
    .orderBy(desc(applications.writtenAt), desc(applications.id))
    .limit(1);
  return (row as Row | undefined) ?? null;
}

export type NewRow = {
  key: RunKey;
  readProcess: string;
  proposalId: number;
  runId: string | null;
  application: Application;
  holder: string | null;
};

const asDate = (iso: string | null | undefined) =>
  iso === null || iso === undefined ? null : new Date(iso);

export async function insertRow(db: Database, row: NewRow): Promise<number> {
  const { application: a } = row;
  const [inserted] = await db
    .insert(applications)
    .values({
      process: row.key.process,
      readProcess: row.readProcess,
      readId: row.key.readId,
      fingerprint: row.key.fingerprint,
      proposalId: row.proposalId,
      runId: row.runId,
      status: a.status,
      resource: a.tab,
      range: a.range,
      writtenAt: new Date(a.at),
      error: a.error,
      undoneAt: asDate(a.undoneAt),
      undoStartedAt: asDate(a.undoStartedAt),
      addsResource: a.addsResource ?? null,
      before: a.before,
      after: a.after,
      changes: a.changes,
      decisions: a.decisions,
      holder: row.holder,
      heartbeatAt: row.holder ? sql`now()` : null,
    })
    .returning({ id: applications.id });
  return inserted!.id;
}

export const standsAlready = (error: unknown) => {
  const cause = (error as { cause?: { code?: unknown } } | null)?.cause;
  return (
    (cause?.code ?? (error as { code?: unknown } | null)?.code) === '23505'
  );
};

const released = { holder: null, heartbeatAt: null };

const changed = async (query: Promise<{ id: number }[]>): Promise<boolean> =>
  (await query).length > 0;

export const settleWrite = (
  db: Database,
  id: number,
  settled: { status: 'verified' | 'mismatch' | 'failed'; error: string | null },
  holder: string | null,
) =>
  changed(
    db
      .update(applications)
      .set({ ...settled, ...released })
      .where(
        and(
          eq(applications.id, id),
          eq(applications.status, 'pending'),
          holder === null ? lapsed : eq(applications.holder, holder),
        ),
      )
      .returning({ id: applications.id }),
  );

export const leavePending = (
  db: Database,
  id: number,
  error: string | null,
  holder: string,
) =>
  changed(
    db
      .update(applications)
      .set({ error, ...released })
      .where(
        and(
          eq(applications.id, id),
          eq(applications.status, 'pending'),
          eq(applications.holder, holder),
        ),
      )
      .returning({ id: applications.id }),
  );

const STANDING = ['verified', 'mismatch'];

export const markUndo = (
  db: Database,
  id: number,
  at: string,
  holder: string,
) =>
  changed(
    db
      .update(applications)
      .set({ undoStartedAt: new Date(at), holder, heartbeatAt: sql`now()` })
      .where(
        and(
          eq(applications.id, id),
          inArray(applications.status, STANDING),
          isNull(applications.undoStartedAt),
          lapsed,
        ),
      )
      .returning({ id: applications.id }),
  );

export const settleUndo = (
  db: Database,
  id: number,
  outcome: { undoneAt: string } | 'cleared',
  holder: string | null,
) =>
  changed(
    db
      .update(applications)
      .set(
        outcome === 'cleared'
          ? { undoStartedAt: null, ...released }
          : {
              status: 'undone',
              undoneAt: new Date(outcome.undoneAt),
              ...released,
            },
      )
      .where(
        and(
          eq(applications.id, id),
          inArray(applications.status, STANDING),
          isNotNull(applications.undoStartedAt),
          holder === null ? lapsed : eq(applications.holder, holder),
        ),
      )
      .returning({ id: applications.id }),
  );

export const undoneUnmarked = (db: Database, id: number, undoneAt: string) =>
  changed(
    db
      .update(applications)
      .set({ status: 'undone', undoneAt: new Date(undoneAt), ...released })
      .where(
        and(
          eq(applications.id, id),
          inArray(applications.status, STANDING),
          or(isNull(applications.undoStartedAt), lapsed),
        ),
      )
      .returning({ id: applications.id }),
  );

export const renewLease = (db: Database, id: number, holder: string) =>
  changed(
    db
      .update(applications)
      .set({ heartbeatAt: sql`now()` })
      .where(and(eq(applications.id, id), eq(applications.holder, holder)))
      .returning({ id: applications.id }),
  );

export const releaseLease = async (
  db: Database,
  id: number,
  holder: string,
) => {
  await db
    .update(applications)
    .set(released)
    .where(and(eq(applications.id, id), eq(applications.holder, holder)));
};
