import { sampleDraft } from '../draft-progress/sample';
import { brunchDirectScript } from './brunch-direct';
import { RunWorkbench } from './run-player';
import { workbenchMetadata } from '../menu';

export const metadata = workbenchMetadata('/workbench/run');

export default function RunWorkbenchPage() {
  return (
    <main
      id="main"
      className="bg-canvas text-primary grid min-h-dvh content-start gap-10 p-6"
    >
      <header className="grid gap-1">
        <h1 className="text-display font-semibold">Run lifecycle</h1>
        <p className="text-meta text-muted max-w-3xl">
          A Brunch orders run at each stage. Only the steps that have started
          are drawn, and only the latest, a running or a stopped step is open.{' '}
          <a className="underline underline-offset-4" href="#thread-progress">
            A draft on the step
          </a>{' '}
          ·{' '}
          <a className="underline underline-offset-4" href="#player">
            Player
          </a>
        </p>
      </header>
      <RunWorkbench draft={sampleDraft()} brunch={brunchDirectScript()} />
    </main>
  );
}
