import { SinglePanel } from '@/components/app-shell/process/process-sheet';
import { SECTION } from '@/components/app-shell/process/panel-parts';
import { ProcessView } from '@/components/app-shell/process/process-view';
import {
  DirectOrdersRun,
  SourceInputs,
  SourceOutputs,
  WarmPanels,
} from '@/components/processes/brunch-orders/panels';
import {
  BRUNCH_ORDERS_DEFINITIONS,
  brunchOrdersDirectProcess,
} from '@/lib/processes/brunch-orders/process';
import { SHEET_INPUTS, SHEET_USE } from '@/lib/processes/brunch-orders/data';
import { listedRuns } from '@/server/operations/run-activity';
import { lastWrite } from '@/server/storage/writes/applications';
import { latestSummary } from '@/server/storage/reads/source-reads';

export default async function BrunchOrdersDirectPage({
  searchParams,
}: PageProps<'/processes/brunch-orders-direct'>) {
  const run = (await searchParams).run;
  const written = await lastWrite(BRUNCH_ORDERS_DEFINITIONS);
  const runs = await listedRuns(brunchOrdersDirectProcess.id);
  const sheets = {
    [SHEET_USE.source]: await latestSummary(SHEET_USE.source),
  };
  return (
    <>
      <WarmPanels process="direct" />
      <ProcessView
        process={brunchOrdersDirectProcess}
        initialRunId={typeof run === 'string' ? run : null}
        initialRuns={runs}
        liveThread={
          <DirectOrdersRun key="live" process={brunchOrdersDirectProcess} />
        }
        inputs={SHEET_INPUTS}
        inputsPanel={
          <SinglePanel {...SECTION.inputs} width="full">
            <SourceInputs uses={[SHEET_USE]} initial={sheets} />
          </SinglePanel>
        }
        outputsPanel={
          <SourceOutputs
            uses={[SHEET_USE]}
            initial={sheets}
            lastWrite={written}
          />
        }
      >
        {null}
      </ProcessView>
    </>
  );
}
