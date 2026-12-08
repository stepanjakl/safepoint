'use client';

import { MORPH_WORDS_MS, MorphingText } from '@/components/ui/morphing-text';
import { Reveal } from '@/components/ui/reveal';

const GAP = {
  3: { gap: 'pt-3', pull: '-mt-3' },
  4: { gap: 'pt-4', pull: '-mt-4' },
} as const;

export function StatusLine({
  text,
  shown = text !== '',
  gap = 4,
  className = 'text-dense text-muted',
}: {
  text: string;
  shown?: boolean;
  gap?: keyof typeof GAP;
  className?: string;
}) {
  return (
    <>
      <p role="status" className="sr-only">
        {text}
      </p>
      <Reveal
        show={shown && text !== ''}
        gap={GAP[gap].gap}
        className={GAP[gap].pull}
      >
        <p aria-hidden="true" className={className}>
          <MorphingText text={text} duration={MORPH_WORDS_MS} />
        </p>
      </Reveal>
    </>
  );
}
