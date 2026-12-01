'use client';

import { useEffect } from 'react';
import {
  WORKING_FRAMES as FRAMES,
  WORKING_FRAME_MS as FRAME_MS,
  WORKING_RESTING as RESTING,
} from '@/components/ui/working-mark';
import { useRunShown } from './run-readiness';
import { prefersReducedMotion } from '@/lib/ui/motion';

export function useWorkingFavicon(working: boolean) {
  const active = useRunShown() && working;
  useEffect(() => {
    if (!active || prefersReducedMotion()) return;
    const link = document.querySelector<HTMLLinkElement>('link[rel~="icon"]');
    if (!link) return;
    const original = link.href;
    let timer = 0;
    let stopped = false;
    void fetch(original)
      .then((response) => response.text())
      .then((svg) => {
        if (stopped) return;
        const petals = svg.match(/<path\b[\s\S]*?\/>/g);
        if (!petals || petals.length !== 3) return;
        const head = svg.slice(0, svg.indexOf(petals[0]!));
        const tail = svg.slice(svg.lastIndexOf(petals[2]!) + petals[2]!.length);
        let frame = 0;
        const draw = () => {
          const lit = FRAMES[frame % FRAMES.length]!;
          frame += 1;
          const body = petals
            .map((petal, index) =>
              petal.replace(
                '<path',
                `<path fill-opacity="${lit[index] ? 1 : RESTING}"`,
              ),
            )
            .join('');
          link.href = `data:image/svg+xml,${encodeURIComponent(head + body + tail)}`;
        };
        draw();
        timer = window.setInterval(draw, FRAME_MS);
      })
      .catch(() => {});
    return () => {
      stopped = true;
      clearInterval(timer);
      link.href = original;
    };
  }, [active]);
}
