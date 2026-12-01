'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';

export type PinnedState = 'hovered' | 'focus-visible' | 'pressed';

export function Pin({
  state,
  selector,
  children,
}: {
  state?: PinnedState;
  selector?: string;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const host = root.current;
    if (!host || !state) return;
    const attribute = `data-${state}`;
    const pin = () => {
      const targets = selector
        ? host.querySelectorAll(selector)
        : host.children;
      for (const target of targets) {
        if (!target.hasAttribute(attribute)) target.setAttribute(attribute, '');
      }
    };
    pin();
    const observer = new MutationObserver(pin);
    observer.observe(host, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: [attribute],
    });
    return () => observer.disconnect();
  }, [state, selector]);

  return (
    <div ref={root} inert className="contents">
      {children}
    </div>
  );
}
