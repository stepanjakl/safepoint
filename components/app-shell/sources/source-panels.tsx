'use client';

import type { LastWrite } from '@/lib/engine/apply';
import {
  sourceById,
  type SourceKind,
  type SourceSummary,
  type SourceUse,
} from '@/lib/sources/model';

import { Moment, SourceView } from './source-card';

type Props = {
  uses: readonly SourceUse[];
  initial: Readonly<Record<string, SourceSummary | null>>;
};

function byKind(uses: readonly SourceUse[]) {
  const groups = new Map<SourceKind, SourceUse[]>();
  for (const use of uses) {
    const kind = sourceById(use.source)?.kind;
    if (kind) groups.set(kind, [...(groups.get(kind) ?? []), use]);
  }
  return [...groups];
}

export function SourceInputs({ uses, initial }: Props) {
  return (
    <div className="grid gap-6">
      {byKind(uses).map(([kind, group]) => (
        <SourceView
          key={kind}
          kind={kind}
          uses={group}
          side="inputs"
          initial={initial}
        />
      ))}
    </div>
  );
}

export function SourceOutputs({
  uses,
  initial,
  lastWrite,
}: Props & {
  lastWrite: LastWrite | null;
}) {
  return (
    <div className="grid gap-6">
      {byKind(uses).map(([kind, group]) => (
        <SourceView
          key={kind}
          kind={kind}
          uses={group}
          side="outputs"
          initial={initial}
          details={<Moment label="Last write" at={lastWrite?.at ?? null} />}
        />
      ))}
    </div>
  );
}
