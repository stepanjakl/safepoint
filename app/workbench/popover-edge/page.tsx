import { PopoverEdge } from './popover-edge';
import { workbenchMetadata } from '../menu';

export const metadata = workbenchMetadata('/workbench/popover-edge');

export default function PopoverEdgeWorkbenchPage() {
  return (
    <main
      id="main"
      className="bg-canvas text-primary grid min-h-dvh content-start gap-10 p-6"
    >
      <header className="grid gap-1">
        <h1 className="text-display font-semibold">Popover edge</h1>
        <p className="text-meta text-muted max-w-3xl">
          The popover and tooltip as they ship, beside an outer line with and
          without the inner highlight, and the chosen pair of those by theme.
          The popover sits on the plain surface, the tooltip over text.
        </p>
      </header>
      <PopoverEdge />
    </main>
  );
}
