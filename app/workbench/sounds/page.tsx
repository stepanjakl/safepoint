import { SoundGallery } from './sound-gallery';
import { workbenchMetadata } from '../menu';

export const metadata = workbenchMetadata('/workbench/sounds');

export default function SoundsWorkbenchPage() {
  return (
    <main
      id="main"
      className="bg-canvas text-primary grid min-h-dvh content-start gap-8 p-6"
    >
      <header className="grid gap-2">
        <h1 className="text-display font-semibold">Sounds</h1>
        <p className="text-body text-muted max-w-prose">
          Every sound the app makes, built in the page from a few tones rather
          than recorded. Sounds are off until someone chooses a level in
          Settings. Key moments are decisions, finished or failed work and a run
          that waits for you; All adds a quiet mark to each control. Play here
          ignores the setting.
        </p>
      </header>
      <SoundGallery />
    </main>
  );
}
