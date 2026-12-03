import { ProcessIcons } from './process-icons';
import { workbenchMetadata } from '../menu';

export const metadata = workbenchMetadata('/workbench/process-icons');

export default function ProcessIconsWorkbenchPage() {
  return (
    <main
      id="main"
      className="bg-canvas text-primary grid min-h-dvh content-start gap-10 p-6"
    >
      <header className="grid gap-1">
        <h1 className="text-display font-semibold">Process icons</h1>
        <p className="text-meta text-muted max-w-3xl">
          One pair per option, in the row&rsquo;s leading rail cell at the
          menu&rsquo;s icon size: the first row is checked by rules, the second
          the model&rsquo;s judgement, both named alike. Outline at rest, filled
          as the current row.
        </p>
      </header>
      <ProcessIcons />
    </main>
  );
}
