import 'server-only';

import { complete } from '@/lib/engine/types';
import { draftProgressByHash } from '@/server/jobs/draft';
import { proposalProgress } from '@/server/jobs/proposal';
import { currentProposalOf, runKeyOf } from '@/server/storage/reads/proposals';
import { versionByHash } from '@/server/storage/rules/instructions';
import { loadSet } from '@/server/storage/rules/rulebooks';
import { type KeptRun, listRuns } from '@/server/storage/runs/runs';

import { runProcess, type RunProcess } from './kept-processes';

export type RunActivity =
  { working: true } | { working: false; at: string; stopped?: true };

export type ListedRun = KeptRun & { activity?: RunActivity };

export async function listedRuns(
  process: string,
  options: { discarded?: boolean } = {},
): Promise<ListedRun[]> {
  const runs = await listRuns(process, options);
  const activities = await runActivities(runProcess(process), runs);
  return runs.map((run) => {
    const activity = activities.get(run.id);
    return activity ? { ...run, activity } : run;
  });
}

type Asked = { running: boolean; error: string | null } | null;

export async function runActivities(
  kept: RunProcess,
  runs: KeptRun[],
): Promise<Map<string, RunActivity>> {
  const activities = new Map<string, RunActivity>();
  if (kept.runs.evaluation !== 'rules') return activities;
  const owner = kept.runs.definitions;
  const asked = new Map<string, Promise<Asked>>();
  const progressOf = (key: string, ask: () => Promise<Asked>) => {
    if (!asked.has(key))
      asked.set(
        key,
        ask().catch(() => null),
      );
    return asked.get(key)!;
  };
  const rulesUndone = async (run: KeptRun) => {
    const version = await versionByHash(kept, run.instructions.hash);
    if (!version) return false;
    const set = await loadSet(
      owner,
      run.ownRulebook ? { text: version.text, run: run.id } : version.text,
    );
    return !set || !complete(set);
  };
  const proposalUndone = async (run: KeptRun) =>
    !(await currentProposalOf(runKeyOf(owner, run.readId!, run.rulebook!)));
  await Promise.all(
    runs
      .filter((run) => run.status === 'running' && run.discardedAt === null)
      .map(async (run) => {
        const at =
          run.readId === null
            ? 'read'
            : run.rulebook === null
              ? 'rules'
              : 'propose';
        const progress =
          at === 'rules'
            ? await progressOf(
                `drafts:${run.instructions.hash}:${run.ownRulebook ? run.id : ''}`,
                () =>
                  draftProgressByHash(
                    owner,
                    run.instructions.hash,
                    run.ownRulebook ? run.id : null,
                  ),
              )
            : at === 'propose' && run.readId && run.rulebook
              ? await progressOf(
                  `proposals:${run.readId}:${run.rulebook}`,
                  () => proposalProgress(owner, run.readId!, run.rulebook!),
                )
              : null;
        if (progress?.running) {
          activities.set(run.id, { working: true });
          return;
        }
        const stopped =
          Boolean(progress?.error) &&
          (await (
            at === 'rules' ? rulesUndone(run) : proposalUndone(run)
          ).catch(() => false));
        activities.set(
          run.id,
          stopped
            ? { working: false, at, stopped: true }
            : { working: false, at },
        );
      }),
  );
  return activities;
}
