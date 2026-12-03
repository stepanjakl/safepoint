'use client';

import Check from 'blode-icons-react/icons/checkmark-1-small';
import Cross from 'blode-icons-react/icons/cross-small';
import SparkleFilled from 'blode-icons-react/icons/sparkle-filled';
import type { ReactNode } from 'react';

import { Code } from '@/components/engine/trial-parts';
import { Pill } from '@/components/ui/pill';
import type { DefinitionSubject } from '@/lib/engine/subject';
import type { Definition } from '@/lib/engine/types';
import { TRIED } from '@/lib/engine/markers';

function byRecord(examples: Definition['examples']) {
  const groups = new Map<string, Definition['examples']>();
  for (const example of examples)
    groups.set(example.key, [...(groups.get(example.key) ?? []), example]);
  return [...groups];
}

const shown = (value: number) => String(Number(value.toFixed(6)));

export const said = (item: Definition, value: boolean | number | null) =>
  value === null
    ? '—'
    : typeof value === 'boolean'
      ? value
        ? 'holds'
        : 'fails'
      : shown(value);

export function FromModel({
  label,
  children,
}: {
  label?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="rules-model" data-labelled={label ? '' : undefined}>
      {label ? (
        <>
          <SparkleFilled aria-hidden className="rules-model-mark" />
          <div className="rules-model-label text-meta text-state-advisory">
            {label}
          </div>
        </>
      ) : null}
      <div className="rules-model-body grid gap-1">{children}</div>
    </div>
  );
}

const RecordName = ({
  recordKey,
  names,
}: {
  recordKey: string;
  names: Record<string, string>;
}) => (
  <span>
    <span className="font-medium">{recordKey}</span>
    {names[recordKey] ? (
      <span className="text-muted"> [{names[recordKey]}]</span>
    ) : null}
  </span>
);

function Outcome({
  item,
  example,
}: {
  item: Definition;
  example: Definition['examples'][number];
}) {
  return (
    <>
      <Pill tone="neutral">{example.error ?? said(item, example.actual)}</Pill>
      {example.agrees ? (
        <Pill tone="ready">
          <Check aria-hidden size={12} strokeWidth={2.75} className="me-1" />
          Matches the model
        </Pill>
      ) : (
        <Pill tone="blocked">
          <Cross aria-hidden size={12} strokeWidth={2.75} className="me-1" />
          Doesn&rsquo;t match the model
        </Pill>
      )}
    </>
  );
}

function Working({
  item,
  example,
  steps = [],
}: {
  item: Definition;
  example: Definition['examples'][number];
  steps: string[] | undefined;
}) {
  return (
    <p className="text-meta text-muted flex flex-wrap items-center gap-x-1.5 gap-y-1">
      <span className="sr-only">Worked out by the app:</span>
      {steps.map((step, index) => (
        <span key={index} className="contents">
          {index ? <span aria-hidden>→</span> : null}
          {item.shape ? <span>{step}</span> : <Step text={step} />}
        </span>
      ))}
      {steps.length ? <span aria-hidden>→</span> : null}
      <span className="sr-only">gives</span>
      <Outcome item={item} example={example} />
    </p>
  );
}

function Reasoning({
  item,
  example,
}: {
  item: Definition;
  example: Definition['examples'][number];
}) {
  const verdict =
    typeof example.expect === 'boolean'
      ? example.expect
        ? 'Holds.'
        : 'Fails.'
      : `Gives ${said(item, example.expect)}.`;
  return (
    <FromModel>
      <p className="text-dense italic">
        <span className="font-medium">{verdict}</span> {example.why}
      </p>
    </FromModel>
  );
}

const TRIED_TONE = 'text-state-advisory';
export const TRIED_VARIABLE =
  'bg-tried-face text-state-advisory rounded-control px-1 font-semibold';

export const DEFINED_NAME =
  'bg-surface-floating text-state-advisory rounded-control px-1 font-semibold';

export function Assignment({
  name,
  face,
  children,
}: {
  name: string;
  face: string;
  children: ReactNode;
}) {
  return (
    <code className="value text-meta inline-flex flex-wrap items-center gap-1.5">
      <span className={face}>{name}</span>
      <span className="text-muted">=</span>
      <span className="font-semibold">{children}</span>
    </code>
  );
}

const ProposedValue = ({ id, value }: { id: string; value: number }) => (
  <Assignment name={id} face={TRIED_VARIABLE}>
    {value}
  </Assignment>
);

export function Step({ text }: { text: string }) {
  const parts = text.split(new RegExp(`${TRIED[0]}(.*?)${TRIED[1]}`));
  return (
    <Code>
      {parts.map((part, index) =>
        index % 2 ? (
          <span key={index} className={`${TRIED_TONE} font-semibold`}>
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </Code>
  );
}

const RECORD =
  'border-rule-faint grid gap-4 border-t pt-5 first:border-t-0 first:pt-0';

export function Examples({
  subject,
  item,
  names,
  working,
}: {
  subject: DefinitionSubject;
  item: Definition;
  names: Record<string, string>;
  working: string[][];
}) {
  const title = item.name;
  return (
    <>
      {item.result === 'number' ? (
        <ul className="grid gap-5 px-4" aria-label={`Examples for ${title}`}>
          {item.examples.map((example, index) => (
            <li key={index} className={RECORD}>
              <p className="text-dense">
                <RecordName recordKey={example.key} names={names} />
              </p>
              <Reasoning item={item} example={example} />
              <Working item={item} example={example} steps={working[index]} />
            </li>
          ))}
        </ul>
      ) : (
        <ul className="grid gap-5 px-4" aria-label={`Examples for ${title}`}>
          {byRecord(item.examples).map(([key, examples]) => (
            <li key={key} className={RECORD}>
              <p className="text-dense flex flex-wrap items-baseline gap-x-2">
                <RecordName recordKey={key} names={names} />
              </p>
              {examples.map((example, index) => (
                <div key={index} className="grid gap-2">
                  <p className="text-dense flex flex-wrap items-center gap-x-2 gap-y-1">
                    {subject.proposal
                      .filter((field) => field.id in example.inputs)
                      .map((field) => (
                        <ProposedValue
                          key={field.id}
                          id={field.id}
                          value={example.inputs[field.id]!}
                        />
                      ))}
                  </p>
                  <Reasoning item={item} example={example} />
                  <Working
                    item={item}
                    example={example}
                    steps={working[item.examples.indexOf(example)]}
                  />
                </div>
              ))}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
