'use client';

import { useId, type SVGProps } from 'react';
import type { RunStatus } from '@/lib/shell/model';

const RING = 6.25;
const DISC = 6.6;

export function RunStatusIcon({
  status,
  size = 16,
  style,
  ...props
}: { status: RunStatus; size?: number } & Omit<
  SVGProps<SVGSVGElement>,
  'status'
>) {
  const id = `run-status-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const shape = SHAPES[status];
  const edge = `${size / 16}rem`;

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      style={{ width: edge, height: edge, ...style }}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      {shape.fill ? (
        <>
          <mask
            id={id}
            maskUnits="userSpaceOnUse"
            x="0"
            y="0"
            width="16"
            height="16"
          >
            <circle cx="8" cy="8" r={DISC} fill="#fff" stroke="none" />
            <g stroke="#000" strokeWidth={1.7} fill="none">
              {shape.mark}
            </g>
          </mask>
          <circle
            cx="8"
            cy="8"
            r={DISC}
            fill="currentColor"
            stroke="none"
            mask={`url(#${id})`}
          />
        </>
      ) : (
        <>
          {shape.ring}
          {shape.mark}
        </>
      )}
    </svg>
  );
}

const ring = <circle cx="8" cy="8" r={RING} />;

const ARC = 'M8 1.75 A6.25 6.25 0 1 1 3.98 12.79';

type Shape = {
  fill?: true;
  ring?: React.ReactNode;
  mark?: React.ReactNode;
};

const SHAPES: Record<RunStatus, Shape> = {
  queued: {
    ring: (
      <circle
        cx="8"
        cy="8"
        r={RING}
        strokeDasharray="0.1 2.9"
        strokeWidth={1.5}
      />
    ),
  },
  running: {
    ring: (
      <circle
        cx="8"
        cy="8"
        r={RING}
        style={{ stroke: 'var(--sp-running-track)' }}
      />
    ),
    mark: (
      <>
        <path d={ARC} />
        <circle cx="8" cy="8" r="2.25" fill="currentColor" stroke="none" />
      </>
    ),
  },
  awaiting_review: {
    ring,
    mark: <circle cx="8" cy="8" r="2.25" fill="currentColor" stroke="none" />,
  },
  approved: {
    ring,
    mark: <path d="M5.1 8.2 L7.1 10.2 L10.9 6" strokeWidth={1.6} />,
  },
  completed: { fill: true, mark: <path d="M5.1 8.2 L7.1 10.2 L10.9 6" /> },
  held: {
    ring,
    mark: (
      <>
        <path d="M6.4 5.5 L6.4 10.5" strokeWidth={1.6} />
        <path d="M9.6 5.5 L9.6 10.5" strokeWidth={1.6} />
      </>
    ),
  },
  failed: {
    fill: true,
    mark: (
      <>
        <path d="M5.8 5.8 L10.2 10.2" />
        <path d="M10.2 5.8 L5.8 10.2" />
      </>
    ),
  },
  cancelled: { fill: true, mark: <path d="M5.4 8 L10.6 8" /> },
  superseded: {
    ring,
    mark: (
      <>
        <path d="M5.7 10.3 L10.1 5.9" strokeWidth={1.5} />
        <path d="M6.8 5.9 L10.1 5.9 L10.1 9.2" strokeWidth={1.5} />
      </>
    ),
  },
};
