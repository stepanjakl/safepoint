'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { inferRouterOutputs } from '@trpc/server';
import { useMemo, useSyncExternalStore } from 'react';
import { useTRPC } from '@/components/trpc/provider';
import {
  createStoredRecord,
  isNullableText,
  isObject,
  parseStored,
  recordOf,
} from '../stored-record';
import type { ProcessSummary } from '@/lib/shell/model';
import type { AppRouter } from '@/server/api/root';

type Drafts = Record<string, { draft: string | null }>;
const isDrafts = recordOf(
  (value): value is Drafts[string] =>
    isObject(value) && isNullableText(value.draft),
);
const store = createStoredRecord<Drafts>(
  'safepoint.instructions.v3',
  'safepoint:instructions',
);
const parse = (value: string | null) => parseStored(isDrafts, value, {});

type Earlier = Record<
  string,
  {
    published: { text: string; publishedAt: string; note: string | null }[];
    draft: string | null;
  }
>;
const isPublished = (
  value: unknown,
): value is Earlier[string]['published'][number] =>
  isObject(value) &&
  typeof value.text === 'string' &&
  value.text.length > 0 &&
  typeof value.publishedAt === 'string' &&
  isNullableText(value.note);
const isEarlier = recordOf(
  (value): value is Earlier[string] =>
    isObject(value) &&
    Array.isArray(value.published) &&
    value.published.every(isPublished) &&
    isNullableText(value.draft),
);
const EARLIER_KEY = 'safepoint.instructions.v2';
const earlierStore = createStoredRecord<Earlier>(
  EARLIER_KEY,
  'safepoint:instructions',
);
const parseEarlier = (value: string | null) =>
  parseStored(isEarlier, value, {});

type Listed = inferRouterOutputs<AppRouter>['instructions']['list'];
type Published = inferRouterOutputs<AppRouter>['instructions']['publish'];

export type InstructionVersion = {
  hash: string | null;
  version: string;
  text: string;
  updatedLabel: string;
  author: string;
  note: string | null;
  promptedBy: string | null;
  changes: string[];
};

const PUBLISHED_AT = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Europe/London',
});

function publishedLabel(iso: string): string {
  const parts = Object.fromEntries(
    PUBLISHED_AT.formatToParts(new Date(iso)).map((part) => [
      part.type,
      part.value,
    ]),
  );
  return `${parts.weekday} ${parts.day} ${(parts.month ?? '').slice(0, 3)} · ${parts.hour}:${parts.minute}`;
}

function versionNumber(version: string): number {
  const number = Number.parseInt(version.replace(/\D/g, ''), 10);
  return Number.isFinite(number) ? number : 1;
}

const viewOf = (kept: Listed['versions'][number]): InstructionVersion => ({
  hash: kept.hash,
  version: kept.version,
  text: kept.text,
  updatedLabel:
    kept.updatedLabel ?? `Published ${publishedLabel(kept.publishedAt)}`,
  author: kept.publishedBy ?? 'Published here',
  note: kept.note,
  promptedBy: kept.promptedBy,
  changes: kept.changes,
});

export const labelDate = (updatedLabel: string) =>
  updatedLabel.replace(/^(Updated|Published|Drafted|Written)\s+/, '');

function dayOf(label: string) {
  const match = /(\d{1,2}) ([A-Z][a-z]{2})[a-z]*\.?(?: (\d{4}))?/.exec(label);
  if (!match) return null;
  return { day: match[1]!, month: match[2]!, year: match[3] ?? null };
}

export function liveRange(versions: InstructionVersion[], index: number) {
  const from = dayOf(versions[index]!.updatedLabel);
  const nextLabel = versions[index + 1]?.updatedLabel;
  const to = nextLabel ? dayOf(nextLabel) : null;
  const latest =
    versions
      .map((version) => dayOf(version.updatedLabel)?.year ?? null)
      .findLast((year) => year !== null) ?? null;
  if (!from || (nextLabel && !to)) {
    const raw = labelDate(versions[index]!.updatedLabel);
    return nextLabel ? `${raw} – ${labelDate(nextLabel)}` : `Since ${raw}`;
  }
  const year = (at: { year: string | null }) =>
    at.year && at.year !== latest ? `, ${at.year}` : '';
  const start = `${from.month} ${from.day}${year(from)}`;
  if (!to) return `${start} – now`;
  const sameMonth = to.month === from.month && to.year === from.year;
  return sameMonth
    ? `${start.replace(year(from), '')} – ${to.day}${year(to)}`
    : `${start} – ${to.month} ${to.day}${year(to)}`;
}

export function useInstructions(
  processId: string,
  instructions: ProcessSummary['instructions'],
) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const listing = trpc.instructions.list.queryOptions({ process: processId });
  const asked = useQuery(listing);
  const raw = useSyncExternalStore(store.subscribe, store.read, store.server);
  const stored = useMemo(() => parse(raw)[processId], [raw, processId]);
  const earlierRaw = useSyncExternalStore(
    earlierStore.subscribe,
    earlierStore.read,
    earlierStore.server,
  );
  const earlierDraft = useMemo(
    () => parseEarlier(earlierRaw)[processId]?.draft ?? null,
    [earlierRaw, processId],
  );
  const draft = stored ? stored.draft : earlierDraft;
  const earlier = useMemo(
    () =>
      (parseEarlier(earlierRaw)[processId]?.published ?? []).map((one) => ({
        text: one.text,
        label: `Published ${publishedLabel(one.publishedAt)}`,
      })),
    [earlierRaw, processId],
  );

  const versions = useMemo<InstructionVersion[]>(
    () =>
      asked.data
        ? asked.data.versions.map(viewOf)
        : [...instructions.previous, instructions].map((version) => ({
            hash: null,
            version: version.version,
            text: version.text,
            updatedLabel: version.updatedAt,
            author: version.author,
            note: version.note,
            promptedBy: version.promptedBy,
            changes: version.changes,
          })),
    [asked.data, instructions],
  );
  const next =
    asked.data?.next ??
    `v${Math.max(...versions.map((v) => versionNumber(v.version))) + 1}`;

  const publishing = useMutation(
    trpc.instructions.publish.mutationOptions({
      onSuccess: ({ version, created }: Published) => {
        if (!created) return;
        queryClient.setQueryData(listing.queryKey, (list) =>
          list
            ? {
                versions: [...list.versions, version],
                next: `v${versionNumber(version.version) + 1}`,
              }
            : list,
        );
      },
    }),
  );

  const saveStored = (draft: string | null) =>
    store.save({ ...parse(store.read()), [processId]: { draft } });

  return {
    versions,
    current: versions.at(-1)!,
    next,
    kept: asked.data !== undefined,
    draft,
    earlier,
    dismissEarlier: () => {
      const all = parseEarlier(earlierStore.read());
      earlierStore.save({
        ...all,
        [processId]: { published: [], draft: all[processId]?.draft ?? null },
      });
    },
    saveDraft: (text: string) => saveStored(text),
    discardDraft: () => saveStored(null),
    publish: async (
      text: string,
      note: string | null,
    ): Promise<{ version: InstructionVersion; created: boolean }> => {
      const answer = await publishing.mutateAsync({
        process: processId,
        text,
        note,
      });
      saveStored(null);
      return { version: viewOf(answer.version), created: answer.created };
    },
    publishing: publishing.isPending,
    publishError: publishing.error?.message ?? null,
    resetPublish: publishing.reset,
  };
}
