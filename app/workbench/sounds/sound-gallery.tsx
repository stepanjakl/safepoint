'use client';

import { Button } from '@/components/ui/button';
import {
  playSound,
  SOUND_LEVEL_LABELS,
  SOUNDS,
  type SoundName,
} from '@/components/ui/sound';

const LEVELS = ['moments', 'all'] as const;

const names = Object.keys(SOUNDS) as SoundName[];

export function SoundGallery() {
  return (
    <div className="grid max-w-2xl gap-8">
      {LEVELS.map((level) => (
        <section key={level} className="grid gap-3">
          <h2 className="text-title font-semibold">
            {SOUND_LEVEL_LABELS[level]}
          </h2>
          <ul data-sound="own" className="grid gap-2">
            {names
              .filter((name) => SOUNDS[name].level === level)
              .map((name) => (
                <li key={name} className="flex items-center gap-4">
                  <Button
                    size="small"
                    className="w-24"
                    onPress={() => playSound(name, { force: true })}
                  >
                    {SOUNDS[name].label}
                  </Button>
                  <span className="text-dense text-muted">
                    {SOUNDS[name].use}
                  </span>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
