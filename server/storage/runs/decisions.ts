import 'server-only';

import { and, desc, eq, ne } from 'drizzle-orm';
import { z } from 'zod';

import { stillWriting } from '@/lib/engine/apply';
import {
  checkVerdictsSchema,
  type CheckVerdict,
  type DefinitionProcess,
  type Verdict,
} from '@/lib/engine/types';

import { database, type Database } from '@/server/db/client';
import { recordDecisions } from '@/server/db/schema';

import { latestRow } from '@/server/storage/writes/application-rows';
import { recordOf } from '@/server/storage/writes/applications';
import { Refused } from '@/server/storage/refused';
import { lockRunKey, type RunKey } from '@/server/storage/run-key';
import { parseStored } from '@/server/storage/stored';

export type Kind = 'approve' | 'change' | 'reject';

export type KeptDecision = {
  kind: Kind;
  values: Record<string, number> | null;
  verdict: Verdict | null;
  checks: CheckVerdict[] | null;
  actor: string | null;
  at: string;
};

export type NewEvent = {
  recordKey: string;
  kind: Kind | 'withdraw';
  values: Record<string, number> | null;
  verdict: Verdict | null;
  checks: CheckVerdict[] | null;
};

export type DecidedOn = { process: string; runId: string; proposalId: number };

const valuesSchema = z.record(z.string(), z.number());

const ofProposal = ({ process, runId, proposalId }: DecidedOn) =>
  and(
    eq(recordDecisions.process, process),
    eq(recordDecisions.runId, runId),
    eq(recordDecisions.proposalId, proposalId),
  );

export async function currentDecisions(
  on: DecidedOn,
  db?: Database,
): Promise<Record<string, KeptDecision>> {
  db ??= await database();
  const latest = await db
    .selectDistinctOn([recordDecisions.recordKey], {
      recordKey: recordDecisions.recordKey,
      kind: recordDecisions.kind,
      values: recordDecisions.values,
      verdict: recordDecisions.verdict,
      checks: recordDecisions.checks,
      actor: recordDecisions.actor,
      decidedAt: recordDecisions.decidedAt,
    })
    .from(recordDecisions)
    .where(ofProposal(on))
    .orderBy(recordDecisions.recordKey, desc(recordDecisions.id));
  const where = (key: string) =>
    `The decision on ${key} in run ${on.process}/${on.runId}`;
  return Object.fromEntries(
    latest.flatMap((event) =>
      event.kind === 'withdraw'
        ? []
        : [
            [
              event.recordKey,
              {
                kind: event.kind as Kind,
                values:
                  event.values === null
                    ? null
                    : parseStored(
                        event.values,
                        valuesSchema,
                        where(event.recordKey),
                      ),
                verdict: event.verdict as Verdict | null,
                checks:
                  event.checks === null
                    ? null
                    : parseStored(
                        event.checks,
                        checkVerdictsSchema,
                        where(event.recordKey),
                      ),
                actor: event.actor,
                at: event.decidedAt.toISOString(),
              } satisfies KeptDecision,
            ],
          ],
    ),
  );
}

export async function decidedOnEarlier(on: DecidedOn): Promise<boolean> {
  const [row] = await (
    await database()
  )
    .select({ id: recordDecisions.id })
    .from(recordDecisions)
    .where(
      and(
        eq(recordDecisions.process, on.process),
        eq(recordDecisions.runId, on.runId),
        ne(recordDecisions.proposalId, on.proposalId),
      ),
    )
    .limit(1);
  return row !== undefined;
}

const already = (current: KeptDecision | undefined, event: NewEvent) =>
  event.kind === 'withdraw'
    ? current === undefined
    : current?.kind === event.kind &&
      JSON.stringify(current.values) === JSON.stringify(event.values);

export async function appendDecisions(
  owner: DefinitionProcess,
  key: RunKey,
  on: DecidedOn,
  events: NewEvent[],
  actor: string | null,
): Promise<Record<string, KeptDecision>> {
  const db = await database();
  return db.transaction(async (tx) => {
    await lockRunKey(tx, key);
    const latest = await latestRow(tx, key);
    if (latest?.status === 'pending' && latest.live)
      throw new Refused(stillWriting(owner, recordOf(key, latest)));
    const current = await currentDecisions(on, tx);
    const fresh = events.filter(
      (event) => !already(current[event.recordKey], event),
    );
    if (!fresh.length) return current;
    await tx.insert(recordDecisions).values(
      fresh.map((event) => ({
        process: on.process,
        runId: on.runId,
        proposalId: on.proposalId,
        recordKey: event.recordKey,
        kind: event.kind,
        values: event.values,
        verdict: event.verdict,
        checks: event.checks,
        actor,
      })),
    );
    return currentDecisions(on, tx);
  });
}
