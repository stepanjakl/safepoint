import type { MockLanguageModelV4 } from 'ai/test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { calculate } from '@/lib/engine/calculate';
import { capturedRead } from '@/lib/engine/captured.fixture';
import { fingerprintOf, hashOf } from '@/lib/engine/fingerprint';
import { always, answer } from '@/lib/engine/models.fixture';
import { inScratchStorage } from '@/lib/engine/scratch.fixture';
import { keepStandInRead } from '@/server/storage/reads.fixture';
import { TEXT } from '@/lib/engine/set.fixture';
import { BRUNCH_ORDERS_DEFINITIONS as owner } from '@/lib/processes/brunch-orders/process';
import { modelAttempts } from '@/server/db/schema';
import { listRevisions, putRevision } from '@/server/storage/rules/rulebooks';

import {
  accepted,
  caller,
  failure,
  keepAsCurrent,
  outdated,
} from '../run.fixture';
import { servePublicly, visitorCaller } from '../visitor.fixture';

const model = vi.hoisted(() => ({ current: null as unknown }));
vi.mock('@/server/storage/reads/run-reads', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@/server/storage/reads/run-reads')
  >()),
  keptRead: async (_reads: unknown, id: string) =>
    id === 'test'
      ? (await import('@/lib/engine/captured.fixture')).capturedRead()
      : null,
}));
vi.mock('@/server/jobs/cross-check', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/server/jobs/cross-check')>();
  return {
    ...actual,
    startCrossCheck: (
      ...[o, s, id, text, options]: Parameters<typeof actual.startCrossCheck>
    ) =>
      actual.startCrossCheck(o, s, id, text, {
        ...options,
        resolve: () => model.current as MockLanguageModelV4,
      }),
  };
});

const run = { text: TEXT, readId: 'test' };
const fingerprint = fingerprintOf(accepted);

type Asked = Parameters<ReturnType<typeof caller>['calculate']['get']>[0];

async function settled(input: Asked) {
  let got: Awaited<ReturnType<ReturnType<typeof caller>['calculate']['get']>>;
  await vi.waitFor(async () => {
    got = await caller().calculate.get(input);
    expect(got).toMatchObject({ progress: { running: false } });
  });
  return got!;
}

async function crossChecked(input: Asked) {
  const started = await caller().calculate.crossCheck(input);
  return started.kind === 'calculation' ? settled(input) : started;
}

function modelWorking() {
  const { calculations, rows } = calculate(owner, accepted, capturedRead());
  return always(
    answer({
      records: rows.map((row) => ({
        key: row.key,
        values: Object.fromEntries(
          calculations.map(({ id }) => [
            id,
            {
              value:
                row.key === 'AV-RR' && id === calculations[0]!.id
                  ? 0
                  : row.values[id]!.value,
              working: 'By hand.',
            },
          ]),
        ),
      })),
    }),
  );
}

describe('calculate router', () => {
  const { database: db } = inScratchStorage();
  beforeEach(async () => {
    await keepStandInRead(db(), 'test');
    vi.stubEnv('NODE_ENV', 'development');
    model.current = modelWorking();
    await keepAsCurrent(accepted);
  });
  afterEach(() => vi.unstubAllEnvs());

  it('works every value out for every record, on the rulebook now current', async () => {
    const got = await caller().calculate.get(run);
    expect(got).toMatchObject({
      kind: 'calculation',
      check: null,
      current: fingerprint,
      calculation: { fingerprint },
    });
    if (got.kind !== 'calculation') return;
    expect(got.calculation.rows).toHaveLength(11);
    expect(
      (await listRevisions(owner, TEXT)).revisions.map((r) => r.reason),
    ).toEqual(['used']);
  });

  describe('recording the rulebook used', () => {
    const reasons = async () =>
      (await listRevisions(owner, TEXT)).revisions.map((r) => r.reason);

    it('adds nothing for a pinned revision, kept when it was accepted', async () => {
      await putRevision(owner, accepted, { reason: 'accepted' });
      await caller().calculate.get({ ...run, rulebook: fingerprint });
      await crossChecked({ ...run, rulebook: fingerprint });
      expect(await reasons()).toEqual(['accepted']);
    });

    it('keeps the current rules as used when nothing is pinned', async () => {
      await crossChecked(run);
      expect(await reasons()).toEqual(['used']);
    });

    it('keeps the current rules as used when the pinned revision is not kept', async () => {
      await expect(
        caller().calculate.get({ ...run, rulebook: '0123456789ab' }),
      ).resolves.toMatchObject({ kind: 'calculation', current: fingerprint });
      expect(await reasons()).toEqual(['used']);
    });
  });

  it('keeps getting the rulebook a run pinned', async () => {
    await putRevision(owner, outdated, { reason: 'accepted' });
    const old = fingerprintOf(outdated);
    expect(await caller().calculate.get({ ...run, rulebook: old })).toEqual({
      kind: 'stale',
      rulebook: old,
      problems: [
        expect.objectContaining({
          problem: expect.stringMatching(/bool == string/),
        }),
      ],
      current: fingerprint,
    });
    await expect(
      caller().calculate.get({ ...run, rulebook: fingerprint }),
    ).resolves.toMatchObject({ kind: 'calculation' });
  });

  it('has the model cross-check, keeps what it found and gives it back', async () => {
    const checked = await crossChecked({ ...run, rulebook: fingerprint });
    if (checked.kind !== 'calculation') throw new Error('Expected a check.');
    expect(checked.progress).toMatchObject({
      running: false,
      error: null,
      step: 'Cross-checked 22 values.',
    });
    expect(checked.check).toMatchObject({ agreed: 21, total: 22 });
    expect(checked.check?.cells['AV-RR']).toMatchObject({
      expected_sales: { model: 0, agrees: false },
    });
    expect(await db().select().from(modelAttempts)).toEqual([
      expect.objectContaining({
        process: owner.id,
        purpose: 'cross-check',
        instructionsHash: hashOf(TEXT),
        readId: 'test',
        fingerprint,
        jobKind: 'cross-checks',
        jobKey: `test:${fingerprint}`,
        attempt: 1,
        outcome: 'answered',
        asked: expect.objectContaining({ values: 2 }),
        answer: { records: 11, agreed: 21, problems: 0 },
      }),
    ]);
    model.current = null;
    await expect(
      caller().calculate.get({ ...run, rulebook: fingerprint }),
    ).resolves.toMatchObject({ check: checked.check });
  });

  it('says a stale rulebook is stale before asking the model anything', async () => {
    await putRevision(owner, outdated, { reason: 'accepted' });
    model.current = null;
    await expect(
      caller().calculate.crossCheck({
        ...run,
        rulebook: fingerprintOf(outdated),
      }),
    ).resolves.toMatchObject({ kind: 'stale', current: fingerprint });
  });

  it('refuses an input that does not fit, before reaching storage', async () => {
    for (const refused of [
      caller().calculate.get({ ...run, text: '' }),
      caller().calculate.get({ ...run, readId: '../x' }),
      caller().calculate.get({ ...run, rulebook: 'not-a-rulebook' }),
      caller().calculate.get({ ...run, extra: 1 } as never),
      caller().calculate.crossCheck({ ...run, model: 'nope' as never }),
    ])
      expect((await failure(refused)).code).toBe('BAD_REQUEST');
  });

  it('says the read is gone, and that no rules are kept', async () => {
    expect(
      await failure(caller().calculate.get({ ...run, readId: 'gone' })),
    ).toMatchObject({
      code: 'NOT_FOUND',
      message: expect.stringMatching(/no longer kept on the server/),
    });
    expect(
      await failure(caller().calculate.get({ ...run, text: `${TEXT} More.` })),
    ).toEqual({
      code: 'BAD_GATEWAY',
      message: 'No rules are kept for these instructions.',
    });
  });

  it("keeps a failure while working as the cross-check's error, in its own words", async () => {
    model.current = always(answer({ records: [] }));
    expect(await crossChecked(run)).toMatchObject({
      check: null,
      progress: {
        running: false,
        error: expect.stringMatching(/not answered/),
      },
    });
  });

  it('gives back the request a public start spent on joining one already running', async () => {
    let answered!: () => void;
    const held = new Promise<void>((resolve) => (answered = resolve));
    const working = modelWorking();
    const doGenerate = working.doGenerate.bind(working);
    working.doGenerate = async (options) => {
      await held;
      return doGenerate(options);
    };
    model.current = working;
    servePublicly();
    vi.stubEnv('SAFEPOINT_DAILY_LIMITS', '{"model":{"visitor":2}}');
    const visitor = await visitorCaller('44444444-4444-4444-8444-444444444444');
    const ended = () =>
      vi.waitFor(async () =>
        expect(await visitor.calculate.get(run)).toMatchObject({
          progress: { running: false },
        }),
      );
    await visitor.calculate.crossCheck(run);
    await visitor.calculate.crossCheck(run);
    answered();
    await ended();
    await expect(visitor.calculate.crossCheck(run)).resolves.toMatchObject({
      kind: 'calculation',
    });
    await ended();
  });

  it('starts one cross-check at a time for a read and rulebook', async () => {
    let answered!: () => void;
    const held = new Promise<void>((resolve) => (answered = resolve));
    const working = modelWorking();
    const doGenerate = working.doGenerate.bind(working);
    working.doGenerate = async (options) => {
      await held;
      return doGenerate(options);
    };
    model.current = working;
    const first = await caller().calculate.crossCheck(run);
    const second = await caller().calculate.crossCheck(run);
    expect(first).toMatchObject({ progress: { running: true } });
    expect(second).toMatchObject({ progress: { running: true } });
    answered();
    await settled(run);
    expect(
      (await db().select().from(modelAttempts)).map((a) => a.purpose),
    ).toEqual(['cross-check']);
  });
});
