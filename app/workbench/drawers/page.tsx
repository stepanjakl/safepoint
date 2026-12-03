import { DrawerWorkbench } from './workbench';
import { workbenchMetadata } from '../menu';

export const metadata = workbenchMetadata('/workbench/drawers');

export default function DrawersWorkbenchPage() {
  return (
    <main
      id="main"
      className="bg-canvas text-primary grid min-h-dvh content-start gap-10 p-6"
    >
      <header className="grid gap-1">
        <h1 className="text-display font-semibold">Drawers</h1>
        <p className="text-meta text-muted max-w-3xl">
          The shared drawer components, with configurations side by side and a
          live overlay.
        </p>
      </header>
      <DrawerWorkbench />
    </main>
  );
}
