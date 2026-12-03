import 'server-only';

import type { ModelPreference } from '@/lib/models';
import type { JobKey } from '@/server/jobs/run-job';

export type JobRun = { job: JobKey; holder: string };

export type Outcome<T> = { done: T } | { stopped: string };

export type DraftRun = JobRun & {
  instructions?: string;
  rulebookRun?: string | null;
  readId: string;
  model: ModelPreference | null;
};

export type DraftFind = DraftRun & {
  version: string;
  since: number;
};

export type Rewrite = DraftRun & { found: Found; before: string };

export type Found = { id: string; name: string };

export type ProposalRun = JobRun & {
  instructions: string;
  readId: string;
  fingerprint: string;
  rules: boolean;
  model: ModelPreference | null;
};

export type CrossCheckRun = JobRun & {
  instructions: string;
  readId: string;
  fingerprint: string;
  model: ModelPreference | null;
};
