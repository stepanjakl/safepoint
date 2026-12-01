'use client';

import { useId } from 'react';
import Robot from 'blode-icons-react/icons/cute-robot-filled';

export function AssistantMark({ size = 28 }: { size?: number }) {
  const id = useId();
  const fill = `${id}-fill`;
  const eyes = `${id}-eyes`;
  const body = `${id}-body`;
  return (
    <span className="assistant-mark relative grid">
      <svg aria-hidden width={size} height={size} viewBox="0 0 25 24">
        <defs>
          <linearGradient
            id={fill}
            gradientUnits="userSpaceOnUse"
            x1="0"
            y1="1"
            x2="0"
            y2="22"
          >
            <stop offset="0" className="assistant-mark-antenna" />
            <stop offset="0.09" className="assistant-mark-antenna" />
            <stop offset="0.1" className="assistant-mark-head-top" />
            <stop offset="0.45" className="assistant-mark-head-bottom" />
            <stop offset="1" className="assistant-mark-body-bottom" />
          </linearGradient>
          <clipPath id={eyes} clipPathUnits="userSpaceOnUse">
            <rect x="8" y="6" width="4" height="5" />
            <rect x="14" y="6" width="4" height="5" />
          </clipPath>
          <mask
            id={body}
            maskUnits="userSpaceOnUse"
            x="0"
            y="0"
            width="25"
            height="24"
          >
            <rect width="25" height="24" fill="white" />
            <rect x="8" y="6" width="4" height="5" fill="black" />
            <rect x="14" y="6" width="4" height="5" fill="black" />
          </mask>
        </defs>
        <g mask={`url(#${body})`}>
          <Robot
            width={25}
            height={24}
            style={{ fill: `url(#${fill})` }}
            className="assistant-mark-glyph"
          />
        </g>
        <g className="assistant-mark-eyes">
          <g clipPath={`url(#${eyes})`}>
            <Robot
              width={25}
              height={24}
              style={{ fill: 'inherit' }}
              className="assistant-mark-glyph"
            />
          </g>
        </g>
      </svg>
    </span>
  );
}
