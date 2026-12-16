import { SinglePanel } from '@/components/app-shell/process/process-sheet';
import { SECTION } from '@/components/app-shell/process/panel-parts';
import { ProcessView } from '@/components/app-shell/process/process-view';
import { OrdersRunPrefetch } from '@/components/processes/brunch-orders/orders-prefetch';
import {
  OrdersRun,
  RulebookPanel,
  SourceInputs,
  SourceOutputs,
  WarmPanels,
} from '@/components/processes/brunch-orders/panels';
import { RulebookProvider } from '@/components/engine/rulebook-panel';
import {
  BRUNCH_ORDERS_DEFINITIONS,
  brunchOrdersProcess,
} from '@/lib/processes/brunch-orders/process';
import {
  SHEET_INPUTS,
  SHEET_USE,
  SUBJECT,
} from '@/lib/processes/brunch-orders/data';
import { listedRuns } from '@/server/operations/run-activity';
import { lastWrite } from '@/server/storage/writes/applications';
import { latestSummary } from '@/server/storage/reads/source-reads';

export default async function BrunchOrdersPage({
  searchParams,
}: PageProps<'/processes/brunch-orders'>) {
  const run = (await searchParams).run;
  const written = await lastWrite(BRUNCH_ORDERS_DEFINITIONS);
  const runs = await listedRuns(brunchOrdersProcess.id);
  const sheets = {
    [SHEET_USE.source]: await latestSummary(SHEET_USE.source),
  };
  return (
    <RulebookProvider process={brunchOrdersProcess} subject={SUBJECT}>
      <OrdersRunPrefetch>
        <WarmPanels process="orders" />
        <ProcessView
          process={brunchOrdersProcess}
          initialRunId={typeof run === 'string' ? run : null}
          initialRuns={runs}
          liveThread={<OrdersRun key="live" process={brunchOrdersProcess} />}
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
          rulesPanel={<RulebookPanel />}
        >
          {null}
        </ProcessView>
      </OrdersRunPrefetch>
    </RulebookProvider>
  );
}
