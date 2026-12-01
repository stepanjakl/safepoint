import type { Disposition } from '@/lib/prototype/review/plan-contract';
import type { GlyphName } from '@/components/ui/glyph';

export { toneText } from '@/components/app-shell/markers';

export const dispositionGlyph: Record<Disposition, GlyphName> = {
  blocked: 'square',
  needs_decision: 'triangle',
  deferred: 'dash',
  will_apply: 'circle',
};
