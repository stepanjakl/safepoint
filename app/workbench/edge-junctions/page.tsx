import { JunctionPane } from './junction-pane';

export default function EdgeJunctionsPage() {
  return (
    <main id="main" className="bg-canvas min-h-dvh">
      <h1 className="sr-only">Edge junctions</h1>
      <div className="edge-junctions" aria-hidden="true">
        <JunctionPane name="band-under-turn" endHead />
        <JunctionPane name="no-band" endHead={false} />
      </div>
    </main>
  );
}
