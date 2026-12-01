import type { ProcessSummary } from '@/lib/shell/model';

export const promotionProcess: ProcessSummary = {
  id: 'promotion-release',
  name: 'Promotion release',
  evaluation: 'rules',
  schedule: {
    enabled: true,
    cadence: 'weekly',
    day: 'Thursday',
    time: '09:00',
    timezone: 'Europe/London',
  },
  outputs: [
    {
      id: 'pricebook',
      label: 'Pricebook',
      api: 'Google Sheets API · promotion pricebook',
      undo: 'Restores automatically if the row has not changed again.',
      icon: 'pricebook',
      direction: 'output',
      mode: 'live_sandbox',
    },
    {
      id: 'storefront',
      label: 'Storefront',
      api: 'Storefront sandbox API',
      undo: 'Restores automatically before a later promotion replaces it.',
      icon: 'storefront',
      direction: 'output',
      mode: 'live_sandbox',
    },
    {
      id: 'labels',
      label: 'Label queue',
      api: 'Google Sheets API · label queue',
      undo: 'Can be removed until label production begins at 06:00.',
      icon: 'labels',
      direction: 'output',
      mode: 'live_sandbox',
    },
    {
      id: 'portal',
      label: 'Supplier portal',
      api: 'Supplier order API',
      undo: 'Simulation only. No external change would need recovery.',
      icon: 'portal',
      direction: 'output',
      mode: 'simulated',
    },
  ],
  instructions: {
    version: 'v4',
    updatedAt: 'Updated 24 Aug 2026',
    author: 'Maya, Promotion operations',
    note: 'The 21 Aug run priced two lines on week-old supply data and reported nothing blocked. Stale or unavailable evidence now holds a line instead of pricing it, and unverified supplier funding no longer props up a margin.',
    promptedBy: 'Run of Thu 21 Aug · 26 items · 2 lines priced on stale supply',
    changes: [
      "Top-up quantities never exceed the supplier's confirmed allocation.",
      'A candidate whose evidence is unavailable or older than the policy window is held, not priced.',
      'A held line names the evidence that was missing or stale.',
      'Unverified supplier funding no longer counts towards the margin.',
    ],
    text: `Evaluate every shortlisted candidate against the recorded promotion brief and the current pricebook. Treat the brief as the source of truth for which candidates are in scope, and the pricebook for regular prices and cost.

Propose a promotional price, a top-up quantity and a promotion window for each candidate that clears policy. Round top-up quantities to the supplier's order multiple, and never above the supplier's confirmed allocation.

Hold any candidate whose projected margin falls below the floor, and any candidate whose supporting evidence is unavailable or older than the policy window. Say which evidence was missing or stale, so a reviewer can chase it rather than rediscover it.

Where supplier funding is unverified, price as if it were not offered and note the difference.

Never apply a change. Produce a release plan for a person to review.`,
    previous: [
      {
        version: 'v2',
        updatedAt: 'Updated 27 Jul 2026',
        author: 'Maya, Promotion operations',
        note: 'Replaces the spreadsheet checklist the team worked through by hand before each weekly release, so the agent does the first pass and a person reviews it.',
        promptedBy: null,
        changes: [
          'Candidates are evaluated against the current pricebook.',
          'Every candidate that clears policy gets a price, a top-up and a promotion window.',
          'Candidates below the margin floor are held.',
          'Nothing is applied: the output is a plan for a person to review.',
        ],
        text: `Evaluate every shortlisted candidate against the current pricebook.

Propose a promotional price, a top-up quantity and a promotion window for each candidate that clears policy.

Hold any candidate whose projected margin falls below the floor.

Never apply a change. Produce a release plan for a person to review.`,
      },
      {
        version: 'v3',
        updatedAt: 'Updated 10 Aug 2026',
        author: 'Maya, Promotion operations',
        note: 'The 7 Aug run priced two candidates that had already been withdrawn from the brief, and proposed top-ups in single units the supplier could not accept.',
        promptedBy: 'Run of Thu 7 Aug · 25 items · 2 withdrawn lines priced',
        changes: [
          'Candidates in scope come from the recorded promotion brief, not from the shortlist alone.',
          'Regular price and cost are read from the pricebook, never from the brief.',
          "Top-up quantities round to the supplier's order multiple.",
        ],
        text: `Evaluate every shortlisted candidate against the recorded promotion brief and the current pricebook. Treat the brief as the source of truth for which candidates are in scope, and the pricebook for regular prices and cost.

Propose a promotional price, a top-up quantity and a promotion window for each candidate that clears policy. Round top-up quantities to the supplier's order multiple.

Hold any candidate whose projected margin falls below the floor.

Never apply a change. Produce a release plan for a person to review.`,
      },
    ],
  },
  analysis: {
    summary:
      'Read the shortlist against the current pricebook and the recorded brief, then priced every candidate that clears policy. Four candidates could not be priced at all, and seven need a decision that is not mine to make.',
    observations: [
      'Demand forecast and supply position agree on 21 of 27 candidates.',
      'Supplier funding covers the margin shortfall on 3 candidates; the rest fall back to the floor.',
      'Two evidence packs were older than the policy window, so their candidates are held rather than priced.',
    ],
  },
  rulebookRevisions: [
    {
      revision: 'R1',
      updatedAt: 'Updated 4 Aug 2026',
      note: 'First rulebook: margin floor, withdrawn lines and order multiples.',
    },
    {
      revision: 'R2',
      updatedAt: 'Updated 18 Aug 2026',
      note: 'Top-up quantities convert case sizes before rounding.',
    },
    {
      revision: 'R3',
      updatedAt: 'Updated 25 Aug 2026',
      note: 'Supplier funding is applied before the margin floor.',
    },
    {
      revision: 'R4',
      updatedAt: 'Updated 2 Sep 2026',
      note: 'Evidence older than the policy window is held, not priced.',
    },
  ],
  itemNoun: 'item',
  runs: [
    {
      id: 'run-104',
      startedAt: '2026-09-04T09:00:00+01:00',
      status: 'awaiting_review',
      trigger: 'schedule',
      counts: { items: 27, blocked: 4, needsDecision: 7 },
      duration: '2m 14s',
      instructionsVersion: 'v4',
      rulebookRevision: 'R4',
      current: true,
    },
    {
      id: 'run-103',
      startedAt: '2026-08-28T09:00:00+01:00',
      status: 'completed',
      trigger: 'schedule',
      counts: { items: 26 },
      duration: '1m 58s',
      decidedBy: 'Maya',
      instructionsVersion: 'v4',
      rulebookRevision: 'R3',
    },
    {
      id: 'run-102',
      startedAt: '2026-08-21T09:00:00+01:00',
      status: 'superseded',
      trigger: 'schedule',
      counts: { items: 26, needsDecision: 2 },
      duration: '2m 02s',
      instructionsVersion: 'v3',
      rulebookRevision: 'R2',
    },
    {
      id: 'run-101',
      startedAt: '2026-08-14T09:00:00+01:00',
      status: 'completed',
      trigger: 'manual',
      counts: { items: 24 },
      duration: '1m 47s',
      decidedBy: 'Maya',
      instructionsVersion: 'v3',
      rulebookRevision: 'R1',
    },
    {
      id: 'run-100',
      startedAt: '2026-08-07T09:00:00+01:00',
      status: 'completed',
      trigger: 'schedule',
      counts: { items: 25 },
      duration: '1m 41s',
      decidedBy: 'Maya',
      instructionsVersion: 'v2',
      rulebookRevision: 'R1',
    },
  ],
};
