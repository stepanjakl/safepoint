import 'server-only';

import type { Definition, DefinitionProcess } from '@/lib/engine/types';
import { hashOf } from '@/lib/engine/fingerprint';
import { fitting } from '@/lib/engine/records';
import { findDefinitions } from '@/server/operations/find';
import { writeAgreed } from '@/server/operations/write';
import {
  loadSet,
  ownerToDraft,
  type RulebookAt,
} from '@/server/storage/rules/rulebooks';

import { inStep, instructionsOf, readOf, settle } from './in-step';
import { standInsFor } from './stand-ins';
import type { DraftFind, DraftRun, Found, Outcome } from './types';

const STARTING = { step: '', error: null, running: true, writing: null };

const hashOfRun = (run: DraftRun) => run.instructions ?? run.job.key;

async function opened(run: DraftRun) {
  const { owner, text } = await instructionsOf(run.job.process, hashOfRun(run));
  const read = await readOf(run.job.process, run.readId);
  fitting(read, owner.subject.data);
  const asking = { model: run.model, resolve: standInsFor(run.holder) };
  const at: RulebookAt = run.rulebookRun
    ? { text, run: run.rulebookRun }
    : text;
  return { owner, at, read, asking };
}

const context = (run: DraftRun) => ({
  instructionsHash: hashOfRun(run),
  readId: run.readId,
  ...(run.rulebookRun ? { runId: run.rulebookRun } : {}),
});

export function find(run: DraftFind): Promise<Outcome<Found[]>> {
  return inStep(
    run,
    context(run),
    STARTING,
    async (_progress, _note, record) => {
      const { owner, at, read, asking } = await opened(run);
      const kept = await loadSet(owner, at);
      const set =
        kept && Date.parse(kept.foundAt) >= run.since
          ? kept
          : await findDefinitions(
              await ownerToDraft(owner),
              at,
              run.version,
              read,
              { ...asking, record },
            );
      return set.definitions.map(({ id, name }) => ({ id, name }));
    },
  );
}

const writtenOf = (d: Definition | undefined) =>
  hashOf(
    JSON.stringify(
      d && [
        d.formula,
        d.problem,
        d.model,
        d.examples,
        d.agreement ?? null,
        d.approvedAt,
        d.deniedAt,
      ],
    ),
  );

export async function writtenNow(
  owner: DefinitionProcess,
  at: RulebookAt,
  id: string,
): Promise<string> {
  const set = await loadSet(owner, at);
  return writtenOf(set?.definitions.find((d) => d.id === id));
}

const FOUND = writtenOf({
  formula: null,
  problem: null,
  model: null,
  examples: [],
  approvedAt: null,
  deniedAt: null,
} as unknown as Definition);

export function write(
  run: DraftRun,
  found: Found,
  at: { index: number; of: number } | null,
  before: string | null,
): Promise<Outcome<null>> {
  return inStep(run, context(run), STARTING, async (progress, note, record) => {
    progress.writing = found.id;
    const { owner, at: place, read, asking } = await opened(run);
    if ((await writtenNow(owner, place, found.id)) !== (before ?? FOUND))
      return null;
    await writeAgreed(
      at ? await ownerToDraft(owner) : owner,
      place,
      read,
      found.id,
      {
        ...asking,
        record,
        onRun: async (write) => {
          const again = write > 1 ? `, write ${write}` : '';
          progress.step = at
            ? `Writing ${at.index + 1} of ${at.of}: ${found.name}${again}…`
            : `Writing it again${again}…`;
          await note();
        },
      },
    );
    return null;
  });
}

export function end(
  run: DraftRun,
  { step, error }: { step: string | null; error: string | null },
): Promise<void> {
  return settle(run, STARTING, (progress) => {
    if (step) progress.step = step;
    progress.error = error;
    progress.writing = null;
  });
}
