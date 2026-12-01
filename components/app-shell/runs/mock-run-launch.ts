export const NEW_MOCK_RUN = 'new-mock';
const LAUNCH_EVENT = 'safepoint:mock-run-launch';

export function mockRunHref(href: string) {
  return `${href}?run=${NEW_MOCK_RUN}`;
}

export function requestMockRunHere(processId: string) {
  window.dispatchEvent(new CustomEvent(LAUNCH_EVENT, { detail: processId }));
}

export function subscribeMockRunLaunch(processId: string, start: () => void) {
  const launch = (event: Event) => {
    if ((event as CustomEvent<string>).detail === processId) start();
  };
  window.addEventListener(LAUNCH_EVENT, launch);
  return () => window.removeEventListener(LAUNCH_EVENT, launch);
}
