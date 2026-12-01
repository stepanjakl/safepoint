'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';

import { useTRPC } from '@/components/trpc/provider';

export function QuietQueries({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const trpc = useTRPC();
  const keys = [trpc.instructions.list.queryKey(), trpc.runs.list.queryKey()];
  const hold = (enabled: boolean) =>
    keys.forEach((key) => queryClient.setQueryDefaults(key, { enabled }));
  useState(() => hold(false));
  useEffect(() => {
    hold(false);
    return () => hold(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return children;
}
