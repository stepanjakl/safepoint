import { ButtonRounding } from './button-rounding';
import { workbenchMetadata } from '../menu';

export const metadata = workbenchMetadata('/workbench/button-rounding');

export default function ButtonRoundingWorkbenchPage() {
  return (
    <main
      id="main"
      className="bg-canvas text-primary grid min-h-dvh content-start gap-10 p-6"
    >
      <header className="grid gap-1">
        <h1 className="text-display font-semibold">Button rounding</h1>
        <p className="text-meta text-muted max-w-3xl">
          Text buttons with corners, so fully round is left to tabs and
          statuses. Each option applies to every text button at its existing
          size; the buttons and tabs are live.
        </p>
      </header>
      <ButtonRounding />
    </main>
  );
}
