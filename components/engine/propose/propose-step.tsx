'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useRef, useState } from 'react';

import {
  JUST_ASKED_MS,
  settledOnce,
  useStepReady,
} from '@/components/app-shell/runs/run-readiness';
import { ModelLimits } from '@/components/engine/model-limits';
import { ModelSelect } from '@/components/engine/rules/model-select';
import { StaleRules } from '@/components/engine/stale-rules';
import { Lede } from '@/components/engine/trial-parts';
import type { RunProcessId } from '@/components/app-shell/runs/kept-runs';
import { failureText } from '@/components/trpc/failure';
import { useTRPC } from '@/components/trpc/provider';
import { AlertBox } from '@/components/ui/alert-box';
import { Reveal } from '@/components/ui/reveal';
import { StatusLine } from '@/components/ui/status-line';
import { Button } from '@/components/ui/button';
import { proposalAsReviewed } from '@/lib/engine/reviewed';
import type { DefinitionSubject } from '@/lib/engine/subject';
import {
  DRAFTING_MODELS,
  GEMINI_FIND,
  modelPlanLabel,
  modelsFor,
  type DraftingModel,
  type ModelPlan,
} from '@/lib/models';

import { ProposalTable } from './proposal-table';
import type {
  Decision,
  Evaluation,
  CheckReply,
  ProposeProgress,
} from './types';
import { useDecisions } from './use-decisions';
import { useProposal } from './use-proposal';
import { needsPerson } from './verdict';
export function ProposeStep({
  subject,
  text,
  readId,
  rulebook,
  evaluation = 'rules',
  run: kept,
  ownRulebook = false,
  confirmed,
  onConfirm,
  modelPlan,
  onProgress,
  onReadyChange,
  onMoveRules,
  debug = false,
  mock = false,
}: {
  subject: DefinitionSubject;
  text: string;
  readId: string;
  rulebook?: string;
  evaluation?: Evaluation;
  run: { process: RunProcessId; runId: string };
  ownRulebook?: boolean;
  confirmed?: boolean;
  onConfirm?: () => void;
  modelPlan?: ModelPlan | null;
  onProgress: (progress: ProposeProgress) => void;
  onReadyChange?: (ready: boolean) => void;
  onMoveRules?: () => void;
  debug?: boolean;
  mock?: boolean;
}) {
  const automatic = evaluation === 'model';
  const autoStart = automatic || !debug;
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const report = useRef(onProgress);
  useEffect(() => {
    report.current = onProgress;
  });
  const [model, setModel] = useState<DraftingModel>(DRAFTING_MODELS[0]!);
  const run = {
    text,
    readId,
    rulebook,
    evaluation,
    ...(ownRulebook ? { runId: kept.runId } : {}),
  };
  const startInput = { ...run, runId: kept.runId };
  const quotaModel = modelPlan
    ? modelsFor({ plan: modelPlan }, [GEMINI_FIND])[0]
    : model;
  const decidedOn = { process: kept.process, runId: kept.runId };
  const {
    query: proposalQuery,
    asked,
    start,
    answer,
    shown,
    proposal,
    running,
  } = useProposal(run, {
    enabled: !mock,
    staleTime: mock ? Infinity : JUST_ASKED_MS,
    evaluation,
  });
  const [checking, setChecking] = useState(0);
  const [spoken, setSpoken] = useState<{
    since: number;
    stale?: Extract<CheckReply, { kind: 'stale' }>;
    error?: string;
  } | null>(null);
  const speak = (
    what: {
      stale?: Extract<CheckReply, { kind: 'stale' }>;
      error?: string;
    } | null,
  ) =>
    setSpoken(
      what && {
        ...what,
        since:
          queryClient.getQueryState(proposalQuery.queryKey)?.dataUpdatedAt ?? 0,
      },
    );
  const notice = spoken?.since === asked.dataUpdatedAt ? spoken : null;
  const stale = notice?.stale ?? (answer?.kind === 'stale' ? answer : null);
  const busy =
    start.isPending ||
    (asked.isFetching && !asked.isRefetching) ||
    checking > 0;

  const {
    asked: decidedAsked,
    held,
    heldOn,
    decisions,
    decide: decideOn,
  } = useDecisions({
    run: decidedOn,
    proposedAt: proposal?.at,
    enabled: !mock,
    staleTime: mock ? Infinity : JUST_ASKED_MS,
    local: mock,
    onRefused: speak,
  });

  const progressOf = (
    next: Record<string, Decision>,
    from = proposal,
    isRunning = running,
    failed = false,
  ): ProposeProgress => {
    const records = from ? Object.entries(from.records) : [];
    return {
      fingerprint: from?.fingerprint ?? rulebook ?? '',
      proposedAt: from?.at ?? null,
      running: isRunning,
      failed,
      total: records.length,
      needYou: records.filter(
        ([key, record]) => !next[key] && needsPerson(record.verdict),
      ).length,
      writes: records.filter(([key, record]) => {
        const decision = next[key];
        return (
          decision &&
          decision.kind !== 'reject' &&
          (decision.values ?? record.values) !== null
        );
      }).length,
      decisions: next,
    };
  };
  const proposalFailed =
    !proposal &&
    !running &&
    !start.isPending &&
    Boolean(start.error || shown?.progress?.error);
  const reportProgress = useEffectEvent(() => {
    if (answer?.kind !== 'proposal' && !proposalFailed) return;
    const current = answer?.kind === 'proposal' ? answer : null;
    report.current(
      progressOf(
        heldOn(current?.proposal?.at),
        proposalAsReviewed(current?.proposal ?? null, evaluation),
        current?.progress?.running ?? false,
        proposalFailed,
      ),
    );
  });
  useEffect(() => reportProgress(), [answer, held, proposalFailed]);
  useStepReady(settledOnce(asked) && settledOnce(decidedAsked), onReadyChange);

  const startNow = useEffectEvent(() => start.mutate(startInput));
  const proposed = useRef(false);
  useEffect(() => {
    if (
      !autoStart ||
      mock ||
      proposed.current ||
      answer?.kind !== 'proposal' ||
      answer.proposal ||
      answer.progress
    )
      return;
    proposed.current = true;
    startNow();
  }, [autoStart, mock, answer]);

  const [announced, setAnnounced] = useState('');
  const decide = (changes: Record<string, Decision | null>, words: string) => {
    if (!proposal) return;
    decideOn(changes);
    setAnnounced(words);
  };
  const [confirming, setConfirming] = useState(false);
  const hasDecisions = Object.keys(decisions).length > 0;
  const tableShown = Boolean(proposal && shown);
  const table =
    proposal && shown ? (
      <ProposalTable
        fields={subject.proposal}
        source={subject.data.source}
        proposal={proposal}
        names={shown.names}
        calculated={shown.calculated}
        decisions={decisions}
        readId={readId}
        announced={announced}
        onDecide={decide}
        onConfirm={onConfirm}
        confirmed={confirmed}
        onCheck={(key, values) => {
          if (mock)
            return Promise.resolve({
              kind: 'check',
              verdict: 'ready',
              checks: [],
            });
          setChecking((count) => count + 1);
          return queryClient
            .fetchQuery(
              trpc.propose.check.queryOptions({ ...run, key, values }),
            )
            .then(
              (reply) => {
                speak(reply.kind === 'stale' ? { stale: reply } : null);
                return reply;
              },
              (error: Error) => {
                speak({ error: error.message });
                return null;
              },
            )
            .finally(() => setChecking((count) => count - 1));
        }}
      />
    ) : null;

  const workFailure =
    notice?.error ??
    (start.error ? failureText(start.error) : null) ??
    (!running ? (shown?.progress?.error ?? null) : null);
  const loadError = asked.error ?? decidedAsked.error;
  const failure = workFailure ?? (loadError ? failureText(loadError) : null);
  const retry = () => {
    if (mock) return;
    if (workFailure) start.mutate(startInput);
    else {
      if (asked.error) void asked.refetch();
      if (decidedAsked.error) void decidedAsked.refetch();
    }
  };
  const failureAlert = (
    <Reveal show={Boolean(failure)} gap="pt-4" className="-mt-4">
      <AlertBox
        title={
          workFailure
            ? 'Could not finish the proposal'
            : 'Could not load the proposal'
        }
        action={
          <Button
            size="small"
            isDisabled={running || busy || asked.isFetching}
            onPress={retry}
          >
            Try again
          </Button>
        }
      >
        {failure}
      </AlertBox>
    </Reveal>
  );

  if (automatic) {
    return (
      <div className="grid gap-4">
        {failureAlert}
        <StatusLine
          text={
            running
              ? `Working out the ${subject.proposal
                  .map((field) => `${field.label}s`)
                  .join(' and ')} from the instructions…`
              : !proposal && !failure
                ? 'Getting the proposal…'
                : ''
          }
        />
        <Reveal show={tableShown} gap="pt-4" className="-mt-4">
          {table}
        </Reveal>
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      <Lede>
        The model proposes, for every record, what to set and why, trying its
        values against the accepted checks first. The app checks each again; you
        approve, change or reject each one.
      </Lede>
      {stale && onMoveRules ? (
        <StaleRules stale={stale} onMove={onMoveRules} />
      ) : debug ? (
        <Reveal
          show={Boolean(notice?.error ?? start.error ?? loadError)}
          gap="pt-4"
          className="-mt-4"
        >
          <AlertBox>
            {notice?.error ?? failureText(start.error ?? loadError)}
          </AlertBox>
        </Reveal>
      ) : (
        failureAlert
      )}
      {debug ? (
        <section
          aria-label="Propose setup"
          className="trial-setup rounded-shell grid gap-3 p-4"
        >
          <div className="flex flex-wrap items-end gap-3">
            {modelPlan ? (
              <p className="text-meta text-muted">
                Using {modelPlanLabel(modelPlan)}
              </p>
            ) : (
              <ModelSelect model={model} busy={running} onChange={setModel} />
            )}
            {confirming ? (
              <>
                <Button
                  variant="primary"
                  autoFocus
                  onPress={() => {
                    setConfirming(false);
                    start.mutate({
                      ...startInput,
                      model: modelPlan ? undefined : model,
                    });
                  }}
                >
                  Propose again
                </Button>
                <Button onPress={() => setConfirming(false)}>Cancel</Button>
              </>
            ) : (
              <Button
                variant={proposal ? 'secondary' : 'primary'}
                isDisabled={running || busy}
                onPress={() =>
                  hasDecisions
                    ? setConfirming(true)
                    : start.mutate({
                        ...startInput,
                        model: modelPlan ? undefined : model,
                      })
                }
              >
                {proposal ? 'Propose again' : 'Propose'}
              </Button>
            )}
          </div>
          {quotaModel ? (
            <ModelLimits model={quotaModel} enabled={!mock} />
          ) : null}
          <StatusLine
            text={
              running
                ? (shown?.progress?.step ?? 'Proposing…')
                : (shown?.progress?.error ?? '')
            }
            gap={3}
            className="text-meta text-muted"
          />
          <Reveal show={confirming} gap="pt-3" className="-mt-3">
            <p className="text-meta text-muted max-w-prose">
              A new proposal starts afresh: the decisions made on this one go.
            </p>
          </Reveal>
        </section>
      ) : (
        <StatusLine
          text={
            running
              ? (shown?.progress?.step ?? 'Proposing…')
              : !proposal && !failure && !stale
                ? 'Getting the proposal…'
                : ''
          }
        />
      )}
      <Reveal show={tableShown} gap="pt-4" className="-mt-4">
        {table}
      </Reveal>
    </div>
  );
}
