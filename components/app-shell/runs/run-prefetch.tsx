'use client';

import { createContext } from 'react';
import type { LiveRun } from './run-selection';

export const RunPrefetch = createContext<((run: LiveRun) => void) | null>(null);
