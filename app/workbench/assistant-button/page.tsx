import { AssistantButtonOptions } from './assistant-button';
import { workbenchMetadata } from '../menu';

export const metadata = workbenchMetadata('/workbench/assistant-button');

export default function AssistantButtonWorkbenchPage() {
  return (
    <main
      id="main"
      className="bg-canvas text-primary grid min-h-dvh content-start gap-10 p-6"
    >
      <header className="grid gap-1">
        <h1 className="text-display font-semibold">Assistant button</h1>
        <p className="text-meta text-muted max-w-3xl">
          The notch button closed and open, in each candidate colour. Each
          sample is a real header notch; press one to toggle it, and hover to
          see its pointer state. Cyan is already the accent and iris already
          means awaiting review, so the hues here keep away from both.
        </p>
      </header>
      <AssistantButtonOptions />
    </main>
  );
}
