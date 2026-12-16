'use client';

import dynamic from 'next/dynamic';
import { useContext, useEffect, useRef, useState } from 'react';

import { useRunProgress } from '@/components/app-shell/runs/run-progress';
import { ProcessSheetActions } from '@/components/app-shell/process/process-sheet';
import { useRunRestoration } from '@/components/app-shell/runs/run-readiness';
import {
  useRunSelection,
  type LiveRun,
  type RunSelection,
} from '@/components/app-shell/runs/run-selection';
import { Thread } from '@/components/app-shell/thread/thread-arrivals';
import { ResponseSection } from '@/components/app-shell/thread/thread-page';
import { AlertBox } from '@/components/ui/alert-box';
import { Reveal } from '@/components/ui/reveal';
import type { ProcessSummary } from '@/lib/shell/model';
import { SHEET_USE, SUBJECT } from '@/lib/processes/brunch-orders/data';
import { COMING } from '@/lib/processes/brunch-orders/steps';
import { sourceById } from '@/lib/sources/model';

import { ApplyStep, type ApplyProgress } from '@/components/engine/apply-step';
import {
  CalculateStep,
  type CalculateProgress,
} from '@/components/engine/calculate-step';
import { ProposeStep } from '@/components/engine/propose/propose-step';
import type { ProposeProgress } from '@/components/engine/propose/types';
import {
  ReadStep,
  useRunRead,
  type RunRead,
} from '@/components/engine/read-step';
import {
  RulesStep,
  type RulesProgress,
} from '@/components/engine/rules/rules-step';
import {
  InstructionsText,
  RunNote,
  RunModelLabel,
  useRunDebug,
} from '@/components/engine/run-parts';

import {
  ordersAnnouncement,
  ordersRunStatus,
  orderSteps,
} from './orders-progress';
import { prefersReducedMotion } from '@/lib/ui/motion';
import { useOrdersPrefetch } from './orders-prefetch';

const OrdersMockRun = dynamic(
  () => import('./orders-mock-run').then((module) => module.OrdersMockRun),
  { loading: () => null },
);

export function OrdersRun({ process }: { process: ProcessSummary }) {
  const selection = useRunSelection();
  const live = selection?.live;
  if (!live || !selection) return null;
  if (live.mock)
    return (
      <OrdersMockRun key={live.run.id} live={live} selection={selection} />
    );
  return (
    <OrdersThread
      key={live.run.id}
      process={process}
      live={live}
      selection={selection}
    />
  );
}

function OrdersThread({
  live,
  selection,
}: {
  process: ProcessSummary;
  live: LiveRun;
  selection: RunSelection;
}) {
  const sheet = useContext(ProcessSheetActions);
  const debug = useRunDebug();
  const { kept, text } = live;
  const { restoring, finishRestoring } = useRunRestoration(kept.readId);
  const prefetch = useOrdersPrefetch();
  const [opened] = useState(live);
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    prefetch(opened);
  }, [prefetch, opened]);
  const [rulesReady, setRulesReady] = useState(false);
  const [calculateReady, setCalculateReady] = useState(false);
  const [proposeReady, setProposeReady] = useState(false);
  const [applyReady, setApplyReady] = useState(false);
  const version = kept.instructions.version;
  const [revealingReadId, setRevealingReadId] = useState<string | null>(null);
  const [readFailure, setReadFailure] = useState<string | null>(null);
  const [taken, setTaken] = useState<RunRead | null>(null);
  const [rules, setRules] = useState<RulesProgress>();
  const [calculated, setCalculated] = useState<CalculateProgress>();
  const [proposed, setProposed] = useState<ProposeProgress>();
  const [applied, setApplied] = useState<ApplyProgress>();
  const [moves, setMoves] = useState(0);
  const saved = useRunRead(kept.readId);
  const read = taken && taken.id !== kept.readId ? taken : saved.read;
  const readId = read?.id ?? kept.readId;
  const rulesDone =
    rules !== undefined &&
    rules.intent &&
    rules.total > 0 &&
    rules.approved === rules.total;
  const pinned = kept.rulebook;
  const canPropose = rulesDone && read !== undefined && pinned !== null;
  const decidedCount = proposed ? Object.keys(proposed.decisions).length : 0;
  const allDecided =
    proposed?.proposedAt != null &&
    proposed.total > 0 &&
    decidedCount === proposed.total;
  const canCalculate = rulesDone && readId !== null;
  const confirmed =
    kept.stage === 'apply' ||
    kept.status === 'approved' ||
    kept.status === 'completed';
  const confirmDecisions = () =>
    void selection.record(kept.id, { stage: 'apply' }).catch(() => undefined);
  const canApply =
    allDecided && confirmed && read !== undefined && pinned !== null;
  const stepsReady =
    rulesReady &&
    (!canCalculate || calculateReady) &&
    (!canPropose || proposeReady) &&
    (!canApply || applyReady);
  if (
    restoring &&
    (saved.read !== undefined || saved.error !== null) &&
    stepsReady
  )
    finishRestoring();
  const latest =
    !readId || revealingReadId === readId
      ? 'read'
      : !rulesDone
        ? 'rules'
        : !canPropose
          ? 'calculate'
          : !allDecided || !confirmed
            ? 'propose'
            : 'apply';
  const runStatus = ordersRunStatus({
    latest,
    proposalReady: Boolean(proposed?.proposedAt),
    noWrites: proposed?.writes === 0,
    application: applied?.status,
    stopped: Boolean(
      readFailure ||
      (latest === 'propose' && proposed?.failed) ||
      (latest === 'rules' && !rules?.running && rules?.error),
    ),
    held: Boolean(
      latest === 'calculate' &&
      calculated?.checked &&
      calculated.agreed < calculated.total,
    ),
  });
  const known =
    !saved.error &&
    (kept.readId === null ||
      saved.read !== undefined ||
      readFailure !== null) &&
    (readId === null || rules !== undefined) &&
    (latest !== 'calculate' || calculated !== undefined) &&
    (latest !== 'propose' || proposed !== undefined) &&
    (latest !== 'apply' || applied !== undefined);
  useRunProgress(
    selection,
    kept.id,
    kept.status,
    restoring || !known ? null : runStatus,
  );

  const steps = orderSteps({
    hasRead: Boolean(readId),
    rules,
    rulesDone,
    allAccepted: false,
    calculated,
    debug,
    canPropose,
    proposed,
    decided: allDecided && confirmed,
    canApply,
    applied,
    toWrite: proposed?.writes ?? 0,
  });
  const pin = (progress: CalculateProgress) => {
    setCalculated(progress);
    if (progress.fingerprint !== kept.rulebook)
      selection
        .record(kept.id, { rulebook: progress.fingerprint })
        .catch(() => undefined);
  };
  return (
    <>
      <Thread
        steps={steps}
        look="proposed"
        latestId={latest}
        restoring={restoring}
        announcement={ordersAnnouncement(
          latest,
          runStatus,
          proposed?.writes === 0,
        )}
        headingActions={{
          instructions: sheet
            ? {
                label: version,
                onPress:
                  version === sheet.currentVersion
                    ? sheet.showInstructions
                    : () => sheet.showVersion(version),
              }
            : undefined,
        }}
        boxes={Object.fromEntries(
          steps.map((step) => [
            step.id,
            step.id === 'instructions' ? (
              kept.additionalInstructions || kept.modelPlan ? (
                <div className="grid gap-3">
                  {kept.modelPlan ? (
                    <RunModelLabel plan={kept.modelPlan} />
                  ) : null}
                  {kept.additionalInstructions ? (
                    <RunNote text={kept.additionalInstructions} />
                  ) : null}
                  <InstructionsText text={text} />
                </div>
              ) : (
                <InstructionsText text={text} />
              )
            ) : step.id === 'read' ? (
              <ResponseSection>
                <ReadStep
                  kind={sourceById(SHEET_USE.source)?.kind ?? 'google-sheets'}
                  runId={kept.modelPlan ? kept.id : undefined}
                  read={read}
                  loadingRead={readId !== null && read === undefined}
                  readError={saved.error}
                  onReloadRead={saved.retry}
                  onFailure={setReadFailure}
                  revealing={revealingReadId === read?.id}
                  onRevealed={() => setRevealingReadId(null)}
                  automatic={!debug}
                  onRead={(next) => {
                    setRevealingReadId(prefersReducedMotion() ? null : next.id);
                    setTaken(next);
                    selection.record(kept.id, { readId: next.id }).catch(() => {
                      setTaken(null);
                      setRevealingReadId(null);
                    });
                  }}
                />
              </ResponseSection>
            ) : step.id === 'rules' ? (
              <ResponseSection>
                <RulesStep
                  subject={SUBJECT}
                  text={text}
                  version={version}
                  readId={readId}
                  runId={kept.id}
                  ownRulebook={kept.ownRulebook}
                  rulebook={pinned}
                  modelPlan={kept.modelPlan}
                  onProgress={setRules}
                  onReadyChange={restoring ? setRulesReady : undefined}
                  debug={debug}
                />
              </ResponseSection>
            ) : step.id === 'calculate' && canCalculate ? (
              <ResponseSection>
                <CalculateStep
                  key={moves}
                  text={text}
                  readId={readId}
                  calculatedOn={kept.rulebook}
                  runId={kept.id}
                  ownRulebook={kept.ownRulebook}
                  modelPlan={kept.modelPlan}
                  onProgress={pin}
                  onReadyChange={restoring ? setCalculateReady : undefined}
                  restoring={restoring}
                  debug={debug}
                />
              </ResponseSection>
            ) : step.id === 'propose' && canPropose ? (
              <ResponseSection>
                <ProposeStep
                  subject={SUBJECT}
                  text={text}
                  readId={read.id}
                  rulebook={pinned}
                  run={{ process: 'brunch-orders', runId: kept.id }}
                  ownRulebook={kept.ownRulebook}
                  confirmed={confirmed}
                  onConfirm={confirmDecisions}
                  modelPlan={kept.modelPlan}
                  onProgress={setProposed}
                  onReadyChange={restoring ? setProposeReady : undefined}
                  debug={debug}
                  onMoveRules={() =>
                    void selection.record(kept.id, { rulebook: null }).then(
                      () => {
                        setCalculated(undefined);
                        setProposed(undefined);
                        setApplied(undefined);
                        setMoves((count) => count + 1);
                      },
                      () => undefined,
                    )
                  }
                />
              </ResponseSection>
            ) : step.id === 'apply' && canApply ? (
              <ResponseSection>
                <ApplyStep
                  subject={SUBJECT}
                  run={{ process: 'brunch-orders', runId: kept.id }}
                  decisions={proposed.decisions}
                  onProgress={setApplied}
                  onReadyChange={restoring ? setApplyReady : undefined}
                />
              </ResponseSection>
            ) : (
              <p className="text-dense text-muted">{COMING[step.id]}</p>
            ),
          ]),
        )}
      />
      <Reveal show={Boolean(selection.recordError)} gap="pt-6">
        <AlertBox>{selection.recordError}</AlertBox>
      </Reveal>
    </>
  );
}
