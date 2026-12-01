import { AgentationToolbar } from './agentation-toolbar';
import { DesignControls } from './design-controls';
import { StyleInspector } from './style-inspector';

export function DevTools() {
  return (
    <>
      <DesignControls />
      <StyleInspector />
      <AgentationToolbar />
    </>
  );
}
