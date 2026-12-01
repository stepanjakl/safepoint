import type { Disposition } from '@/lib/prototype/review/plan-contract';
import type { GlyphName } from '@/components/ui/glyph';
import type { Tone } from '@/components/ui/status-label';

export const dispositionGlyph: Record<Disposition, GlyphName> = {
  blocked: 'square',
  needs_decision: 'triangle',
  deferred: 'dash',
  will_apply: 'circle',
};

export const toneText: Record<Tone, string> = {
  neutral: 'text-primary',
  advisory: 'text-state-advisory',
  verified: 'text-state-verified',
  decision: 'text-state-decision',
  caution: 'text-state-caution',
  blocked: 'text-state-blocked',
  unavailable: 'text-state-unavailable',
  live: 'text-mode-live',
  simulated: 'text-mode-simulated',
  preview: 'text-mode-preview',
};
