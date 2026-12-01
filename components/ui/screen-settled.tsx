'use client';

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';

const ScreenSettled = createContext(true);

const SETTLE_FAILSAFE_MS = 3000;

export function useScreenSettled() {
  return useContext(ScreenSettled);
}

export function SettledLayer({
  settled,
  children,
}: {
  settled: boolean;
  children: ReactNode;
}) {
  const outer = useContext(ScreenSettled);
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    if (settled) return;
    const failsafe = window.setTimeout(
      () => setExpired(true),
      SETTLE_FAILSAFE_MS,
    );
    return () => window.clearTimeout(failsafe);
  }, [settled]);
  return (
    <ScreenSettled value={outer && (settled || expired)}>
      {children}
    </ScreenSettled>
  );
}

const ScreenArriving = createContext(false);

export function useScreenArriving() {
  return useContext(ScreenArriving);
}

export function ScreenArrival({ children }: { children: ReactNode }) {
  const settled = useScreenSettled();
  const [arriving, setArriving] = useState(true);
  useEffect(() => {
    if (!settled) return;
    const frame = requestAnimationFrame(() => setArriving(false));
    return () => cancelAnimationFrame(frame);
  }, [settled]);
  return <ScreenArriving value={arriving}>{children}</ScreenArriving>;
}
