import { ShellPageTransitionProvider } from '@/components/app-shell/shell-page-transition';
import { brunchOrdersProcess } from '@/lib/processes/brunch-orders/process';
import { SHEET_INPUTS } from '@/lib/processes/brunch-orders/data';

import { ControlsGallery } from '../controls-gallery';
import { workbenchMetadata } from '../menu';

export const metadata = workbenchMetadata('/workbench/controls');

export default function ControlsWorkbenchPage() {
  return (
    <main
      id="main"
      className="bg-canvas text-primary grid min-h-dvh content-start gap-10 p-6"
    >
      <header className="grid gap-1">
        <h1 className="text-display font-semibold">Control states</h1>
        <p className="text-meta text-muted max-w-3xl">
          The real components, each state pinned.
        </p>
      </header>
      <ShellPageTransitionProvider processPaths={[]}>
        <ControlsGallery process={brunchOrdersProcess} inputs={SHEET_INPUTS} />
      </ShellPageTransitionProvider>
    </main>
  );
}
