import type {
  ReviewedReplay,
  ScenarioEvidencePack,
} from '../promotion-release';
import type { AdapterMode } from '../review-presentation';

export type IconKey =
  | 'brief'
  | 'catalogue'
  | 'shortlist'
  | 'forecast'
  | 'supply'
  | 'supplier'
  | 'channel'
  | 'note'
  | 'policy'
  | 'pricebook'
  | 'storefront'
  | 'labels'
  | 'portal'
  | 'queue'
  | 'identity'
  | 'billing'
  | 'sheet';

export type Freshness = {
  state: 'fresh' | 'stale' | 'unavailable';
  label: string;
};

export type SystemLink = {
  id: string;
  label: string;
  icon: IconKey;
  direction: 'input' | 'output';
  freshness?: Freshness;
  file?: string;
  records?: number;
  mode?: AdapterMode;
  api?: string;
  undo?: string;
  detail?: string;
};

export const PROMOTION_PACKS = [
  {
    key: 'promotionBrief',
    label: 'Campaign brief',
    icon: 'brief',
    file: 'promotion-brief.json',
  },
  {
    key: 'shortlistProvenance',
    label: 'Shortlist provenance',
    icon: 'shortlist',
    file: 'shortlist-provenance.json',
  },
  {
    key: 'cataloguePricebook',
    label: 'Catalogue and pricebook',
    icon: 'catalogue',
    file: 'catalogue-pricebook.json',
  },
  {
    key: 'demandEvidence',
    label: 'Demand forecast',
    icon: 'forecast',
    file: 'demand-evidence.json',
  },
  {
    key: 'supplyPosition',
    label: 'Supply position',
    icon: 'supply',
    file: 'supply-position.json',
  },
  {
    key: 'supplierTerms',
    label: 'Supplier terms',
    icon: 'supplier',
    file: 'supplier-terms.json',
  },
  {
    key: 'channelState',
    label: 'Channel state',
    icon: 'channel',
    file: 'channel-state.json',
  },
  {
    key: 'operationalNotes',
    label: 'Operational notes',
    icon: 'note',
    file: 'operational-notes.json',
  },
  {
    key: 'policyRules',
    label: 'Policy rules',
    icon: 'policy',
    file: 'policy-rules.json',
  },
] as const satisfies readonly {
  key: keyof ScenarioEvidencePack;
  label: string;
  icon: IconKey;
  file: string;
}[];

export type PromotionPack = (typeof PROMOTION_PACKS)[number];

export function inputIdFor(key: PromotionPack['key']): string {
  return `input-${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
}

export type EvidenceRecord = {
  evidenceId: string;
  sourceLabel: string;
  observedAt: string;
  kind?: string;
};

function evidenceRecords(
  scenario: ScenarioEvidencePack,
  key: PromotionPack['key'],
): EvidenceRecord[] {
  const value = scenario[key] as unknown as EvidenceRecord & {
    records?: EvidenceRecord[];
  };
  return Array.isArray(value.records) ? value.records : [value];
}

export function needsAttention(link: SystemLink): boolean {
  return link.freshness !== undefined && link.freshness.state !== 'fresh';
}

export function worstFreshness(
  links: SystemLink[],
): Exclude<Freshness['state'], 'fresh'> | null {
  const needing = links.filter(needsAttention);
  if (needing.length === 0) return null;
  return needing.some((link) => link.freshness?.state === 'unavailable')
    ? 'unavailable'
    : 'stale';
}

const ATTENTION_RANK: Record<Freshness['state'], number> = {
  unavailable: 0,
  stale: 1,
  fresh: 2,
};

export function byAttention(a: SystemLink, b: SystemLink): number {
  const rank = (link: SystemLink) =>
    link.freshness ? ATTENTION_RANK[link.freshness.state] : 2;
  return rank(a) - rank(b);
}

function ageLabel(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 60) return `${Math.max(minutes, 1)}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function presentPromotionInputs(replay: ReviewedReplay): SystemLink[] {
  const { scenario } = replay;
  const reviewAt = Date.parse(scenario.promotionBrief.campaign.reviewAt);
  const maxAgeMs = scenario.policyRules.maximumEvidenceAgeHours * 3_600_000;

  return PROMOTION_PACKS.map((pack) => {
    const records = evidenceRecords(scenario, pack.key);
    const link: SystemLink = {
      id: inputIdFor(pack.key),
      label: pack.label,
      icon: pack.icon,
      direction: 'input',
      file: pack.file,
      records: records.length,
    };
    if (pack.key === 'policyRules') {
      link.detail = `Version ${scenario.policyRules.policyVersion}`;
      return link;
    }
    const oldest = records
      .map((record) => record.observedAt)
      .reduce((a, b) => (b < a ? b : a));
    const unavailable = records.filter(
      (record) => record.kind === 'unavailable',
    ).length;
    const age = reviewAt - Date.parse(oldest);
    link.freshness =
      unavailable > 0
        ? {
            state: 'unavailable',
            label: `${unavailable} of ${records.length} records unavailable`,
          }
        : age > maxAgeMs
          ? { state: 'stale', label: `Observed ${ageLabel(age)}` }
          : { state: 'fresh', label: `Observed ${ageLabel(age)}` };
    return link;
  });
}
