'use client';

import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import {
  runsTally,
  type RunProcessId,
} from '@/components/app-shell/runs/kept-runs';
import { useTRPC } from '@/components/trpc/provider';
import { FadeInPlace } from '@/components/ui/fade-in-place';
import { Glyph } from '@/components/ui/glyph';
import { MorphingText } from '@/components/ui/morphing-text';
import { playSound } from '@/components/ui/sound';
import { WorkingMark } from '@/components/ui/working-mark';
import { plural } from '@/lib/ui/plural';

const REFRESH_MS = 20_000;

export function ProcessRunsBadge({
  processId,
  name,
  className,
}: {
  processId: string;
  name: string;
  className: string;
}) {
  const trpc = useTRPC();
  const runs = useQuery(
    trpc.runs.list.queryOptions(
      { process: processId as RunProcessId },
      { retry: false, refetchInterval: REFRESH_MS },
    ),
  );
  const tally = runs.data ? runsTally(runs.data) : null;
  useTurnSound(tally?.waiting ?? null);
  const waiting = tally?.waiting ?? 0;
  const working = tally?.working ?? false;
  const label = waiting
    ? `${name}: ${plural(waiting, 'run waits', 'runs wait')} for you`
    : `${name}: a run is working`;
  return (
    <FadeInPlace show={waiting > 0 || working} className="flex-none">
      <span
        role="img"
        aria-label={label}
        className={className}
        data-tone={waiting ? 'decision' : undefined}
      >
        {waiting ? (
          <>
            <Glyph name="circle" size={9} />
            <MorphingText text={String(waiting)} />
          </>
        ) : (
          <WorkingMark className="size-3" />
        )}
      </span>
    </FadeInPlace>
  );
}

function useTurnSound(waiting: number | null) {
  const known = useRef<number | null>(null);
  useEffect(() => {
    if (waiting === null) return;
    if (known.current !== null && waiting > known.current) playSound('turn');
    known.current = waiting;
  }, [waiting]);
}
