import { PopoverHalo } from './popover-halo';
import { workbenchMetadata } from '../menu';

export const metadata = workbenchMetadata('/workbench/popover-halo');

export default function PopoverHaloWorkbenchPage() {
  return (
    <main
      id="main"
      className="bg-canvas text-primary grid min-h-dvh content-start gap-10 p-6"
    >
      <header className="grid gap-1">
        <h1 className="text-display font-semibold">Popover halo</h1>
        <p className="text-meta text-muted max-w-3xl">
          A blur around the popover instead of a shadow. Each sample straddles
          text and an empty surface, because a blur only shows where there is
          something behind it. The live popovers below open the real way.
        </p>
      </header>
      <PopoverHalo />
    </main>
  );
}
