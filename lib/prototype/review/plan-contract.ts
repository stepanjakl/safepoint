import { z } from 'zod';

export const DISPOSITIONS = [
  'blocked',
  'needs_decision',
  'deferred',
  'will_apply',
] as const;

export const dispositionSchema = z.enum(DISPOSITIONS);
export type Disposition = (typeof DISPOSITIONS)[number];

export const DISPOSITION_LABELS: Record<Disposition, string> = {
  blocked: 'Blocked',
  needs_decision: 'Awaiting a decision',
  deferred: 'Deferred',
  will_apply: 'Will apply',
};

export function severityRank(disposition: Disposition): number {
  return DISPOSITIONS.indexOf(disposition);
}

const displayHintSchema = z.strictObject({
  prefix: z.string().optional(),
  suffix: z.string().optional(),
  scale: z.number().positive().optional(),
  precision: z.number().int().min(0).max(6).optional(),
});

export type DisplayHint = z.infer<typeof displayHintSchema>;

const scalarDeltaSchema = z.strictObject({
  kind: z.literal('scalar'),
  before: z.number().nullable(),
  after: z.number(),
  display: displayHintSchema.optional(),
  derived: z.string().optional(),
  derivedDirection: z.enum(['up', 'down', 'none']).optional(),
});

const categoricalDeltaSchema = z.strictObject({
  kind: z.literal('categorical'),
  before: z.string().nullable(),
  after: z.string(),
});

const createDeltaSchema = z.strictObject({
  kind: z.literal('create'),
  after: z.string(),
});

const destroyDeltaSchema = z.strictObject({
  kind: z.literal('destroy'),
  before: z.string(),
});

const setDeltaSchema = z.strictObject({
  kind: z.literal('set'),
  added: z.array(z.string()),
  removed: z.array(z.string()),
});

const opaqueDeltaSchema = z.strictObject({
  kind: z.literal('opaque'),
  summary: z.string().min(1),
});

const DELTA_KINDS: ReadonlySet<string> = new Set([
  'scalar',
  'categorical',
  'create',
  'destroy',
  'set',
  'opaque',
]);

function describeUnknownDelta(kind: string, value: object): string {
  const supplied = (value as { summary?: unknown }).summary;
  return typeof supplied === 'string' && supplied.length > 0
    ? supplied
    : `Unsupported change type "${kind}"`;
}

function coerceUnknownKind(value: unknown): unknown {
  if (typeof value !== 'object' || value === null) return value;
  const kind = (value as { kind?: unknown }).kind;
  if (typeof kind !== 'string' || DELTA_KINDS.has(kind)) return value;
  const label = (value as { label?: unknown }).label;
  return {
    ...(typeof label === 'string' ? { label } : {}),
    kind: 'opaque',
    summary: describeUnknownDelta(kind, value),
  };
}

const labelShape = { label: z.string().min(1) };

export const deltaSchema = z.preprocess(
  coerceUnknownKind,
  z.discriminatedUnion('kind', [
    scalarDeltaSchema,
    categoricalDeltaSchema,
    createDeltaSchema,
    destroyDeltaSchema,
    setDeltaSchema,
    opaqueDeltaSchema,
  ]),
);

export const labelledDeltaSchema = z.preprocess(
  coerceUnknownKind,
  z.discriminatedUnion('kind', [
    scalarDeltaSchema.extend(labelShape),
    categoricalDeltaSchema.extend(labelShape),
    createDeltaSchema.extend(labelShape),
    destroyDeltaSchema.extend(labelShape),
    setDeltaSchema.extend(labelShape),
    opaqueDeltaSchema.extend(labelShape),
  ]),
);

export type Delta = z.infer<typeof deltaSchema>;
export type LabelledDelta = z.infer<typeof labelledDeltaSchema>;

export const effectSchema = z.strictObject({
  id: z.string().min(1),
  subject: z.string().min(1),
  subtitle: z.string(),
  deltas: z.array(labelledDeltaSchema),
  reasonKey: z.string().min(1).nullable(),
  findingIds: z.array(z.string()),
  evidenceIds: z.array(z.string()),
  disposition: dispositionSchema,
  requiresApproval: z.boolean().optional(),
});

export type Effect = z.infer<typeof effectSchema>;

export const reasonSchema = z.strictObject({
  key: z.string().min(1),
  label: z.string().min(1),
});

export type Reason = z.infer<typeof reasonSchema>;

export const planStatusSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('preview') }),
  z.strictObject({
    kind: z.literal('applied'),
    at: z.string().min(1),
    appliedIds: z.array(z.string()),
    undoAvailableUntil: z.string().nullable(),
  }),
  z.strictObject({
    kind: z.literal('partially_applied'),
    at: z.string().min(1),
    appliedIds: z.array(z.string()),
    failures: z
      .array(
        z.strictObject({
          effectId: z.string().min(1),
          reason: z.string().min(1),
        }),
      )
      .min(1),
  }),
  z.strictObject({
    kind: z.literal('stale'),
    changedEffectIds: z.array(z.string()).min(1),
  }),
  z.strictObject({
    kind: z.literal('incomplete'),
    step: z.number().int().min(0),
    of: z.number().int().min(1),
  }),
]);

export type PlanStatus = z.infer<typeof planStatusSchema>;

export const nounSchema = z.strictObject({
  one: z.string().min(1),
  other: z.string().min(1),
});

export type Noun = z.infer<typeof nounSchema>;

export const releasePlanSchema = z
  .strictObject({
    id: z.string().min(1),
    revision: z.string().min(1),
    title: z.string().min(1),
    source: z.string().min(1),
    context: z.string(),
    evaluatedAt: z.string().min(1),
    mode: z.enum(['replay', 'live']),
    noun: nounSchema,
    reviewLabel: z.string().min(1),
    reasons: z.array(reasonSchema),
    effects: z.array(effectSchema),
    status: planStatusSchema,
  })
  .superRefine((plan, ctx) => {
    const ids = new Set(plan.effects.map((effect) => effect.id));
    if (ids.size !== plan.effects.length) {
      ctx.addIssue({ code: 'custom', message: 'Duplicate effect identifiers' });
    }
    const reasonKeys = new Set(plan.reasons.map((reason) => reason.key));
    if (reasonKeys.size !== plan.reasons.length) {
      ctx.addIssue({ code: 'custom', message: 'Duplicate reason keys' });
    }
    for (const effect of plan.effects) {
      if (effect.reasonKey !== null && !reasonKeys.has(effect.reasonKey)) {
        ctx.addIssue({
          code: 'custom',
          path: ['effects'],
          message: `Effect ${effect.id} references unknown reason ${effect.reasonKey}`,
        });
      }
    }
    const referenced =
      plan.status.kind === 'applied' || plan.status.kind === 'partially_applied'
        ? plan.status.appliedIds
        : plan.status.kind === 'stale'
          ? plan.status.changedEffectIds
          : [];
    if (new Set(referenced).size !== referenced.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['status'],
        message: 'Duplicate status effect identifiers',
      });
    }
    if (
      plan.status.kind === 'incomplete' &&
      plan.status.step > plan.status.of
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['status'],
        message: 'Evaluation step exceeds total steps',
      });
    }
    for (const id of referenced) {
      if (!ids.has(id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['status'],
          message: `Status references unknown effect ${id}`,
        });
      }
    }
    if (plan.status.kind === 'partially_applied') {
      const appliedIds = new Set(plan.status.appliedIds);
      const failedIds = new Set<string>();
      for (const failure of plan.status.failures) {
        if (
          failedIds.has(failure.effectId) ||
          appliedIds.has(failure.effectId)
        ) {
          ctx.addIssue({
            code: 'custom',
            path: ['status'],
            message: 'Each effect must have one execution outcome',
          });
        }
        failedIds.add(failure.effectId);
        if (!ids.has(failure.effectId)) {
          ctx.addIssue({
            code: 'custom',
            path: ['status'],
            message: `Failure references unknown effect ${failure.effectId}`,
          });
        }
      }
    }
  });

export type ReleasePlan = z.infer<typeof releasePlanSchema>;
