'use client';

import { useMemo } from 'react';
import { cx } from '@/lib/ui/cx';
import { diffText } from '@/lib/shell/instruction-diff';

const KINDS = {
  same: { sign: '', said: '', row: 'text-muted', ink: '' },
  changed: { sign: '±', said: 'Changed: ', row: '', ink: 'text-muted' },
  removed: {
    sign: '−',
    said: 'Removed: ',
    row: 'bg-diff-removed text-state-blocked',
    ink: 'text-diff-removed-sign',
  },
  added: {
    sign: '+',
    said: 'Added: ',
    row: 'bg-diff-added text-state-verified',
    ink: 'text-diff-added-sign',
  },
} as const;

export function TextDiff({
  before,
  after,
  label,
}: {
  before: string;
  after: string;
  label: string;
}) {
  const paragraphs = useMemo(() => {
    let oldNumber = 0;
    let newNumber = 0;
    const numbered = [];
    for (const paragraph of diffText(before, after).paragraphs) {
      if (paragraph.kind !== 'added') oldNumber += 1;
      if (paragraph.kind !== 'removed') newNumber += 1;
      numbered.push({
        ...paragraph,
        number: paragraph.kind === 'removed' ? oldNumber : newNumber,
      });
    }
    return numbered;
  }, [before, after]);
  return (
    <ol aria-label={label} className="text-body grid gap-1 leading-relaxed">
      {paragraphs.map((paragraph, index) => {
        const kind = KINDS[paragraph.kind];
        return (
          <li
            key={index}
            className={cx(
              'rounded-control diff-clause-row whitespace-pre-line',
              kind.row,
            )}
          >
            <span aria-hidden="true" className="clause-number value text-micro">
              {String(paragraph.number).padStart(2, '0')}
            </span>
            <span
              aria-hidden="true"
              className={cx('text-center font-semibold', kind.ink)}
            >
              {kind.sign}
            </span>
            <span>
              {kind.said ? <span className="sr-only">{kind.said}</span> : null}
              <span className="sr-only">Paragraph {paragraph.number}: </span>
              {paragraph.kind === 'changed'
                ? paragraph.segments.map((segment, at) =>
                    segment.kind === 'same' ? (
                      <span key={at}>{segment.text}</span>
                    ) : segment.kind === 'removed' ? (
                      <del
                        key={at}
                        className="bg-diff-removed text-state-blocked"
                      >
                        <span className="sr-only">[removed: </span>
                        {segment.text}
                        <span className="sr-only">]</span>
                      </del>
                    ) : (
                      <ins
                        key={at}
                        className="bg-diff-added text-state-verified"
                      >
                        <span className="sr-only">[added: </span>
                        {segment.text}
                        <span className="sr-only">]</span>
                      </ins>
                    ),
                  )
                : paragraph.text}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
