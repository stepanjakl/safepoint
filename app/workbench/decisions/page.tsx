import { DecisionTransitions } from './transitions';
import { workbenchMetadata } from '../menu';

export const metadata = workbenchMetadata('/workbench/decisions');

export default function DecisionWorkbenchPage() {
  return (
    <main
      id="main"
      className="bg-canvas text-primary grid min-h-dvh content-start gap-8 p-6"
    >
      <header className="grid gap-2">
        <h1 className="text-display font-semibold">Decision transitions</h1>
        <p className="text-body text-muted max-w-prose">
          Try each action. The pressed control stays in place while its label
          morphs and its face settles into a status pill. Reset to compare them.
        </p>
      </header>
      <DecisionTransitions />
    </main>
  );
}
