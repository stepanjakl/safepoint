import type { RunStatus, StepStatus } from '@/lib/shell/model';
import type { AdapterMode } from '@/lib/shell/system-links';
import type { GlyphName } from '@/components/ui/glyph';
import type { Tone } from '@/components/ui/status-label';

export const outcomeMarker: Record<
  'needs_attention' | 'held' | 'excluded',
  { glyph: GlyphName; tone: Tone }
> = {
  needs_attention: { glyph: 'triangle', tone: 'caution' },
  held: { glyph: 'square', tone: 'blocked' },
  excluded: { glyph: 'dash', tone: 'unavailable' },
};

export const stepMarker: Record<StepStatus, { glyph: GlyphName; tone: Tone }> =
  {
    complete: { glyph: 'check', tone: 'verified' },
    attention: { glyph: 'triangle', tone: 'caution' },
    blocked: { glyph: 'square', tone: 'blocked' },
    running: { glyph: 'dotted', tone: 'advisory' },
    pending: { glyph: 'minus', tone: 'unavailable' },
  };

export const runTone: Record<RunStatus, Tone> = {
  queued: 'unavailable',
  running: 'advisory',
  awaiting_review: 'caution',
  approved: 'verified',
  completed: 'verified',
  held: 'blocked',
  failed: 'blocked',
  superseded: 'unavailable',
  cancelled: 'unavailable',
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
