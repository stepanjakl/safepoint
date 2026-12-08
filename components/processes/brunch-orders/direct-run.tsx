'use client';

import dynamic from 'next/dynamic';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { inferRouterOutputs } from '@trpc/server';
import { useEffect, useEffectEvent, useRef, useState } from 'react';

import {
  useRunSelection,
  type LiveRun,
  type RunSelection,
} from '@/components/app-shell/runs/run-selection';
import {
  MODEL_RUN_PROGRESS,
  useRunProgress,
} from '@/components/app-shell/runs/run-progress';
import { useRunRestoration } from '@/components/app-shell/runs/run-readiness';
import { useWorkingFavicon } from '@/components/app-shell/runs/working-favicon';
import {
  ModelRunThread,
  type ModelRunActions,
  type ModelRunView,
} from '@/components/app-shell/thread/model-run-thread';
import {
  runReadOf,
  useRunRead,
  type RunRead,
} from '@/components/engine/read-step';
import { saidBy } from '@/components/engine/trial-parts';
import type { CheckReply, Decision } from '@/components/engine/propose/types';
import { useDecisions } from '@/components/engine/propose/use-decisions';
import { useProposal } from '@/components/engine/propose/use-proposal';
import { needsPerson } from '@/components/engine/propose/verdict';
import { useTRPC } from '@/components/trpc/provider';
import { failureText } from '@/components/trpc/failure';
import { AlertBox } from '@/components/ui/alert-box';
import { Reveal } from '@/components/ui/reveal';
import { Button } from '@/components/ui/button';
import type { Application } from '@/lib/engine/types';
import { SHEET_USE, SUBJECT } from '@/lib/processes/brunch-orders/data';
import type { ProcessSummary, RunTrigger } from '@/lib/shell/model';
import {
  subjectFromTab,
  type ModelRunFacts,
  type ModelRunStage,
} from '@/lib/shell/model-run';
import { runDay, runTime } from '@/lib/shell/run-time';
import { SOURCE_KINDS, sourceById } from '@/lib/sources/model';
import { motionTime } from '@/lib/ui/motion-time';
import type { AppRouter } from '@/server/api/root';

import { prefersReducedMotion } from '@/lib/ui/motion';

const DirectMockRun = dynamic(
  () => import('./direct-mock-run').then((module) => module.DirectMockRun),
  { loading: () => null },
);

type ApplyReplies = inferRouterOutputs<AppRouter>['application'];
type ApplyReply =
  ApplyReplies['preview'] | ApplyReplies['write'] | ApplyReplies['undo'];
type Preview = Extract<ApplyReply, { kind: 'preview' }>;

export function DirectOrdersRun({ process }: { process: ProcessSummary }) {
  const selection = useRunSelection();
  const live = selection?.live;
  if (!live || !selection) return null;
  if (live.mock)
    return (
      <DirectMockRun
        key={live.run.id}
        runId={live.run.id}
        selection={selection}
      />
    );
  return (
    <DirectThread
      key={live.run.id}
      process={process}
      live={live}
      selection={selection}
    />
  );
}

function DirectThread({
  live,
  selection,
}: {
  process: ProcessSummary;
  live: LiveRun;
  selection: RunSelection;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { kept, text } = live;
  const sourceKind = sourceById(SHEET_USE.source)?.kind ?? 'google-sheets';

  const { restoring, reopened, finishRestoring } = useRunRestoration(
    kept.readId,
  );
  const [startingBeat, setStartingBeat] = useState(
    () =>
      !reopened &&
      (typeof matchMedia === 'undefined' || !prefersReducedMotion()),
  );
  useEffect(() => {
    if (!startingBeat) return;
    const timer = setTimeout(() => setStartingBeat(false), motionTime(1600));
    return () => clearTimeout(timer);
  }, [startingBeat]);

  const [taken, setTaken] = useState<RunRead | null>(null);
  const [readFailure, setReadFailure] = useState<string | null>(null);
  const saved = useRunRead(kept.readId);
  const read = taken && taken.id !== kept.readId ? taken : saved.read;
  const readId = read?.id ?? kept.readId;
  const keepRead = useMutation(trpc.read.keep.mutationOptions());
  const readFromLive = () => {
    setReadFailure(null);
    void keepRead
      .mutateAsync({ source: 'live' })
      .then((response) => {
        queryClient.setQueryData(
          trpc.read.summary.queryKey({ id: response.id }),
          response,
        );
        const next = runReadOf(response);
        setTaken(next);
        selection.record(kept.id, { readId: next.id }).catch(() => {
          setTaken(null);
        });
      })
      .catch((error: unknown) => {
        setReadFailure(saidBy(error) ?? 'The read failed.');
      });
  };
  const askedRead = useRef(false);
  const readNow = useEffectEvent(readFromLive);
  useEffect(() => {
    if (readId || saved.error || askedRead.current) return;
    askedRead.current = true;
    readNow();
  }, [readId, saved.error]);

  const unfit = read?.problems ?? [];
  const canPropose =
    read !== undefined && unfit.length === 0 && kept.readId === read.id;

  const hasSavedRead = kept.readId !== null;
  const runInput = {
    text,
    readId: readId ?? '',
    evaluation: 'model' as const,
  };
  const {
    asked: proposalAsked,
    start: startProposal,
    answer,
    shown,
    proposal,
    running: proposing,
  } = useProposal(runInput, {
    enabled: canPropose || hasSavedRead,
    staleTime: 0,
    gcTime: 0,
    evaluation: 'model',
  });

  const autoProposed = useRef(false);
  const proposeNow = useEffectEvent(() =>
    startProposal.mutate({ ...runInput, runId: kept.id }),
  );
  useEffect(() => {
    if (
      !canPropose ||
      autoProposed.current ||
      answer?.kind !== 'proposal' ||
      answer.proposal ||
      answer.progress
    )
      return;
    autoProposed.current = true;
    proposeNow();
  }, [canPropose, answer]);

  const decidedOn = {
    process: 'brunch-orders-direct' as const,
    runId: kept.id,
  };
  const [announced, setAnnounced] = useState('');
  const [decideError, setDecideError] = useState<string | null>(null);
  const {
    asked: decidedAsked,
    heldNow,
    decisions,
    decide: decideOn,
  } = useDecisions({
    run: decidedOn,
    proposedAt: proposal?.at,
    enabled: canPropose || hasSavedRead,
    staleTime: 0,
    onRefused: (refusal) => {
      if ('error' in refusal) setDecideError(refusal.error);
    },
  });

  const decide = (changes: Record<string, Decision | null>, words: string) => {
    if (!proposal) return;
    setDecideError(null);
    decideOn(changes);
    setAnnounced(words);
  };

  const records = proposal ? Object.entries(proposal.records) : [];
  const totalRecords = records.length;
  const needYou = records.filter(
    ([key, one]) => !decisions[key] && needsPerson(one.verdict),
  ).length;
  const decidedCount = Object.keys(decisions).length;
  const heldDecidedCount = Object.keys(heldNow).length;
  const allDecided = totalRecords > 0 && heldDecidedCount === totalRecords;

  const previewing = useMutation(trpc.application.preview.mutationOptions());
  const writing = useMutation(
    trpc.application.write.mutationOptions({ retry: false }),
  );
  const undoing = useMutation(
    trpc.application.undo.mutationOptions({ retry: false }),
  );
  const [preview, setPreview] = useState<Preview | null>(null);
  const [application, setApplication] = useState<Application | null>(null);
  const [applyFailure, setApplyFailure] = useState<string | null>(null);
  const [acting, setActing] = useState(false);

  const handleApplyReply = (reply: ApplyReply) => {
    setApplyFailure(null);
    if (reply.kind === 'stale') {
      setPreview(null);
      setApplyFailure(
        'The saved decisions need to be reviewed again before writing.',
      );
      return;
    }
    if (reply.kind === 'preview') setPreview(reply);
    setApplication(reply.application);
  };
  const latestPreview = useRef(0);
  const askPreview = () => {
    const at = ++latestPreview.current;
    void previewing
      .mutateAsync(decidedOn)
      .then((reply) => {
        if (at === latestPreview.current) handleApplyReply(reply);
      })
      .catch((error: unknown) => {
        if (at === latestPreview.current)
          setApplyFailure(saidBy(error) ?? 'The request failed.');
      });
  };
  const decidedKey = JSON.stringify(
    Object.entries(heldNow).map(([key, one]) => [key, one.at]),
  );
  const previewNow = useEffectEvent(askPreview);
  useEffect(() => {
    if (!allDecided) return;
    previewNow();
  }, [allDecided, decidedKey]);

  const onWrite = (acknowledged: string[]) => {
    setActing(true);
    void writing
      .mutateAsync({ ...decidedOn, acknowledged })
      .then((reply) => {
        handleApplyReply(reply);
        setActing(false);
      })
      .catch((error: unknown) => {
        setApplyFailure(saidBy(error) ?? 'The write failed.');
        setActing(false);
      });
  };
  const onUndo = () => {
    setActing(true);
    void undoing
      .mutateAsync(decidedOn)
      .then((reply) => {
        handleApplyReply(reply);
        setActing(false);
        if (reply.kind === 'applied') askPreview();
      })
      .catch((error: unknown) => {
        setApplyFailure(saidBy(error) ?? 'The undo failed.');
        setActing(false);
      });
  };

  const proposalFailure =
    (startProposal.error ? failureText(startProposal.error) : null) ??
    (!proposing ? (shown?.progress?.error ?? null) : null);
  const loadError = proposalAsked.error ?? decidedAsked.error;
  const loadFailure =
    saved.error ?? (loadError ? failureText(loadError) : null);
  const loadAgain = () => {
    if (saved.error) saved.retry();
    if (proposalAsked.error) void proposalAsked.refetch();
    if (decidedAsked.error) void decidedAsked.refetch();
  };

  const standing =
    application &&
    (application.status === 'verified' || application.status === 'mismatch');
  const unconfirmed = application?.status === 'pending';
  const changes =
    standing || unconfirmed ? application.changes : (preview?.changes ?? []);
  const writeProblems = [
    ...(preview?.notWritable ? [preview.notWritable] : []),
    ...(preview?.problems ?? []),
  ];

  const stage: ModelRunStage = startingBeat
    ? 'starting'
    : !read && readFailure && !keepRead.isPending
      ? 'stopped'
      : !read || !canPropose
        ? unfit.length > 0
          ? 'evaluating'
          : 'reading'
        : !proposal && proposalFailure && !proposing && !startProposal.isPending
          ? 'stopped'
          : !proposal || proposing || startProposal.isPending
            ? 'evaluating'
            : !allDecided
              ? decidedCount > 0
                ? 'reviewing'
                : 'awaiting_review'
              : writing.isPending
                ? 'committing'
                : application?.status === 'mismatch'
                  ? 'intervention'
                  : application?.status === 'verified'
                    ? 'committed'
                    : 'ready_to_commit';

  const readDone =
    read !== undefined || saved.error !== null || readFailure !== null;
  const proposalDone =
    !readDone ||
    unfit.length > 0 ||
    saved.error !== null ||
    proposalAsked.isFetched;
  const decisionsDone = !proposalDone || !proposal || decidedAsked.isFetched;
  const applicationDone =
    !decisionsDone ||
    !allDecided ||
    preview !== null ||
    application !== null ||
    applyFailure !== null;
  const settled = readDone && proposalDone && decisionsDone && applicationDone;
  if (restoring && settled) finishRestoring();

  useWorkingFavicon(
    !restoring &&
      (stage === 'reading' || stage === 'evaluating' || stage === 'committing'),
  );

  const noChanges =
    allDecided &&
    preview !== null &&
    changes.length === 0 &&
    writeProblems.length === 0 &&
    !applyFailure;
  const progress = unconfirmed
    ? 'held'
    : noChanges
      ? 'completed'
      : MODEL_RUN_PROGRESS[stage];
  const known = settled && loadFailure === null;
  useRunProgress(
    selection,
    kept.id,
    kept.status,
    restoring || !known ? null : progress,
  );

  const stopped: ModelRunFacts['stopped'] =
    stage !== 'stopped'
      ? null
      : !read
        ? { at: 'sources', reason: readFailure ?? 'The read failed.' }
        : {
            at: 'evaluation',
            reason: proposalFailure ?? 'No proposal came back.',
          };

  const sourceNoun = SOURCE_KINDS[sourceKind].noun;
  const recordNoun = subjectFromTab(read?.tabs[0]?.name);
  const view: ModelRunView = {
    stage,
    facts: {
      requestLabel: `${runDay(live.run.startedAt)} · ${runTime(live.run.startedAt)}`,
      trigger: (kept.trigger as RunTrigger) ?? 'manual',
      subject: {
        ...recordNoun,
        field: SUBJECT.proposal[0]?.label ?? 'value',
      },
      sources: 1,
      tabs: read?.tabs.length ?? 0,
      unfit,
      records: totalRecords,
      needYou,
      decided: decidedCount,
      writes: changes.length,
      output: SUBJECT.data.output?.tab ?? `the ${sourceNoun}`,
      stopped,
      mismatch:
        application?.status === 'mismatch'
          ? (application.error ??
            `The ${sourceNoun} reads back differently from what was written.`)
          : null,
    },
    fields: SUBJECT.proposal,
    instructions: {
      version: kept.instructions.version,
      text,
      note: kept.additionalInstructions,
      modelPlan: kept.modelPlan,
    },
    sourceKind,
    read: read ?? null,
    activity: shown?.progress?.activity ?? null,
    review:
      proposal && shown
        ? {
            proposal,
            names: shown.names,
            decisions,
          }
        : null,
    write: allDecided
      ? {
          outputs: read
            ? [
                {
                  id: 'orders',
                  kind: sourceKind,
                  title: read.title ?? 'Source',
                  key: SUBJECT.data.output?.key ?? 'Record',
                  url: read.url,
                  resourceIds: read.tabIds,
                  changes,
                },
              ]
            : [],
          problems: writeProblems,
          error: applyFailure,
          held: preview?.newlyFailing,
          applicationStatus: application?.status,
          preview: preview
            ? { tab: preview.tab, tabExists: preview.tabExists }
            : undefined,
          noChanges,
          writtenAt: application?.status === 'verified' ? application.at : null,
        }
      : null,
  };

  const onCheck = async (
    key: string,
    values: Record<string, number>,
  ): Promise<CheckReply | null> => {
    try {
      return await queryClient.fetchQuery(
        trpc.propose.check.queryOptions({ ...runInput, key, values }),
      );
    } catch {
      return null;
    }
  };

  const actions: ModelRunActions = {
    onDecide: decide,
    onCheck,
    onRetry:
      stopped?.at === 'sources'
        ? readFromLive
        : stopped?.at === 'evaluation'
          ? () => startProposal.mutate({ ...runInput, runId: kept.id })
          : undefined,
    onStartMock: selection.startMock
      ? () => void selection.startMock?.()
      : undefined,
    onWrite,
    onUndo,
    busy:
      acting ||
      previewing.isPending ||
      keepRead.isPending ||
      startProposal.isPending ||
      proposalAsked.isFetching,
    announced,
  };

  if (restoring) return null;

  return (
    <>
      <ModelRunThread
        run={view}
        actions={actions}
        look="proposed"
        enterFirst={!reopened}
      />
      <Reveal show={Boolean(loadFailure)} gap="pt-6">
        <AlertBox
          title="Could not load this run"
          action={
            <Button
              size="small"
              isDisabled={saved.retrying || proposalAsked.isFetching}
              onPress={loadAgain}
            >
              Try again
            </Button>
          }
        >
          {loadFailure}
        </AlertBox>
      </Reveal>
      <Reveal
        show={Boolean(!loadFailure && (decideError || selection.recordError))}
        gap="pt-6"
      >
        <AlertBox>{decideError ?? selection.recordError}</AlertBox>
      </Reveal>
    </>
  );
}
