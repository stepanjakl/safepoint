import type { Tone } from '@/components/ui/pill';
import type { Verdict } from '@/lib/engine/types';

export const VERDICT: Record<Verdict, { tone: Tone; label: string }> = {
  ready: { tone: 'ready', label: 'Ready' },
  decide: { tone: 'decision', label: 'Decide' },
  blocked: { tone: 'blocked', label: 'Blocked' },
  unchecked: { tone: 'neutral', label: 'Not checked' },
};

export const needsPerson = (verdict: Verdict) =>
  verdict === 'decide' || verdict === 'blocked';
