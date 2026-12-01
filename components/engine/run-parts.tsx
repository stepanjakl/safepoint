'use client';

import { useSyncExternalStore } from 'react';

import { readRunDebug, subscribe } from '@/components/dev/design-preferences';
import { AlertBox } from '@/components/ui/alert-box';
import { Button } from '@/components/ui/button';
import type { RunSelection } from '@/components/app-shell/runs/run-selection';
import { modelPlanLabel, type ModelPlan } from '@/lib/models';
import { RequestBubble } from '@/components/app-shell/thread/thread-page';

export function useRunDebug(): boolean {
  return useSyncExternalStore(subscribe, readRunDebug, () => false);
}

export function DiscardRun({
  selection,
  id,
  words,
}: {
  selection: RunSelection;
  id: string;
  words?: string;
}) {
  return (
    <>
      <Button
        aria-disabled={selection.discarding || undefined}
        onPress={() => {
          if (selection.discarding) return;
          void selection.discard(id).then((done) => {
            if (done)
              requestAnimationFrame(() =>
                requestAnimationFrame(() =>
                  document
                    .querySelector<HTMLElement>('.sheet-row, #main')
                    ?.focus({ preventScroll: true }),
                ),
              );
          });
        }}
      >
        {selection.discarding ? 'Discarding…' : 'Discard this run'}
      </Button>
      {words ? <span className="text-meta text-muted">{words}</span> : null}
      {selection.discardError ? (
        <AlertBox size="compact">{selection.discardError}</AlertBox>
      ) : null}
    </>
  );
}

export function RunModelLabel({ plan }: { plan: ModelPlan }) {
  return <p className="text-meta text-muted">Using {modelPlanLabel(plan)}</p>;
}

export function RunNote({ text }: { text: string }) {
  return (
    <RequestBubble label="Note" peekLines={5}>
      <p className="text-body break-words whitespace-pre-wrap">{text}</p>
    </RequestBubble>
  );
}

export function InstructionsText({ text }: { text: string }) {
  return (
    <RequestBubble peekLines={10}>
      <div className="grid gap-3">
        {text.split(/\n\s*\n/).map((section, i) => {
          const [first, ...rest] = section.split('\n');
          return rest.length ? (
            <div key={i} className="grid gap-1">
              <p className="font-semibold">{first}</p>
              <p className="whitespace-pre-line">{rest.join('\n')}</p>
            </div>
          ) : (
            <p key={i}>{section}</p>
          );
        })}
      </div>
    </RequestBubble>
  );
}
