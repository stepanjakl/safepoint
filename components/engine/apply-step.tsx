'use client';

import { useMutation } from '@tanstack/react-query';
import type { inferRouterOutputs } from '@trpc/server';
import { useEffect, useEffectEvent, useRef, useState } from 'react';

import type { RunProcessId } from '@/components/app-shell/runs/kept-runs';
import { Lede, saidBy } from '@/components/engine/trial-parts';
import { useTRPC } from '@/components/trpc/provider';
import { AlertBox } from '@/components/ui/alert-box';
import { Button } from '@/components/ui/button';
import { Loader } from '@/components/ui/loader';
import { MorphingText } from '@/components/ui/morphing-text';
import { Reveal } from '@/components/ui/reveal';
import { useLoader } from '@/components/ui/working-mark';
import {
  DATA_TABLE_BODY,
  DATA_TABLE_HEAD,
  DATA_TABLE_NAME,
  DATA_TABLE_NAME_COLUMN,
  DATA_TABLE_NAME_UNDER,
  DATA_TABLE_SECONDARY_NAME,
  DATA_TABLE_RULE,
  DATA_TABLE_RULE_ON,
  DataTable,
} from '@/components/ui/data-table';
import { cx } from '@/lib/ui/cx';
import type { Application, CellChange } from '@/lib/engine/types';
import type { DefinitionSubject } from '@/lib/engine/subject';
import { sourceTermsOf } from '@/lib/sources/model';
import type { AppRouter } from '@/server/api/root';

import { WriteControls, writePreviewNote } from './write-controls';
import type { Decision } from './propose/types';
import { plural } from '@/lib/ui/plural';

type Replies = inferRouterOutputs<AppRouter>['application'];
type ApplyReply = Replies['preview'] | Replies['write'] | Replies['undo'];
type Preview = Extract<ApplyReply, { kind: 'preview' }>;

export type ApplyProgress = { status: Application['status'] | null };

const STANDS: Application['status'][] = ['verified', 'mismatch'];

const NO_LONGER_FIT =
  'The rules this run used no longer fit its read. Go back to Propose.';

export function ApplyStep({
  subject,
  run,
  decisions,
  onProgress,
  onReadyChange,
  mock,
}: {
  subject: DefinitionSubject;
  run: { process: RunProcessId; runId: string };
  decisions: Record<string, Decision>;
  onProgress: (progress: ApplyProgress) => void;
  onReadyChange?: (ready: boolean) => void;
  mock?: {
    preview: Preview;
    onWrite?: () => void;
    onUndo?: () => void;
  };
}) {
  const trpc = useTRPC();
  const previewing = useMutation(trpc.application.preview.mutationOptions());
  const writing = useMutation(
    trpc.application.write.mutationOptions({ retry: false }),
  );
  const writingLoader = useLoader(writing.isPending);
  const undoing = useMutation(
    trpc.application.undo.mutationOptions({ retry: false }),
  );
  const report = useRef(onProgress);
  useEffect(() => {
    report.current = onProgress;
  });
  const [previewState, setPreview] = useState<Preview | null>(null);
  const [applicationState, setApplication] = useState<Application | null>(null);
  const preview = mock?.preview ?? previewState;
  const application = mock ? mock.preview.application : applicationState;
  const [failure, setFailure] = useState<string | null>(null);
  const [acting, setActing] = useState(false);
  const answer = (reply: ApplyReply) => {
    setFailure(null);
    if (reply.kind === 'stale') return setFailure(NO_LONGER_FIT);
    if (reply.kind === 'preview') setPreview(reply);
    setApplication(reply.application);
    report.current({ status: reply.application?.status ?? null });
  };
  const latest = useRef(0);
  const settle = (
    asked: Promise<ApplyReply>,
    then?: (reply: ApplyReply | null) => void,
  ) => {
    const at = ++latest.current;
    void asked.then(
      (reply) => {
        if (at === latest.current) answer(reply);
        then?.(reply);
      },
      (error: unknown) => {
        if (at === latest.current)
          setFailure(saidBy(error) ?? 'The request failed.');
        then?.(null);
      },
    );
  };

  const askPreview = () => {
    if (mock) return;
    settle(previewing.mutateAsync(run), () => onReadyChange?.(true));
  };
  const askAgain = () => {
    setFailure(null);
    askPreview();
  };

  const decidedKey = JSON.stringify(
    Object.entries(decisions).map(([key, one]) => [key, one.at]),
  );
  const mocked = mock !== undefined;
  const mockStatus = mock?.preview.application?.status ?? null;
  const previewNow = useEffectEvent(() => {
    if (mocked) {
      report.current({ status: mockStatus });
      onReadyChange?.(true);
      return;
    }
    askPreview();
  });
  useEffect(
    () => previewNow(),
    [run.process, run.runId, decidedKey, mocked, mockStatus],
  );

  const write = (acknowledged: string[]) => {
    if (mock) {
      mock.onWrite?.();
      return;
    }
    setActing(true);
    settle(writing.mutateAsync({ ...run, acknowledged }), () => {
      setActing(false);
    });
  };
  const undo = () => {
    if (mock) {
      mock.onUndo?.();
      return;
    }
    setActing(true);
    settle(undoing.mutateAsync(run), (reply) => {
      setActing(false);
      if (reply?.kind === 'applied') askPreview();
    });
  };

  const standing = application && STANDS.includes(application.status);
  const unconfirmed = application?.status === 'pending';
  const output = subject.data.output;
  const { noun, resource } = sourceTermsOf(subject.data.source);
  const count = (kind: Decision['kind']) =>
    Object.values(decisions).filter((d) => d.kind === kind).length;
  const changes =
    standing || unconfirmed ? application.changes : (preview?.changes ?? []);
  const rows = new Set(changes.map((change) => change.key)).size;
  const held = preview?.newlyFailing ?? [];
  const refused = preview?.problems ?? [];
  const canWrite =
    preview && !preview.notWritable && rows > 0 && !refused.length;

  return (
    <div className="grid gap-4">
      <Lede>
        What the decided proposal writes
        {output ? (
          <>
            {' '}
            to the <span className="font-medium">{output.tab}</span>{' '}
            {resource.singular}
          </>
        ) : null}
        , cell by cell. Nothing is written until you confirm it.
      </Lede>
      <p className="text-dense">
        Approved {count('approve')}, changed {count('change')}, rejected{' '}
        {count('reject')}.{' '}
        <span className="text-muted">
          <MorphingText
            text={
              preview || standing || unconfirmed
                ? rows
                  ? `${plural(rows, 'row')} to write.`
                  : 'Nothing to write.'
                : failure
                  ? 'What it would write is not known yet.'
                  : 'Working out what it writes…'
            }
          />
        </span>
      </p>
      <div className="-mt-4 grid">
        <Reveal show={Boolean(failure)} gap="pt-4">
          <AlertBox
            action={
              mock ? undefined : (
                <Button
                  size="small"
                  isDisabled={acting || previewing.isPending}
                  onPress={askAgain}
                >
                  Try again
                </Button>
              )
            }
          >
            {failure}
          </AlertBox>
        </Reveal>
        <Reveal show={changes.length > 0} gap="pt-4">
          <ChangesTable
            fields={subject.proposal}
            changes={changes}
            names={preview?.names ?? {}}
            outputKey={output?.key}
            written={Boolean(standing)}
          />
        </Reveal>
        <Reveal show={Boolean(!standing && preview?.notWritable)} gap="pt-4">
          <p className="text-meta text-muted">{preview?.notWritable}</p>
        </Reveal>
        <Reveal
          show={Boolean(!standing && !unconfirmed && refused.length)}
          gap="pt-4"
        >
          <AlertBox>
            <ul className="list-disc pl-5">
              {refused.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          </AlertBox>
        </Reveal>
        <WriteControls
          gap="pt-4"
          outcome={
            application
              ? {
                  noun,
                  status: application.status,
                  at:
                    application.status === 'undone'
                      ? application.undoneAt
                      : application.at,
                  error:
                    application.status === 'undone' ? null : application.error,
                }
              : undefined
          }
          progress={
            writingLoader.phase === 'shown' ||
            writingLoader.phase === 'slow' ? (
              <Loader
                phase={writingLoader.phase}
                label="Writing the approved changes…"
                announce={false}
              />
            ) : null
          }
          rows={rows}
          note={
            preview
              ? writePreviewNote({
                  rows,
                  tab: preview.tab,
                  tabExists: preview.tabExists,
                  resource: resource.singular,
                })
              : undefined
          }
          held={held}
          canWrite={Boolean(canWrite && !standing && !unconfirmed)}
          canUndo={Boolean(standing)}
          busy={acting}
          onWrite={write}
          onUndo={undo}
        />
      </div>
    </div>
  );
}

function ChangesTable({
  fields,
  changes,
  names,
  outputKey,
  written,
}: {
  fields: DefinitionSubject['proposal'];
  changes: CellChange[];
  names: Record<string, string>;
  outputKey: string | undefined;
  written: boolean;
}) {
  const keys = [...new Set(changes.map((change) => change.key))];
  return (
    <DataTable>
      <div className="min-w-0 overflow-x-auto">
        <table className={DATA_TABLE_BODY}>
          <caption className="sr-only">
            {written
              ? 'What was written, before and after'
              : 'What would be written, before and after'}
          </caption>
          <thead>
            <tr>
              <th
                scope="col"
                className={cx(DATA_TABLE_HEAD, 'pr-3 pl-4 text-left')}
              >
                {outputKey ?? 'Record'}
              </th>
              <th
                scope="col"
                className={cx(DATA_TABLE_HEAD, DATA_TABLE_NAME_COLUMN, 'pr-3')}
              >
                <span className="sr-only">Name</span>
              </th>
              {fields.map((field) => (
                <th
                  key={field.id}
                  scope="col"
                  className={cx(DATA_TABLE_HEAD, 'pr-4 pl-3 text-right')}
                >
                  {field.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {keys.map((key, index) => (
              <tr key={key}>
                <th
                  scope="row"
                  className={cx(
                    'py-2.75 pr-3 pl-4 text-left font-normal whitespace-nowrap',
                    index > 0 && DATA_TABLE_RULE,
                  )}
                >
                  <span className={DATA_TABLE_NAME}>{key}</span>
                  {names[key] ? (
                    <span className={DATA_TABLE_NAME_UNDER}>{names[key]}</span>
                  ) : null}
                </th>
                <td
                  className={cx(
                    DATA_TABLE_NAME_COLUMN,
                    DATA_TABLE_SECONDARY_NAME,
                    'py-2.75 pr-3',
                    index > 0 && DATA_TABLE_RULE_ON,
                  )}
                >
                  {names[key] ?? null}
                </td>
                {fields.map((field) => {
                  const change = changes.find(
                    (c) => c.key === key && c.field === field.id,
                  );
                  return (
                    <td
                      key={field.id}
                      title={change?.cell}
                      className={cx(
                        'value py-2.75 pr-4 pl-3 text-right tabular-nums',
                        index > 0 && DATA_TABLE_RULE_ON,
                      )}
                    >
                      <span className="text-muted">
                        {change?.before === null || change?.before === undefined
                          ? '—'
                          : String(change.before)}
                      </span>{' '}
                      <span aria-hidden className="text-muted">
                        →
                      </span>
                      <span className="sr-only">becomes</span>{' '}
                      <span className="font-medium">{change?.after}</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </DataTable>
  );
}
