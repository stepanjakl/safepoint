export type AdapterMode = 'live_sandbox' | 'simulated' | 'preview_only';

export const MODE_LABELS: Record<AdapterMode, string> = {
  live_sandbox: 'Live sandbox',
  simulated: 'Simulated',
  preview_only: 'Preview only',
};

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
