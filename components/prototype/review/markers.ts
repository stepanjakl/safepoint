import type { RunStatus, StepStatus } from '@/lib/shell/model';
import type { Disposition } from '@/lib/prototype/review/plan-contract';
import type { ReviewOutcome } from '@/lib/prototype/promotion-release';
import type {
  AdapterMode,
  PresentedGate,
} from '@/lib/prototype/review-presentation';
import type { GlyphName } from '@/components/ui/glyph';
import type { Tone } from '@/components/ui/status-label';

export const outcomeMarker: Record<
  ReviewOutcome,
  { glyph: GlyphName; tone: Tone }
> = {
  ready: { glyph: 'circle', tone: 'verified' },
  needs_attention: { glyph: 'triangle', tone: 'decision' },
  held: { glyph: 'square', tone: 'blocked' },
  unverifiable: { glyph: 'struck', tone: 'unavailable' },
  excluded: { glyph: 'dash', tone: 'unavailable' },
};

export const stepMarker: Record<StepStatus, { glyph: GlyphName; tone: Tone }> =
  {
    complete: { glyph: 'check', tone: 'verified' },
    attention: { glyph: 'triangle', tone: 'decision' },
    blocked: { glyph: 'square', tone: 'blocked' },
    running: { glyph: 'dotted', tone: 'advisory' },
    pending: { glyph: 'minus', tone: 'unavailable' },
  };

export const dispositionGlyph: Record<Disposition, GlyphName> = {
  blocked: 'square',
  needs_decision: 'triangle',
  deferred: 'dash',
  will_apply: 'circle',
};

export const runTone: Record<RunStatus, Tone> = {
  queued: 'unavailable',
  running: 'advisory',
  awaiting_review: 'decision',
  approved: 'verified',
  completed: 'verified',
  held: 'blocked',
  failed: 'blocked',
  superseded: 'unavailable',
  cancelled: 'unavailable',
};

export const eligibilityMarker: Record<
  'eligible' | 'blocked',
  { glyph: GlyphName; tone: Tone }
> = {
  eligible: { glyph: 'check', tone: 'verified' },
  blocked: { glyph: 'cross', tone: 'blocked' },
};

export const gateMarker: Record<
  PresentedGate['result'],
  { glyph: GlyphName; tone: Tone }
> = {
  passed: { glyph: 'check', tone: 'verified' },
  failed: { glyph: 'cross', tone: 'blocked' },
  not_checked: { glyph: 'minus', tone: 'unavailable' },
  evidence_unavailable: { glyph: 'struck', tone: 'unavailable' },
  not_applicable: { glyph: 'dash', tone: 'unavailable' },
};

export const modeMarker: Record<AdapterMode, { glyph: GlyphName; tone: Tone }> =
  {
    live_sandbox: { glyph: 'circle', tone: 'live' },
    simulated: { glyph: 'diamond', tone: 'simulated' },
    preview_only: { glyph: 'dotted', tone: 'preview' },
  };

export const toneVar: Record<Tone, string> = {
  neutral: 'var(--sp-rule-strong)',
  advisory: 'var(--sp-state-advisory)',
  verified: 'var(--sp-state-verified)',
  decision: 'var(--sp-state-decision)',
  caution: 'var(--sp-state-caution)',
  blocked: 'var(--sp-state-blocked)',
  unavailable: 'var(--sp-state-unavailable)',
  live: 'var(--sp-mode-live)',
  simulated: 'var(--sp-mode-simulated)',
  preview: 'var(--sp-mode-preview)',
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
