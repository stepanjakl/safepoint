'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import dynamic from 'next/dynamic';
import {
  useContext,
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  JOB_POLL_MS,
  JUST_ASKED_MS,
  settledOnce,
  useStepReady,
} from '@/components/app-shell/runs/run-readiness';
import { ProcessSheetActions } from '@/components/app-shell/process/process-sheet';
import { useWorkingFavicon } from '@/components/app-shell/runs/working-favicon';
import Bug from 'blode-icons-react/icons/bug';

import { DecisionButton } from '@/components/engine/decision-button';
import type { Debugging } from '@/components/engine/rules-debug';
import { HeadIconButton } from '@/components/app-shell/head-icon-button';
import { PendingDots } from '@/components/engine/pending-dots';
import { anchorOf } from '@/components/engine/rules/card-anchor';
import {
  ASKS,
  AcceptDecision,
  DefinitionCard,
  statusOf,
  words,
  type Sentences,
} from '@/components/engine/rules/definition-card';
import type { ModelPlan } from '@/lib/models';
import { DraftControl } from '@/components/engine/rules/draft-control';
import {
  AwaitedExamples,
  AwaitedFormula,
  Crossfade,
  DraftSegments,
  activityOfDraft,
  chipOfStage,
  stageOfDefinition,
  useDraftBeatClock,
  useLeavingState,
} from '@/components/engine/rules/draft-progress';
import { useEasedCards } from '@/components/engine/rules/eased-cards';
import { type RulesReply } from '@/components/engine/rules/rules-queries';
import { Lede, saidBy } from '@/components/engine/trial-parts';
import { AlertBox } from '@/components/ui/alert-box';
import { HeightSwap } from '@/components/ui/height-swap';
import { Reveal } from '@/components/ui/reveal';
import { StatusLine } from '@/components/ui/status-line';
import { Button } from '@/components/ui/button';
import { FadeInPlace } from '@/components/ui/fade-in-place';
import { Fold } from '@/components/ui/fold';
import { Pill, SEVERITY } from '@/components/ui/pill';
import { useJobSound } from '@/components/ui/use-job-sound';
import { failureText } from '@/components/trpc/failure';
import { useTRPC } from '@/components/trpc/provider';
import { cx } from '@/lib/ui/cx';
import { FromModel } from '@/components/engine/rules-parts';
import {
  DataProfilePanel,
  type ProfileChange,
} from '@/components/engine/data-profile';
import type { DefinitionSubject } from '@/lib/engine/subject';
import { CONFIRM_FIRST, quotedFrom } from '@/lib/engine/acceptance';
import type { DefinitionSet, DraftProgress } from '@/lib/engine/types';
import { plural } from '@/lib/ui/plural';

const RulesDebug = dynamic(
  () =>
    import('@/components/engine/rules-debug').then(
      (module) => module.RulesDebug,
    ),
  { loading: () => null },
);

export type RulesProgress = {
  approved: number;
  written: number;
  total: number;
  intent: boolean;
  running: boolean;
  found: boolean;
  error: string | null;
};

const progressOf = (
  set: DefinitionSet | null,
  drafting: DraftProgress | null,
): RulesProgress => ({
  approved: set ? set.definitions.filter((d) => d.approvedAt).length : 0,
  written: set ? set.definitions.filter((d) => d.formula).length : 0,
  total: set?.definitions.length ?? 0,
  intent: set !== null && set.intentConfirmedAt !== null,
  running: drafting?.running ?? false,
  found: set !== null && set.definitions.length > 0,
  error: drafting?.error ?? null,
});

export function RulesStep({
  subject,
  text,
  version,
  readId,
  runId,
  ownRulebook = false,
  rulebook = null,
  modelPlan,
  onProgress,
  onReadyChange,
  debug = false,
  mock = false,
}: {
  subject: DefinitionSubject;
  text: string;
  version: string;
  readId: string | null;
  runId?: string;
  ownRulebook?: boolean;
  rulebook?: string | null;
  modelPlan?: ModelPlan | null;
  onProgress: (progress: RulesProgress) => void;
  onReadyChange?: (ready: boolean) => void;
  debug?: boolean;
  mock?: boolean;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const rulebookRun = ownRulebook ? runId : undefined;
  const applied = useQuery(
    trpc.rules.applied.queryOptions(
      { text, rulebook },
      { enabled: rulebook !== null && !mock, staleTime: Infinity },
    ),
  );
  const sheet = useContext(ProcessSheetActions);
  const report = useRef(onProgress);
  useEffect(() => {
    report.current = onProgress;
  });
  const rulesQuery = trpc.rules.get.queryOptions(
    { text, readId, runId: rulebookRun },
    {
      enabled: !mock,
      staleTime: mock ? Infinity : JUST_ASKED_MS,
      refetchInterval: ({ state: { data } }) =>
        !mock && data?.drafting?.running ? JOB_POLL_MS : false,
      refetchIntervalInBackground: true,
    },
  );
  const asked = useQuery(rulesQuery);
  const keep = (answer: RulesReply) =>
    queryClient.setQueryData(rulesQuery.queryKey, answer);
  const [failure, setFailure] = useState<string | null>(null);
  const kept = {
    onMutate: () => setFailure(null),
    onSuccess: keep,
    onError: (error: unknown) => setFailure(saidBy(error)),
  };
  const proposeProfile = useMutation(trpc.rules.profile.mutationOptions(kept));
  const changeProfile = useMutation(
    trpc.rules.profileColumn.mutationOptions(kept),
  );
  const confirmProfile = useMutation(
    trpc.rules.confirmProfile.mutationOptions(kept),
  );
  const draft = useMutation(trpc.rules.draft.mutationOptions(kept));
  const confirmIntent = useMutation(trpc.rules.intent.mutationOptions(kept));
  const rewrite = useMutation(trpc.rules.write.mutationOptions(kept));
  const choose = useMutation(trpc.rules.choose.mutationOptions(kept));
  const setAppliesTo = useMutation(trpc.rules.appliesTo.mutationOptions(kept));
  const decide = useMutation(trpc.rules.decide.mutationOptions(kept));
  const advise = useMutation(trpc.rules.advise.mutationOptions());
  const body = asked.data ?? null;
  useEffect(() => {
    if (body && !mock && !rulebookRun)
      queryClient.setQueriesData(trpc.rules.get.queryFilter({ text }), body);
  }, [body, mock, queryClient, trpc, text, rulebookRun]);
  useEffect(() => {
    if (body)
      report.current(
        progressOf(
          body.kind === 'rules' ? body.set : null,
          body.drafting ?? null,
        ),
      );
  }, [body]);
  useStepReady(
    settledOnce(asked) && (rulebook === null || mock || settledOnce(applied)),
    onReadyChange,
  );
  const [last, setLast] = useState<{
    set: DefinitionSet;
    names: Record<string, string>;
    working: Record<string, string[][]>;
    sentences: Record<string, Sentences>;
  } | null>(null);
  const current = body?.kind === 'rules' ? body : null;
  if (current && current.set !== last?.set)
    setLast({
      set: current.set,
      names: current.names,
      working: current.working,
      sentences: current.sentences,
    });
  const shown = current ?? last;
  const latestDrafting = body?.drafting ?? null;
  useJobSound(latestDrafting?.running ?? false, latestDrafting?.error ?? null);
  const list = useRef<HTMLOListElement>(null);
  const leavingState = useMemo(
    () => ({ shown, drafting: latestDrafting }),
    [shown, latestDrafting],
  );
  const {
    shown: { shown: displayed, drafting },
    leaving,
  } = useLeavingState(
    list,
    leavingState,
    (previous, next) =>
      Boolean(
        previous.drafting?.running &&
        previous.shown?.set &&
        (!next.drafting?.running ||
          next.drafting?.writing !== previous.drafting?.writing ||
          next.shown?.set.definitions.filter((d) => d.formula).length !==
            previous.shown?.set.definitions.filter((d) => d.formula).length),
      ),
    true,
  );
  const set = displayed?.set ?? null;
  const names = displayed?.names ?? {};
  const working = displayed?.working ?? {};
  const sentences = displayed?.sentences ?? {};
  const draftRunning = drafting?.running ?? false;
  useWorkingFavicon(draftRunning);
  const easedChange = useMemo(
    () => ({ set, running: draftRunning, writing: drafting?.writing ?? null }),
    [set, draftRunning, drafting?.writing],
  );
  useEasedCards(list, easedChange, { enabled: true, hold: true });
  useDraftBeatClock(list);
  const profile = body?.profile ?? null;
  const dataConfirmed = profile?.state === 'confirmed';
  const [profileOpen, setProfileOpen] = useState(false);
  const profileId = useId();
  const profileHeading = useRef<HTMLHeadingElement>(null);
  const showProfile = () => {
    setProfileOpen(true);
    requestAnimationFrame(() => profileHeading.current?.focus());
  };
  const busy =
    (asked.isFetching && !asked.isRefetching) ||
    [
      proposeProfile,
      changeProfile,
      confirmProfile,
      draft,
      confirmIntent,
      rewrite,
      choose,
      setAppliesTo,
      decide,
    ].some((action) => action.isPending) ||
    draftRunning;
  const writing = rewrite.isPending || draft.isPending;
  const [debugging, setDebugging] = useState<Debugging | null>(null);
  const loadFailure = asked.isError ? failureText(asked.error) : null;
  const said = failure ?? loadFailure;
  const loadFailed = failure === null && loadFailure !== null;
  const answered =
    asked.isSuccess ||
    (asked.isError && said !== null) ||
    (mock && body !== null);
  const progress = set ? progressOf(set, drafting) : null;
  const complete =
    set !== null &&
    progress !== null &&
    progress.total > 0 &&
    progress.approved === progress.total &&
    set.intentConfirmedAt !== null;
  const autoDrafted = useRef(false);
  const draftNow = useEffectEvent((on: string) =>
    draft.mutate({ text, version, readId: on, runId }),
  );
  useEffect(() => {
    if (
      debug ||
      mock ||
      autoDrafted.current ||
      !readId ||
      !dataConfirmed ||
      !asked.isSuccess ||
      current !== null ||
      latestDrafting !== null
    )
      return;
    autoDrafted.current = true;
    draftNow(readId);
  }, [
    debug,
    mock,
    readId,
    dataConfirmed,
    asked.isSuccess,
    current,
    latestDrafting,
  ]);
  const [showAll, setShowAll] = useState(false);
  const cardsId = useId();
  const stages = set
    ? set.definitions.map((item) => ({
        item,
        stage: stageOfDefinition(set.definitions, item, drafting),
      }))
    : [];
  const showSegments = Boolean(
    set && set.definitions.length > 0 && (draftRunning || drafting?.error),
  );
  const cards = set ? (
    <>
      {showSegments ? (
        <DraftSegments stages={stages} error={Boolean(drafting?.error)} />
      ) : null}
      <div className={cx(ASKS, 'grid gap-3 p-4')}>
        <FromModel label="The intent, as the model reads it">
          <p className="text-body">{set.intent}</p>
        </FromModel>
        <div className="flex flex-wrap items-center gap-2">
          <AcceptDecision
            accepted={set.intentConfirmedAt !== null}
            busy={busy}
            onAccept={() => {
              if (mock && current) {
                keep({
                  ...current,
                  set: {
                    ...current.set,
                    intentConfirmedAt: new Date().toISOString(),
                  },
                });
                return;
              }
              confirmIntent.mutate({ text, runId: rulebookRun });
            }}
          />
          {sheet ? (
            <FadeInPlace show={!set.intentConfirmedAt}>
              <DecisionButton decision="deny" onPress={sheet.showInstructions}>
                Deny: edit the instructions
              </DecisionButton>
            </FadeInPlace>
          ) : null}
        </div>
      </div>

      <div className="rules-list grid gap-4">
        <PendingDots
          pending={stages
            .filter(
              ({ item, stage }) =>
                !item.approvedAt &&
                (stage === 'written' || stage === 'unreached'),
            )
            .map(({ item }) => ({
              id: item.id,
              name: item.name,
              status: statusOf(item).label,
              severity: SEVERITY[statusOf(item).tone],
            }))}
          anchorOf={anchorOf}
        />
        <ol
          ref={list}
          className="draft-arriving grid gap-3"
          data-draft-holds-scroll=""
          aria-label="Calculations and checks"
        >
          {stages.map(({ item, stage }) => {
            const chip = chipOfStage(stage, 'blue-dashed');
            const status = statusOf(item);
            const activity =
              stage === 'writing'
                ? activityOfDraft(drafting?.step ?? '', Boolean(item.formula))
                : null;
            return (
              <DefinitionCard
                key={item.id}
                subject={subject}
                item={item}
                quoted={words(text).includes(words(item.text))}
                names={names}
                working={working[item.id] ?? []}
                sentences={sentences[item.id]}
                reads={set.definitions.filter((d) => item.uses.includes(d.id))}
                busy={busy}
                canWrite={readId !== null}
                onWrite={() =>
                  !mock &&
                  readId &&
                  rewrite.mutate({ text, readId, id: item.id, runId })
                }
                chip={
                  <Crossfade id={stage} className="draft-chip">
                    {chip ?? <Pill tone={status.tone}>{status.label}</Pill>}
                  </Crossfade>
                }
                activity={
                  activity ? (
                    <p
                      className="text-meta text-muted-strong"
                      data-leaving={leaving ? '' : undefined}
                    >
                      <Crossfade id={activity}>{activity}</Crossfade>
                    </p>
                  ) : undefined
                }
                awaitedFormula={
                  stage === 'writing' && !item.formula ? (
                    <AwaitedFormula live leaving={leaving} />
                  ) : undefined
                }
                awaitedExamples={
                  stage === 'writing' && !item.examples.length ? (
                    <AwaitedExamples live leaving={leaving} />
                  ) : undefined
                }
                onDecide={(decision, note) => {
                  if (mock && current) {
                    keep({
                      ...current,
                      set: decidedHere(current.set, item.id, decision, note),
                    });
                    return;
                  }
                  decide.mutate({
                    text,
                    runId: rulebookRun,
                    id: item.id,
                    decision,
                    note,
                  });
                }}
                onChoose={(index) =>
                  !mock &&
                  choose.mutate({
                    text,
                    runId: rulebookRun,
                    id: item.id,
                    index,
                  })
                }
                onAdvise={() =>
                  advise.mutateAsync({ text, id: item.id, runId }).then(
                    ({ advice }) => advice,
                    (error: unknown) => {
                      throw new Error(saidBy(error) ?? 'No answer came back.');
                    },
                  )
                }
                onShowProfile={profile ? showProfile : undefined}
                onSetAppliesTo={(value) =>
                  !mock &&
                  setAppliesTo.mutate({
                    text,
                    runId: rulebookRun,
                    id: item.id,
                    value,
                  })
                }
                debug={
                  debug ? (
                    <HeadIconButton
                      label={`Debug ${item.name}`}
                      tooltip={{ label: 'Debug this rule' }}
                      size="alone"
                      wash="none"
                      onPress={() =>
                        setDebugging({ kind: 'rule', id: item.id })
                      }
                    >
                      <Bug className="size-4" aria-hidden />
                    </HeadIconButton>
                  ) : undefined
                }
              />
            );
          })}
        </ol>
      </div>
    </>
  ) : null;

  const appliedRules = rulebook
    ? applied.data
    : complete
      ? set.definitions
      : null;
  const settled = complete || rulebook !== null;

  return (
    <div className="rules-review grid">
      {debug ? (
        <RulesDebug
          debugging={debugging}
          text={text}
          readId={readId}
          runId={rulebookRun}
          onClose={() => setDebugging(null)}
        />
      ) : null}
      <HeightSwap contentKey={settled ? 'settled' : 'review'}>
        <div className="grid gap-4">
          {appliedRules ? (
            <AppliedRules rules={appliedRules} onShowRules={sheet?.showRules} />
          ) : rulebook ? (
            <p className="text-dense text-muted">
              {applied.isPending
                ? 'Loading the applied rules…'
                : 'The applied rules could not be loaded.'}
            </p>
          ) : (
            <Lede>
              The model turns your instructions into calculations and checks,
              and tries each on records from the data. Accept the ones it got
              right;
              {ownRulebook
                ? ' this run alone will use them.'
                : ' every run under these instructions will use them.'}
            </Lede>
          )}

          {(profile && (!complete || !dataConfirmed)) || (debug && complete) ? (
            <div
              className={
                debug && ((profile && set && dataConfirmed) || complete)
                  ? 'trial-setup rounded-shell grid gap-3 p-4'
                  : 'grid gap-3'
              }
            >
              {profile ? (
                <div className="grid gap-3">
                  {debug && set && dataConfirmed ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <p className="text-dense">
                        The data’s columns are confirmed.
                      </p>
                      <Button
                        size="medium"
                        aria-expanded={profileOpen}
                        aria-controls={profileId}
                        onPress={() => setProfileOpen(!profileOpen)}
                      >
                        {profileOpen
                          ? 'Hide the data’s columns'
                          : 'Show the data’s columns'}
                      </Button>
                    </div>
                  ) : null}
                  <Fold
                    open={
                      !set ||
                      !dataConfirmed ||
                      (profileOpen && (debug || !complete))
                    }
                    id={profileId}
                  >
                    <DataProfilePanel
                      state={profile}
                      busy={busy}
                      canRead={readId !== null}
                      drafted={set !== null}
                      headingRef={profileHeading}
                      className={ASKS}
                      onChange={(change: ProfileChange) => {
                        setProfileOpen(true);
                        if (change.action === 'profile') {
                          if (readId)
                            proposeProfile.mutate({
                              text,
                              readId,
                              runId: rulebookRun,
                            });
                        } else if (change.action === 'confirmProfile')
                          confirmProfile.mutate({ text, runId: rulebookRun });
                        else
                          changeProfile.mutate({
                            text,
                            runId: rulebookRun,
                            column: change.column,
                            label: change.label,
                            type: change.type,
                            blank: change.blank,
                          });
                      }}
                    />
                  </Fold>
                </div>
              ) : null}
              {debug && set && complete ? (
                <div className="flex flex-wrap items-center gap-3">
                  <p className="text-dense">
                    Using the accepted rules:{' '}
                    {plural(
                      set.definitions.filter((d) => d.result === 'number')
                        .length,
                      'calculation',
                    )}
                    ,{' '}
                    {plural(
                      set.definitions.filter((d) => d.result === 'check')
                        .length,
                      'check',
                    )}
                    .
                  </p>
                  <Button
                    size="medium"
                    aria-expanded={showAll}
                    aria-controls={cardsId}
                    onPress={() => setShowAll(!showAll)}
                  >
                    {showAll ? 'Hide the rules' : 'Show the rules'}
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}

          {debug ? (
            <section
              aria-label="Draft setup"
              className="trial-setup rounded-shell grid gap-3 p-4"
            >
              {set ? (
                <div>
                  <Button
                    size="medium"
                    onPress={() => setDebugging({ kind: 'draft' })}
                  >
                    <Bug className="size-4" aria-hidden />
                    Debug the draft
                  </Button>
                </div>
              ) : null}
              <DraftControl
                kept={set?.definitions.length ?? 0}
                accepted={progress?.approved ?? 0}
                canDraft={readId !== null && dataConfirmed}
                busy={busy}
                mock={mock}
                modelPlan={modelPlan}
                onDraft={(model) =>
                  !mock &&
                  readId &&
                  draft.mutate({
                    text,
                    version,
                    readId,
                    runId,
                    ...(model ? { model } : {}),
                  })
                }
              />
              {!readId ? (
                <p className="text-dense text-muted">
                  Read the data first: the examples are worked out on it.
                </p>
              ) : profile && !dataConfirmed ? (
                <p className="text-dense text-muted">{CONFIRM_FIRST}</p>
              ) : null}
              <DraftStatus
                drafting={drafting}
                writing={writing}
                problem={said ?? (drafting?.error || null)}
                gap={3}
              />
            </section>
          ) : (
            <>
              <Reveal
                show={Boolean(
                  !draftRunning && (said !== null || drafting?.error),
                )}
                gap="pt-4"
                className="-mt-4"
              >
                <AlertBox
                  title={
                    loadFailed
                      ? 'Could not load the rules'
                      : 'Could not draft the rules'
                  }
                  action={
                    loadFailed ? (
                      <Button
                        size="small"
                        isDisabled={asked.isFetching}
                        onPress={() => void asked.refetch()}
                      >
                        Try again
                      </Button>
                    ) : readId !== null && dataConfirmed ? (
                      <Button
                        size="small"
                        isDisabled={busy}
                        onPress={() =>
                          !mock &&
                          draft.mutate({ text, version, readId, runId })
                        }
                      >
                        Try again
                      </Button>
                    ) : null
                  }
                >
                  {said ?? drafting?.error}
                </AlertBox>
              </Reveal>
              <DraftStatus
                drafting={drafting}
                writing={writing}
                problem={null}
              />
            </>
          )}

          <Reveal
            show={!set && answered && !rulebook}
            gap="pt-4"
            className="-mt-4"
          >
            <p className="text-dense text-muted">
              Nothing drafted for these instructions yet.
            </p>
          </Reveal>
          {set && settled ? (
            debug ? (
              <Fold open={showAll} id={cardsId} className="grid gap-4">
                {cards}
              </Fold>
            ) : null
          ) : (
            <Reveal show={set !== null} gap="grid gap-4 pt-4" className="-mt-4">
              {set ? (
                <>
                  <SetAside set={set} />
                  {set.definitions.every((d) => d.result === 'check') ? (
                    <p className="text-dense text-state-advisory">
                      No calculations were found, so Calculate will have nothing
                      to show. If the instructions explain how to work a number
                      out, draft again.
                    </p>
                  ) : null}
                  {cards}
                </>
              ) : null}
            </Reveal>
          )}
        </div>
      </HeightSwap>
    </div>
  );
}

function decidedHere(
  set: DefinitionSet,
  id: string,
  decision: 'accept' | 'deny',
  note: string | undefined,
): DefinitionSet {
  const now = new Date().toISOString();
  return {
    ...set,
    definitions: set.definitions.map((d) =>
      d.id !== id
        ? d
        : decision === 'accept'
          ? { ...d, approvedAt: now, deniedAt: null, denial: null }
          : { ...d, approvedAt: null, deniedAt: now, denial: note ?? null },
    ),
  };
}

function AppliedRules({
  rules,
  onShowRules,
}: {
  rules: readonly { id: string; text: string }[];
  onShowRules: (() => void) | undefined;
}) {
  return (
    <div className="grid gap-3">
      <ul
        role="list"
        aria-label="Applied rules"
        className="text-dense divide-rule-faint divide-y"
      >
        {rules.map((rule) => (
          <li key={rule.id} className="py-3 first:pt-0 last:pb-0">
            {rule.text}
          </li>
        ))}
      </ul>
      {onShowRules ? (
        <Button
          size="small"
          className="justify-self-start"
          onPress={onShowRules}
        >
          Open the Rules tab
        </Button>
      ) : null}
    </div>
  );
}

function DraftStatus({
  drafting,
  writing,
  problem,
  gap = 4,
}: {
  drafting: DraftProgress | null | undefined;
  writing: boolean;
  problem: string | null;
  gap?: 3 | 4;
}) {
  const running = drafting?.running ?? false;
  return (
    <StatusLine
      text={
        running
          ? (drafting?.step ?? '')
          : writing
            ? 'Working… writing one can take a minute.'
            : (problem ?? '')
      }
      shown={writing || running || problem !== null}
      gap={gap}
      className="text-meta text-muted"
    />
  );
}

function SetAside({ set }: { set: DefinitionSet }) {
  const context = set.accounting?.filter((a) => a.kind === 'context') ?? [];
  if (!context.length) return null;
  return (
    <section aria-label="Set aside as context" className="grid gap-1">
      <p className="text-dense">
        Read as context, not as a rule or a calculation. Should any of these be
        one?
      </p>
      <ul className="text-meta text-muted grid list-disc gap-0.5 pl-4">
        {context.map((a) => (
          <li key={a.sentence}>
            {a.sentence}
            {quotedFrom(set.definitions, a.sentence).length ? (
              <>
                {' '}
                <span className="text-muted-strong">
                  Gives a number or group to{' '}
                  {quotedFrom(set.definitions, a.sentence)
                    .map((d) => d.name)
                    .join(', ')}
                  .
                </span>
              </>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
