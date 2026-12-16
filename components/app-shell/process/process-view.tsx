import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { PROCESS_TAB_KEY } from '@/lib/shell/navigation';
import type { ProcessSummary } from '@/lib/shell/model';
import type { SystemLink } from '@/lib/shell/system-links';
import type { KeptRun } from '@/components/app-shell/runs/kept-runs';
import { ProcessSheet, type ProcessPolicy } from './process-sheet';

export async function ProcessView({
  process,
  inputs = [],
  initialRunId = null,
  initialRuns,
  policy,
  liveThread,
  rulesPanel,
  inputsPanel,
  outputsPanel,
  children,
}: {
  process: ProcessSummary;
  inputs?: SystemLink[];
  initialRunId?: string | null;
  initialRuns?: KeptRun[];
  policy?: ProcessPolicy;
  liveThread?: ReactNode;
  rulesPanel?: ReactNode;
  inputsPanel?: ReactNode;
  outputsPanel?: ReactNode;
  children: ReactNode;
}) {
  const savedTabs = (await cookies()).get(PROCESS_TAB_KEY)?.value ?? null;
  return (
    <ProcessSheet
      key={process.id}
      process={process}
      inputs={inputs}
      run={children}
      initialRunId={initialRunId}
      initialRuns={initialRuns}
      policy={policy}
      liveThread={liveThread}
      rulesPanel={rulesPanel}
      inputsPanel={inputsPanel}
      outputsPanel={outputsPanel}
      savedTabs={savedTabs}
    />
  );
}
