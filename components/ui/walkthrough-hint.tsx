'use client';

import { lazy, Suspense, useState, type ComponentProps } from 'react';

export { WalkthroughDismiss } from './walkthrough-dismiss';

const Body = lazy(() =>
  import('./walkthrough-hint-body').then((module) => ({
    default: module.WalkthroughHintBody,
  })),
);

export function WalkthroughHint(props: ComponentProps<typeof Body>) {
  const [opened, setOpened] = useState(props.isOpen);
  if (props.isOpen && !opened) setOpened(true);
  return opened ? (
    <Suspense fallback={null}>
      <Body {...props} />
    </Suspense>
  ) : null;
}
