'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { useTRPC } from '@/components/trpc/provider';
import { MorphingText } from '@/components/ui/morphing-text';
import type { DraftingModel } from '@/lib/models';

const POLL_MS = 3000;

const clock = (at: number) =>
  new Date(at).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });
const seconds = (until: number) =>
  Math.max(1, Math.ceil((until - Date.now()) / 1000));
const shortName = (id: string) => id.replace(/^gemini-/, '');

export function ModelLimits({
  model,
  enabled = true,
}: {
  model: DraftingModel;
  enabled?: boolean;
}) {
  const trpc = useTRPC();
  const query = useQuery(
    trpc.modelLimits.get.queryOptions(
      { model },
      {
        enabled,
        refetchInterval: enabled ? POLL_MS : false,
        staleTime: 0,
        structuralSharing: false,
        placeholderData: keepPreviousData,
      },
    ),
  );
  const limits = query.isError ? null : query.data;
  if (!limits) return null;
  return (
    <div className="text-meta text-muted grid gap-0.5">
      <p>
        {limits.models.length > 1
          ? `${limits.models.map(shortName).join(' and ')} share a quota: `
          : ''}
        <MorphingText
          text={
            limits.perDay === null
              ? `${limits.usedToday} requests today`
              : `${limits.usedToday} of ${limits.perDay} requests today`
          }
        />
        , {limits.perMinute} a minute.
        {limits.restingUntil
          ? ` Out of quota until ${clock(limits.restingUntil)}.`
          : ''}
      </p>
      <p role="status">
        {limits.waitingUntil ? (
          <>
            <span className="sr-only">Waiting for a request slot.</span>
            <span aria-hidden>
              <MorphingText
                text={`Waiting ${seconds(limits.waitingUntil)} s for a request slot.`}
              />
            </span>
          </>
        ) : null}
      </p>
    </div>
  );
}
