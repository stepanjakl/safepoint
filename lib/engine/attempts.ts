import { AsyncLocalStorage } from 'node:async_hooks';

import { wrapLanguageModel, type LanguageModel } from 'ai';

export type AttemptPurpose =
  'find' | 'write' | 'cross-check' | 'propose' | 'advise';

export type AttemptOutcome =
  'answered' | 'refused' | 'quota' | 'busy' | 'failed';

export type Summary = Record<
  string,
  string | number | boolean | null | string[]
>;

export type Attempt = {
  purpose: AttemptPurpose;
  model: string;
  definitionId: string | null;
  startedAt: Date;
  durationMs: number;
  outcome: AttemptOutcome;
  inputTokens: number | null;
  outputTokens: number | null;
  thinkingTokens: number | null;
  requests: number;
  waitedMs: number;
  asked: Summary;
  answer: Summary | null;
  error: string | null;
};

export type RecordAttempt = (attempt: Attempt) => void;

export type Recording<R> = {
  record?: RecordAttempt;
  purpose: AttemptPurpose;
  definitionId?: string | null;
  asked: Summary;
  judged?: (value: R) => { refused: boolean; answer: Summary };
};

type Tally = {
  requests: number;
  retries: number;
  waitedMs: number;
  input: number | null;
  output: number | null;
  thinking: number | null;
};

const tallies = new AsyncLocalStorage<Tally>();

export const newTally = (): Tally => ({
  requests: 0,
  retries: 0,
  waitedMs: 0,
  input: null,
  output: null,
  thinking: null,
});

export const inTally = <T>(tally: Tally, work: () => Promise<T>) =>
  tallies.run(tally, work);

export function heldFor(ms: number) {
  const tally = tallies.getStore();
  if (tally && ms > 0) tally.waitedMs += Math.round(ms);
}
export function sentAgain() {
  const tally = tallies.getStore();
  if (tally) tally.retries += 1;
}

type Usage = {
  inputTokens?: { total?: number | undefined };
  outputTokens?: { total?: number | undefined; reasoning?: number | undefined };
};
const add = (a: number | null, b: number | undefined) =>
  b === undefined ? a : (a ?? 0) + b;
function addUsage(tally: Tally, usage: Usage | undefined) {
  tally.input = add(tally.input, usage?.inputTokens?.total);
  tally.output = add(tally.output, usage?.outputTokens?.total);
  tally.thinking = add(tally.thinking, usage?.outputTokens?.reasoning);
}

export function counting(model: LanguageModel, tally: Tally): LanguageModel {
  if (typeof model !== 'object' || model.specificationVersion !== 'v4')
    return model;
  return wrapLanguageModel({
    model,
    middleware: {
      specificationVersion: 'v4',
      wrapGenerate: async ({ doGenerate }) => {
        tally.requests += 1;
        const result = await doGenerate();
        addUsage(tally, result.usage as Usage);
        return result;
      },
      wrapStream: async ({ doStream }) => {
        tally.requests += 1;
        const { stream, ...rest } = await doStream();
        return {
          stream: stream.pipeThrough(
            new TransformStream({
              transform(part, into) {
                if (part.type === 'finish')
                  addUsage(tally, part.usage as Usage);
                into.enqueue(part);
              },
            }),
          ),
          ...rest,
        };
      },
    },
  });
}

const firstLine = (error: unknown) =>
  (error instanceof Error ? error.message : String(error))
    .split('\n')[0]!
    .slice(0, 200);

export function report<R>(
  recording: Recording<R> | undefined,
  model: string,
  startedAt: number,
  tally: Tally,
  outcome: AttemptOutcome,
  answer: Summary | null,
  error: unknown,
) {
  if (!recording?.record) return;
  try {
    recording.record({
      purpose: recording.purpose,
      model,
      definitionId: recording.definitionId ?? null,
      startedAt: new Date(startedAt),
      durationMs: Date.now() - startedAt,
      outcome,
      inputTokens: tally.input,
      outputTokens: tally.output,
      thinkingTokens: tally.thinking,
      requests: tally.requests + tally.retries,
      waitedMs: tally.waitedMs,
      asked: recording.asked,
      answer,
      error: error === null ? null : firstLine(error),
    });
  } catch {}
}
