'use client';

import { useId } from 'react';
import { AlertBox } from '@/components/ui/alert-box';
import { Reveal } from '@/components/ui/reveal';
import {
  DATA_TABLE_BODY,
  DATA_TABLE_HEAD,
  DATA_TABLE_NAME_COLUMN,
  DATA_TABLE_NAME_UNDER,
  DATA_TABLE_SECONDARY_NAME,
  DATA_TABLE_RULE,
  DATA_TABLE_RULE_ON,
  DataTable,
} from '@/components/ui/data-table';
import { MORPH_WORDS_MS, MorphingText } from '@/components/ui/morphing-text';
import { Pill } from '@/components/ui/pill';
import { cx } from '@/lib/ui/cx';
import type { CellChange } from '@/lib/engine/types';
import { type ModelRunStage } from '@/lib/shell/model-run';
import {
  WriteControls,
  writePreviewNote,
} from '@/components/engine/write-controls';
import type { Decision } from '@/components/engine/propose/types';
import {
  cellUrl,
  SOURCE_KINDS,
  sourceTermsOf,
  type SourceKind,
} from '@/lib/sources/model';
import ChainLink1Filled from 'blode-icons-react/icons/chain-link-1-filled';
import {
  SourceHead,
  SourceOpenLink,
} from '@/components/app-shell/sources/source-head';
import { plural } from '@/lib/ui/plural';

import type { ModelRunView, OutputWrite } from './model-run-thread';

export function Approval({
  stage,
  sourceKind,
  field,
  write,
  names,
  decisions,
  mismatch,
  onWrite,
  onUndo,
  busy,
}: {
  stage: ModelRunStage;
  sourceKind: SourceKind;
  field: string;
  write: NonNullable<ModelRunView['write']>;
  names: Record<string, string>;
  decisions: Record<string, Decision>;
  mismatch: string | null;
  onWrite?: (acknowledged: string[]) => void;
  onUndo?: () => void;
  busy?: boolean;
}) {
  const count = (kind: Decision['kind']) =>
    Object.values(decisions).filter((d) => d.kind === kind).length;
  const written = stage === 'committed' || stage === 'intervention';
  const rows = write.outputs.reduce(
    (total, output) =>
      total + new Set(output.changes.map((change) => change.key)).size,
    0,
  );
  const { noun, resource } = sourceTermsOf(sourceKind);
  const status =
    write.applicationStatus ??
    (stage === 'committed'
      ? 'verified'
      : stage === 'intervention'
        ? 'mismatch'
        : undefined);
  const preview = write.preview;

  return (
    <div className="grid gap-4">
      <Reveal
        show={Boolean(stage === 'intervention' && mismatch)}
        gap="pb-4"
        className="-mb-4"
      >
        <AlertBox>{mismatch}</AlertBox>
      </Reveal>
      <Reveal show={Boolean(write.error)} gap="pb-4" className="-mb-4">
        <AlertBox>{write.error}</AlertBox>
      </Reveal>
      <Reveal show={write.problems.length > 0} gap="pb-4" className="-mb-4">
        <AlertBox>
          <ul className="grid gap-1">
            {write.problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </AlertBox>
      </Reveal>
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone="ready">{count('approve')} approved</Pill>
        {count('change') ? (
          <Pill tone="decision">{count('change')} changed</Pill>
        ) : null}
        {count('reject') ? (
          <Pill tone="neutral">{count('reject')} rejected</Pill>
        ) : null}
      </div>
      {write.outputs.map((output) => (
        <OutputCells
          key={output.id}
          output={output}
          field={field}
          names={names}
          decisions={decisions}
          written={written}
        />
      ))}
      {write.noChanges && !status ? (
        <p className="text-dense">Nothing to write.</p>
      ) : null}
      <div>
        <WriteControls
          outcome={
            status
              ? {
                  noun,
                  status,
                  at: status === 'verified' ? write.writtenAt : null,
                }
              : undefined
          }
          rows={rows}
          note={
            preview &&
            writePreviewNote({ ...preview, rows, resource: resource.singular })
          }
          held={write.held}
          canWrite={
            (stage === 'ready_to_commit' || stage === 'committing') &&
            rows > 0 &&
            status !== 'pending' &&
            write.problems.length === 0
          }
          canUndo={written}
          busy={busy}
          onWrite={onWrite}
          onUndo={onUndo}
        />
      </div>
    </div>
  );
}

function OutputCells({
  output,
  field,
  names,
  decisions,
  written,
}: {
  output: OutputWrite;
  field: string;
  names: Record<string, string>;
  decisions: Record<string, Decision>;
  written: boolean;
}) {
  const source = SOURCE_KINDS[output.kind];
  const titleId = useId();
  const tabs = new Map<string, ReturnType<typeof cellParts>[]>();
  for (const change of output.changes) {
    const cell = cellParts(change);
    tabs.set(cell.tab, [...(tabs.get(cell.tab) ?? []), cell]);
  }
  const figure = 'w-20 text-right tabular-nums';
  return (
    <DataTable as="article" aria-labelledby={titleId}>
      <SourceHead kind={output.kind} title={output.title} titleId={titleId}>
        {output.url ? (
          <SourceOpenLink
            kind={output.kind}
            href={output.url}
            title={output.title}
            quiet
          />
        ) : null}
      </SourceHead>
      <div className="min-w-0 overflow-x-auto">
        <table className={cx('output-cells', DATA_TABLE_BODY)}>
          <caption className="sr-only">
            {written
              ? `What was written to ${output.title}, by tab and cell`
              : `What approving writes to ${output.title}, by tab and cell`}
          </caption>
          <thead>
            <tr>
              <th
                scope="col"
                className={cx(DATA_TABLE_HEAD, 'pr-3 pl-5 text-left')}
              >
                {output.key}
              </th>
              <th
                scope="col"
                className={cx(DATA_TABLE_HEAD, DATA_TABLE_NAME_COLUMN, 'pr-3')}
              >
                <span className="sr-only">Name</span>
              </th>
              <th
                scope="col"
                className={cx(DATA_TABLE_HEAD, 'w-24 px-3 text-left')}
              >
                Cell
              </th>
              <th scope="col" className={cx(DATA_TABLE_HEAD, 'px-3', figure)}>
                Before
              </th>
              <th
                scope="col"
                className={cx(DATA_TABLE_HEAD, 'pr-5 pl-3', figure)}
              >
                After
              </th>
            </tr>
          </thead>
          {[...tabs].map(([tab, cells]) => (
            <tbody key={tab}>
              <tr>
                <th
                  scope="colgroup"
                  colSpan={5}
                  className="pt-5 pb-2 pl-5 text-left"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-semibold">{tab}</span>
                    <Fact text={plural(cells.length, 'value')} />
                    <span
                      aria-hidden
                      className="border-raised-ring border-b-section min-w-0 flex-1"
                    />
                  </span>
                </th>
              </tr>
              {cells.map((cell, index) => {
                const changed = decisions[cell.key]?.kind === 'change';
                const resourceId = output.resourceIds?.[tab];
                const rule = index > 0;
                const last = index === cells.length - 1;
                const rowY = last ? 'pt-2.5 pb-3' : 'py-2.5';
                return (
                  <tr key={`${cell.key}-${cell.field}-${cell.address}`}>
                    <th
                      scope="row"
                      className={cx(
                        'pr-3 pl-(--row-rule-inset) text-left font-normal whitespace-nowrap',
                        rowY,
                        rule && DATA_TABLE_RULE,
                      )}
                    >
                      <span className="font-label">{cell.key}</span>
                      {names[cell.key] ? (
                        <span className={DATA_TABLE_NAME_UNDER}>
                          {names[cell.key]}
                        </span>
                      ) : null}
                    </th>
                    <td
                      className={cx(
                        DATA_TABLE_NAME_COLUMN,
                        DATA_TABLE_SECONDARY_NAME,
                        'pr-3',
                        rowY,
                        rule && DATA_TABLE_RULE_ON,
                      )}
                    >
                      {names[cell.key] ?? null}
                      {changed ? (
                        <span className="text-meta text-muted font-normal">
                          {' · changed'}
                        </span>
                      ) : null}
                    </td>
                    <td
                      className={cx('px-3', rowY, rule && DATA_TABLE_RULE_ON)}
                    >
                      {output.url &&
                      (output.kind !== 'google-sheets' ||
                        resourceId !== undefined) ? (
                        <a
                          href={cellUrl(
                            output.kind,
                            output.url,
                            resourceId,
                            cell.address,
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="cell-link value text-meta"
                        >
                          {cell.address}
                          <ChainLink1Filled
                            aria-hidden
                            className="cell-link-icon"
                          />
                          <span className="sr-only">
                            {`, ${tab} in ${output.title}, ${source.name} (opens in a new tab)`}
                          </span>
                        </a>
                      ) : (
                        <span className="value text-meta">{cell.address}</span>
                      )}
                    </td>
                    <td
                      className={cx(
                        'value text-muted px-3',
                        rowY,
                        figure,
                        rule && DATA_TABLE_RULE_ON,
                      )}
                    >
                      {cell.before === null || cell.before === '' ? (
                        <>
                          <span aria-hidden>—</span>
                          <span className="sr-only">Empty</span>
                        </>
                      ) : (
                        String(cell.before)
                      )}
                    </td>
                    <td
                      className={cx(
                        'value pr-5 pl-3 font-semibold',
                        rowY,
                        figure,
                        rule && DATA_TABLE_RULE_ON,
                      )}
                    >
                      {cell.after}
                      <span className="sr-only"> {field}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      </div>
    </DataTable>
  );
}

const cellParts = (change: CellChange) => {
  const at = change.cell.lastIndexOf('!');
  return {
    ...change,
    tab: at < 0 ? '' : change.cell.slice(0, at),
    address: change.cell.slice(at + 1),
  };
};

export function Fact({ text }: { text: string }) {
  return (
    <span className="thread-step-fact">
      <MorphingText text={text} duration={MORPH_WORDS_MS} />
    </span>
  );
}
