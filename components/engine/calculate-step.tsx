'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { inferRouterOutputs } from '@trpc/server';
import Check from 'blode-icons-react/icons/checkmark-1-small';
import ChevronTriangleUp from 'blode-icons-react/icons/chevron-triangle-up-small-filled';
import Cross from 'blode-icons-react/icons/cross-small';
import {
  Fragment,
  useContext,
  useEffect,
  useId,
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
import { StepLink } from '@/components/app-shell/thread/thread-step';
import { FromModel, Step } from '@/components/engine/rules-parts';
import { ModelSelect } from '@/components/engine/rules/model-select';
import { Lede, Outcome } from '@/components/engine/trial-parts';
import { AlertBox } from '@/components/ui/alert-box';
import { Button } from '@/components/ui/button';
import { FilterTabs } from '@/components/ui/filter-tabs';
import { Fold } from '@/components/ui/fold';
import { HeightSwap } from '@/components/ui/height-swap';
import { Loader } from '@/components/ui/loader';
import { Pill } from '@/components/ui/pill';
import { Reveal } from '@/components/ui/reveal';
import {
  DATA_TABLE_BODY,
  DATA_TABLE_HEAD,
  DATA_TABLE_NAME,
  DATA_TABLE_NAME_COLUMN,
  DATA_TABLE_NAME_UNDER,
  DATA_TABLE_SECONDARY_NAME,
  DataTable,
} from '@/components/ui/data-table';
import { failureText } from '@/components/trpc/failure';
import { useTRPC } from '@/components/trpc/provider';
import { Tooltip } from '@/components/ui/tooltip';
import { useLoader } from '@/components/ui/working-mark';
import { useJobSound } from '@/components/ui/use-job-sound';
import type {
  Calculation,
  CrossCell,
  CrossCheck,
} from '@/lib/engine/calculate';
import { cx } from '@/lib/ui/cx';
import {
  DRAFTING_MODELS,
  GEMINI_FIND,
  modelPlanLabel,
  modelsFor,
  type DraftingModel,
  type ModelPlan,
} from '@/lib/models';
import type { AppRouter } from '@/server/api/root';

import { ModelLimits } from './model-limits';
import { StaleRules } from './stale-rules';
import { plural } from '@/lib/ui/plural';

type CalculateAnswer = inferRouterOutputs<AppRouter>['calculate']['get'];

export type CalculateProgress = {
  fingerprint: string;
  agreed: number;
  total: number;
  checked: boolean;
};

const progressOf = (
  calculation: Calculation,
  check: CrossCheck | null,
): CalculateProgress => ({
  fingerprint: calculation.fingerprint,
  agreed: check?.agreed ?? 0,
  total: calculation.rows.length * calculation.calculations.length,
  checked: check !== null,
});

const REVEALED_KEY = 'safepoint.calculate-revealed.v1';
function seenReveal(key: string): boolean {
  try {
    return (localStorage.getItem(REVEALED_KEY) ?? '').split('\n').includes(key);
  } catch {
    return false;
  }
}
function markRevealed(key: string) {
  try {
    const kept = (localStorage.getItem(REVEALED_KEY) ?? '')
      .split('\n')
      .filter((entry) => entry && entry !== key)
      .slice(-19);
    localStorage.setItem(REVEALED_KEY, [...kept, key].join('\n'));
  } catch {}
}

export function CalculateStep({
  text,
  readId,
  calculatedOn,
  runId,
  ownRulebook = false,
  modelPlan,
  onProgress,
  onReadyChange,
  restoring = false,
  debug = false,
  mock = false,
}: {
  text: string;
  readId: string;
  calculatedOn: string | null;
  runId?: string;
  ownRulebook?: boolean;
  modelPlan?: ModelPlan | null;
  onProgress: (progress: CalculateProgress) => void;
  onReadyChange?: (ready: boolean) => void;
  restoring?: boolean;
  debug?: boolean;
  mock?: boolean;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const showRevision = useContext(ProcessSheetActions)?.showRuleRevision;
  const report = useRef(onProgress);
  useEffect(() => {
    report.current = onProgress;
  });
  const [pin, setPin] = useState(calculatedOn);
  const worked = trpc.calculate.get.queryOptions(
    {
      text,
      readId,
      rulebook: pin ?? undefined,
      ...(ownRulebook && runId ? { runId } : {}),
    },
    {
      enabled: !mock,
      staleTime: mock ? Infinity : JUST_ASKED_MS,
      refetchInterval: ({ state: { data } }) =>
        !mock && data?.kind === 'calculation' && data.progress?.running
          ? JOB_POLL_MS
          : false,
      refetchIntervalInBackground: true,
    },
  );
  const calculated = useQuery(worked);
  const cross = useMutation(
    trpc.calculate.crossCheck.mutationOptions({
      onSuccess: (answer) => queryClient.setQueryData(worked.queryKey, answer),
    }),
  );
  const answer: CalculateAnswer | null = calculated.data ?? null;
  useEffect(() => {
    if (answer?.kind === 'calculation')
      report.current(progressOf(answer.calculation, answer.check));
  }, [answer]);
  useStepReady(mock || settledOnce(calculated), onReadyChange);
  const [model, setModel] = useState<DraftingModel>(DRAFTING_MODELS[0]!);
  const quotaModel = modelPlan
    ? modelsFor({ plan: modelPlan }, [GEMINI_FIND])[0]
    : model;
  const [last, setLast] = useState<Extract<
    CalculateAnswer,
    { kind: 'calculation' }
  > | null>(null);
  const current = answer?.kind === 'calculation' ? answer : null;
  if (current && current !== last) setLast(current);
  const shown = current ?? last;
  const checking = shown?.progress?.running ?? false;
  useJobSound(checking, shown?.progress?.error ?? null);
  const checkFailure =
    debug && !checking ? (shown?.progress?.error ?? null) : null;
  const busy =
    (calculated.isFetching && !calculated.isRefetching) ||
    cross.isPending ||
    checking;
  const working = useLoader(busy);
  const movePin = () => {
    cross.reset();
    setPin(null);
  };
  const revealKey = shown?.check
    ? `${shown.check.fingerprint}:${shown.check.at}`
    : null;
  const [replays, setReplays] = useState(0);
  const [reveal, setReveal] = useState<{
    key: string;
    animate: boolean;
  } | null>(null);
  if (revealKey && reveal?.key !== revealKey)
    setReveal({
      key: revealKey,
      animate: !restoring && !seenReveal(revealKey),
    });
  useEffect(() => {
    if (revealKey) markRevealed(revealKey);
  }, [revealKey]);
  const differing = new Set(
    shown?.check
      ? Object.entries(shown.check.cells)
          .filter(([, values]) => Object.values(values).some((v) => !v.agrees))
          .map(([key]) => key)
      : [],
  );
  const [showing, setShowing] = useState<Showing>('all');
  const stale = answer?.kind === 'stale' ? answer : null;
  const shownPhase = shown
    ? 'shown'
    : working.phase === 'shown' || working.phase === 'slow'
      ? 'working'
      : 'none';
  const crossCheck = () =>
    cross.mutate({
      text,
      readId,
      runId,
      model: modelPlan ? undefined : model,
      rulebook: shown?.calculation.fingerprint,
    });

  return (
    <div className="grid gap-4">
      <Lede>
        Code works out every value the accepted rules define, for each record of
        this run&rsquo;s data. These are the values the later steps use.
        {debug
          ? ' The model can cross-check them, working each one out on its own from the instructions, without the formulas.'
          : null}
      </Lede>
      <Reveal show={stale !== null} gap="pt-4" className="-mt-4">
        {stale ? <StaleRules stale={stale} onMove={movePin} /> : null}
      </Reveal>
      <Reveal
        show={!stale && calculated.error !== null}
        gap="pt-4"
        className="-mt-4"
      >
        <AlertBox
          title="Could not work the values out"
          action={
            <Button
              size="small"
              isDisabled={calculated.isFetching}
              onPress={() => void calculated.refetch()}
            >
              Try again
            </Button>
          }
        >
          {failureText(calculated.error)}
        </AlertBox>
      </Reveal>
      <Reveal
        show={Boolean(
          !stale && !calculated.error && (cross.error || checkFailure),
        )}
        gap="pt-4"
        className="-mt-4"
      >
        <AlertBox>
          {cross.error ? failureText(cross.error) : checkFailure}
        </AlertBox>
      </Reveal>
      <div className="-mt-4">
        <HeightSwap contentKey={shownPhase}>
          {shown ? (
            <div className="grid gap-4 pt-4">
              <Reveal
                show={shown.current !== shown.calculation.fingerprint}
                gap="pt-4"
                className="-mt-4"
              >
                <div role="note" className="flex flex-wrap items-center gap-3">
                  <p className="text-dense text-muted max-w-prose">
                    The rules accepted for these instructions have changed since
                    this run calculated. These values are from the rules it
                    used.
                  </p>
                  <Button isDisabled={busy} onPress={movePin}>
                    Calculate on the current rules
                  </Button>
                </div>
              </Reveal>
              {debug ? (
                <section
                  aria-label="Cross-check setup"
                  className="trial-setup rounded-shell grid gap-3 p-4"
                >
                  <div className="flex flex-wrap items-end gap-3">
                    {modelPlan ? (
                      <p className="text-meta text-muted">
                        Using {modelPlanLabel(modelPlan)}
                      </p>
                    ) : (
                      <ModelSelect
                        model={model}
                        busy={busy}
                        onChange={setModel}
                      />
                    )}
                    <Button
                      variant={shown.check ? 'secondary' : 'primary'}
                      isDisabled={busy}
                      onPress={crossCheck}
                    >
                      {shown.check
                        ? 'Cross-check again'
                        : 'Cross-check with the model'}
                    </Button>
                    {shown.check ? (
                      <Button onPress={() => setReplays((count) => count + 1)}>
                        Replay the marks
                      </Button>
                    ) : null}
                  </div>
                  {quotaModel ? (
                    <ModelLimits model={quotaModel} enabled={!mock} />
                  ) : null}
                  <p className="text-meta text-muted max-w-prose">
                    The model works every value out again from the instructions
                    and the data, without the formulas.
                  </p>
                </section>
              ) : null}
              <Reveal
                show={debug || shown.check !== null}
                gap="pt-4"
                className="-mt-4"
              >
                <CrossCheckResult
                  check={shown.check}
                  busy={busy}
                  step={checking ? shown.progress?.step : undefined}
                  records={shown.calculation.rows.length}
                  differing={differing.size}
                  showing={showing}
                  onShow={setShowing}
                />
              </Reveal>
              <ValuesTable
                key={replays}
                calculation={shown.calculation}
                check={shown.check}
                only={showing === 'differ' ? differing : null}
                reveal={
                  revealKey !== null &&
                  (replays > 0 || reveal?.animate === true)
                }
              />
              <p className="text-meta text-muted font-medium">
                On the accepted rules{' '}
                {showRevision ? (
                  <StepLink
                    label={shown.calculation.fingerprint}
                    action={{
                      label: 'Open in rulebook history',
                      onPress: () =>
                        showRevision({
                          text,
                          id: shown.calculation.fingerprint,
                        }),
                    }}
                    size="compact"
                    revealArrow
                  />
                ) : (
                  <code className="value">{shown.calculation.fingerprint}</code>
                )}{' '}
                ({plural(shown.calculation.accepted, 'definition')}).
              </p>
            </div>
          ) : shownPhase === 'working' && working.phase ? (
            <div className="pt-4">
              <Loader
                phase={working.phase}
                label="Working the values out…"
                className="text-dense"
              />
            </div>
          ) : null}
        </HeightSwap>
      </div>
    </div>
  );
}

type Showing = 'all' | 'differ';

function CrossCheckResult({
  check,
  busy,
  step,
  records,
  differing,
  showing,
  onShow,
}: {
  check: CrossCheck | null;
  busy: boolean;
  step: string | undefined;
  records: number;
  differing: number;
  showing: Showing;
  onShow: (showing: Showing) => void;
}) {
  const differ = check ? check.total - check.agreed : 0;
  const working = useLoader(busy);
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="status">
          {step && working.phase ? (
            <Loader
              phase={working.phase}
              label={step}
              announce={false}
              className="text-dense"
            />
          ) : check ? (
            <Outcome>
              {differ ? (
                <Pill tone="blocked">
                  <Cross
                    aria-hidden
                    size={12}
                    strokeWidth={2.75}
                    className="me-1"
                  />
                  {differ} of {check.total} don&rsquo;t match the model
                </Pill>
              ) : (
                <Pill tone="ready">
                  <Check
                    aria-hidden
                    size={12}
                    strokeWidth={2.75}
                    className="me-1"
                  />
                  All {check.total} match the model
                </Pill>
              )}
            </Outcome>
          ) : working.phase ? (
            <Loader
              phase={working.phase}
              label="Working…"
              announce={false}
              className="text-dense"
            />
          ) : null}
        </div>
        {check ? (
          <FilterTabs
            size="small"
            ariaLabel="Records to show"
            tabs={[
              {
                key: 'all',
                short: 'All',
                label: 'All records',
                count: records,
              },
              {
                key: 'differ',
                short: 'Don’t match',
                label: 'Records that don’t match the model',
                count: differing,
                severity: 0,
              },
            ]}
            selected={showing}
            onChange={onShow}
          />
        ) : null}
      </div>
      <Reveal show={differ > 0} gap="pt-3" className="-mt-3">
        <p className="text-meta text-muted max-w-prose">
          Where they differ, the rule&rsquo;s formula or the model has read the
          instructions another way. Open the record to compare the two workings.
        </p>
      </Reveal>
    </div>
  );
}

function ValuesTable({
  calculation,
  check,
  reveal,
  only,
}: {
  calculation: Calculation;
  check: CrossCheck | null;
  reveal: boolean;
  only: Set<string> | null;
}) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const tableId = useId();
  const toggle = (key: string) =>
    setOpen((was) => {
      const next = new Set(was);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const { calculations } = calculation;
  const rows = only
    ? calculation.rows.filter((row) => only.has(row.key))
    : calculation.rows;
  return (
    <DataTable>
      <div className="min-w-0 overflow-x-auto overflow-y-hidden">
        <table className={cx('calc-table', DATA_TABLE_BODY)}>
          <caption className="sr-only">
            Values worked out for every record
          </caption>
          <thead>
            <tr>
              <th
                scope="col"
                className={cx(DATA_TABLE_HEAD, 'pr-3 pl-6 text-left')}
              >
                Record
              </th>
              <th
                scope="col"
                className={cx(
                  DATA_TABLE_HEAD,
                  DATA_TABLE_NAME_COLUMN,
                  'pr-3 text-left',
                )}
              >
                <span className="sr-only">Name</span>
              </th>
              {calculations.map((c) => (
                <th
                  key={c.id}
                  scope="col"
                  className={cx(DATA_TABLE_HEAD, 'pl-3 text-right last:pr-4')}
                >
                  <Tooltip label={c.name} description={c.text}>
                    <span
                      role="button"
                      tabIndex={0}
                      className="cursor-help select-text"
                    >
                      {c.name}
                    </span>
                  </Tooltip>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={calculations.length + 2}
                  className="text-muted px-6 py-2.75"
                >
                  Every value matches the model.
                </td>
              </tr>
            ) : null}
            {rows.map((row, rowIndex) => {
              const expanded = open.has(row.key);
              const differs = calculations.some(
                (c) => check?.cells[row.key]?.[c.id]?.agrees === false,
              );
              return (
                <Fragment key={row.key}>
                  <tr className="calc-row align-top">
                    <th
                      scope="row"
                      className="py-2.75 pr-3 pl-6 text-left font-medium whitespace-nowrap"
                    >
                      <button
                        type="button"
                        aria-expanded={expanded}
                        aria-controls={`${tableId}-${row.key}`}
                        onClick={() => toggle(row.key)}
                        className="calc-row-toggle text-left"
                      >
                        <ChevronTriangleUp
                          aria-hidden
                          className="calc-row-chevron"
                        />
                        <span className={DATA_TABLE_NAME}>{row.key}</span>
                        {differs ? (
                          <span className="sr-only">
                            , differs from the model
                          </span>
                        ) : null}
                      </button>
                      {row.name ? (
                        <span className={DATA_TABLE_NAME_UNDER}>
                          {row.name}
                        </span>
                      ) : null}
                    </th>
                    <td
                      className={cx(
                        DATA_TABLE_NAME_COLUMN,
                        DATA_TABLE_SECONDARY_NAME,
                        'py-2.75 pr-3',
                      )}
                    >
                      {row.name || null}
                    </td>
                    {calculations.map((c) => {
                      const cell = row.values[c.id]!;
                      const cross = check?.cells[row.key]?.[c.id];
                      return (
                        <td
                          key={c.id}
                          className="py-2.25 pl-3 text-right last:pr-4"
                        >
                          <CheckedValue
                            value={cell.value}
                            cross={cross}
                            reveal={reveal}
                            order={[
                              rowIndex * calculations.length +
                                calculations.indexOf(c),
                              rows.length * calculations.length,
                            ]}
                          />
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <td colSpan={calculations.length + 2} className="p-0">
                      <Fold
                        open={expanded}
                        divider={rowIndex < rows.length - 1}
                        id={`${tableId}-${row.key}`}
                        className="px-6 pt-1 pb-4"
                      >
                        <ul className="grid gap-3 ps-5">
                          {calculations.map((c) => {
                            const cell = row.values[c.id]!;
                            const cross = check?.cells[row.key]?.[c.id];
                            return (
                              <li key={c.id} className="grid gap-1.5">
                                <span className="font-medium">{c.name}</span>
                                <p className="text-meta text-muted flex flex-wrap items-center gap-x-1.5 gap-y-1">
                                  <span className="sr-only">Worked out:</span>
                                  {cell.steps.map((step, index) => (
                                    <span key={index} className="contents">
                                      {index ? (
                                        <span aria-hidden>→</span>
                                      ) : null}
                                      <Step text={step} />
                                    </span>
                                  ))}
                                  {cell.steps.length ? (
                                    <span aria-hidden>→</span>
                                  ) : null}
                                  <span className="sr-only">gives</span>
                                  <Pill tone="neutral">
                                    {cell.error ?? cell.value}
                                  </Pill>
                                </p>
                                {cross ? (
                                  <FromModel>
                                    <p className="text-dense">
                                      <span className="font-medium">
                                        Gives {cross.model}.
                                      </span>{' '}
                                      {cross.working}
                                    </p>
                                  </FromModel>
                                ) : null}
                              </li>
                            );
                          })}
                        </ul>
                      </Fold>
                    </td>
                  </tr>
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </DataTable>
  );
}

function CheckedValue({
  value,
  cross,
  reveal,
  order: [index, count],
}: {
  value: number | null;
  cross: CrossCell | undefined;
  reveal: boolean;
  order: [number, number];
}) {
  if (!cross)
    return (
      <span className="calc-value value tabular-nums">{value ?? '—'}</span>
    );
  const Mark = cross.agrees ? Check : Cross;
  return (
    <Tooltip
      label={`The model gives ${cross.model}`}
      description={cross.working}
    >
      <span
        role="button"
        tabIndex={0}
        data-severity={cross.agrees ? 3 : 0}
        data-reveal={reveal || undefined}
        style={{ '--calc-index': index, '--calc-count': count }}
        className="calc-value bg-severity-pill value cursor-help tabular-nums select-text"
      >
        {value ?? '—'}
        <span className="calc-value-tail">
          <span className="text-severity-pill-ink">
            <Mark
              aria-hidden
              size={14}
              strokeWidth={2.75}
              className="flex-none"
            />
            {cross.agrees ? null : cross.model}
          </span>
        </span>
        <span className="sr-only">
          {cross.agrees
            ? ', matches the model'
            : `, the model gives ${cross.model}`}
        </span>
      </span>
    </Tooltip>
  );
}
