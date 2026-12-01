import type {
  DisplayHint,
  LabelledDelta,
} from '@/lib/prototype/review/plan-contract';

export function formatScalar(value: number, display?: DisplayHint): string {
  const scaled = value / (display?.scale ?? 1);
  return `${display?.prefix ?? ''}${scaled.toFixed(display?.precision ?? 0)}${display?.suffix ?? ''}`;
}

const DELTA = 'group inline-flex min-w-0 flex-wrap items-baseline gap-1.5';
const TERM = 'min-w-0 [overflow-wrap:anywhere]';
const RECESSIVE =
  'group-data-[kind=set]:text-muted group-data-[kind=opaque]:text-muted';

function Term({
  children,
  numeric = false,
}: {
  children: React.ReactNode;
  numeric?: boolean;
}) {
  return (
    <span
      className={
        numeric ? `${TERM} ${RECESSIVE} value` : `${TERM} ${RECESSIVE}`
      }
    >
      {children}
    </span>
  );
}

function Absent({ reason }: { reason: string }) {
  return (
    <span className={`${TERM} value text-muted`}>
      <span aria-hidden="true">—</span>
      <span className="sr-only">{reason}</span>
    </span>
  );
}

function Arrow() {
  return (
    <>
      <span aria-hidden="true" className="text-muted">
        →
      </span>
      <span className="sr-only"> changes to </span>
    </>
  );
}

export function DeltaValue({
  delta,
  expanded = false,
}: {
  delta: LabelledDelta;
  expanded?: boolean;
}) {
  switch (delta.kind) {
    case 'scalar':
      return (
        <span className={DELTA} data-kind="scalar">
          {delta.before === null ? (
            <Absent reason="Snapshot not supplied" />
          ) : (
            <Term numeric>{formatScalar(delta.before, delta.display)}</Term>
          )}
          <Arrow />
          <Term numeric>{formatScalar(delta.after, delta.display)}</Term>
          {delta.derived ? (
            <span
              className="text-muted data-[direction=down]:text-state-verified data-[direction=up]:text-state-caution text-meta"
              data-direction={delta.derivedDirection ?? 'none'}
            >
              {delta.derived}
            </span>
          ) : null}
        </span>
      );

    case 'categorical':
      return (
        <span className={DELTA} data-kind="categorical">
          {delta.before === null ? (
            <Absent reason="Snapshot not supplied" />
          ) : (
            <Term>{delta.before}</Term>
          )}
          <Arrow />
          <Term>{delta.after}</Term>
        </span>
      );

    case 'create':
      return (
        <span className={DELTA} data-kind="create">
          <Absent reason="did not exist" />
          <Arrow />
          <Term>{delta.after}</Term>
        </span>
      );

    case 'destroy':
      return (
        <span className={DELTA} data-kind="destroy">
          <Term>{delta.before}</Term>
          <Arrow />
          <Absent reason="removed" />
        </span>
      );

    case 'set': {
      const parts = [
        delta.added.length > 0 ? `${delta.added.length} added` : null,
        delta.removed.length > 0 ? `${delta.removed.length} removed` : null,
      ].filter(Boolean);
      return (
        <span className={DELTA} data-kind="set">
          {expanded && parts.length > 0 ? (
            <>
              {delta.added.length > 0 ? (
                <Term>Added: {delta.added.join(', ')}</Term>
              ) : null}
              {delta.removed.length > 0 ? (
                <Term>Removed: {delta.removed.join(', ')}</Term>
              ) : null}
            </>
          ) : parts.length > 0 ? (
            <Term>{parts.join(', ')}</Term>
          ) : (
            <Term>No membership change</Term>
          )}
        </span>
      );
    }

    case 'opaque':
    default:
      return (
        <span className={DELTA} data-kind="opaque">
          <Term>{delta.summary}</Term>
        </span>
      );
  }
}

export function DeltaRow({ delta }: { delta: LabelledDelta }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
      <span className="text-muted text-dense">{delta.label}</span>
      <DeltaValue delta={delta} />
    </div>
  );
}
