import type { ReviewLine, ReviewedReplay } from '../promotion-release';
import {
  presentReview,
  type LineDetail,
  type ReviewPresentation,
} from '../review-presentation';
import {
  labelledDeltaSchema,
  releasePlanSchema,
  type Disposition,
  type Effect,
  type LabelledDelta,
  type Reason,
} from './plan-contract';

function dispositionFor(detail: LineDetail): Disposition {
  if (
    detail.policy.eligibility === 'blocked' ||
    ['held', 'excluded', 'unverifiable'].includes(detail.outcome)
  )
    return 'blocked';
  return detail.outcome === 'needs_attention' ? 'needs_decision' : 'will_apply';
}

function promotionDeltas(
  line: ReviewLine,
  detail: LineDetail,
): LabelledDelta[] {
  const proposed = line.agentAssessment.proposed;
  if (!proposed) return [];

  const { catalogue } = line;
  const before =
    catalogue.currentPromotionalSellingPricePence ??
    catalogue.regularSellingPricePence;
  const changePercent =
    ((proposed.promotionalSellingPricePence -
      catalogue.regularSellingPricePence) /
      catalogue.regularSellingPricePence) *
    100;

  const deltas: LabelledDelta[] = [
    {
      label: 'Promotional price',
      kind: 'scalar',
      before,
      after: proposed.promotionalSellingPricePence,
      display: { prefix: '£', scale: 100, precision: 2 },
      derived: `${changePercent >= 0 ? '+' : '−'}${Math.abs(changePercent).toFixed(1)}% vs regular`,
      derivedDirection:
        changePercent > 0 ? 'up' : changePercent < 0 ? 'down' : 'none',
    },
  ];

  deltas.push({
    label: 'Final top-up',
    kind: 'scalar',
    before: null,
    after: proposed.recommendedTopUpQuantityUnits,
    display: { suffix: ' units' },
  });

  const window = (detail.values ?? []).find(
    (row) => row.label === 'Promotion window',
  );
  if (window) {
    deltas.push({
      label: 'Promotion window',
      kind: 'categorical',
      before: window.current,
      after: window.proposed,
    });
  }

  return deltas.map((delta) => labelledDeltaSchema.parse(delta));
}

function reasonFor(line: ReviewLine, detail: LineDetail): Reason | null {
  const code = line.policyEvaluation.findings[0]?.code;
  const title = detail.policy.findings[0]?.title;
  if (!code || !title) return null;
  return { key: code, label: title };
}

function effectFor(line: ReviewLine, detail: LineDetail): Effect {
  return {
    id: detail.sku,
    subject: detail.name,
    subtitle: `${detail.unit} · ${detail.categoryLabel}`,
    deltas: promotionDeltas(line, detail),
    reasonKey: reasonFor(line, detail)?.key ?? null,
    findingIds: detail.policy.findings.map((finding) => finding.id),
    evidenceIds: detail.policy.findings.flatMap((finding) =>
      finding.evidence.map((ref) => ref.id),
    ),
    disposition: dispositionFor(detail),
  };
}

export function presentPromotionPlan(replay: ReviewedReplay) {
  const presentation: ReviewPresentation = presentReview(replay);
  const reasons = new Map<string, Reason>();
  const effects = replay.lines.map((line) => {
    const detail = presentation.details[line.sku];
    const reason = reasonFor(line, detail);
    if (reason && !reasons.has(reason.key)) reasons.set(reason.key, reason);
    return effectFor(line, detail);
  });

  return releasePlanSchema.parse({
    id: 'promotion-release',
    revision: presentation.batch.fixtureVersion,
    title: presentation.batch.title,
    source: 'Promotion release · replay',
    context: `Supplier top-up cutoff ${presentation.batch.topUpCutoffLabel} · Labels ${presentation.batch.labelDeadlineLabel} · Europe/London`,
    evaluatedAt: presentation.batch.reviewedAtLabel,
    mode: 'replay',
    noun: { one: 'item', other: 'items' },
    reviewLabel: 'Review release',
    reasons: [...reasons.values()],
    effects,
    status: { kind: 'preview' },
  });
}
