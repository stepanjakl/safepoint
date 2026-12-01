import type { ReactElement, SVGProps } from 'react';

import {
  drawExtrusion,
  Extrusion,
  ISOMETRIC,
  loopsFromPath,
  mapLoop,
  type Solid,
} from '@/components/ui/extrusion';

const BOX = 96;
const C = BOX / 2;
const R = 40;
const STROKE = 1;
const LOBE_PATH =
  'M503 75C532 75 550 88 574 105L687 183C723 208 741 238 741 279V360C741 392 732 411 706 428L590 503C572 515 559 518 549 512C538 506 535 496 535 479V290C535 269 524 256 503 256C482 256 471 269 471 290V479C471 496 468 506 457 512C447 518 434 515 416 503L300 428C274 411 265 392 265 360V279C265 238 283 208 319 183L432 105C456 88 474 75 503 75Z';
const LOBE_TURN = { x: 503, y: 590, tip: 515 } as const;

const round = (n: number) => Math.round(n * 1000) / 1000;
const rad = (deg: number) => (deg * Math.PI) / 180;
const line = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: STROKE,
  style: { strokeWidth: 'var(--edge-hairline)' },
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

function Frame(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox={`0 0 ${BOX} ${BOX}`}
      width={BOX}
      height={BOX}
      {...props}
    />
  );
}

function lobePath(deg: number, scale: number) {
  const cos = Math.cos(rad(deg));
  const sin = Math.sin(rad(deg));
  const at = (x: number, y: number) => {
    const dx = x - LOBE_TURN.x;
    const dy = y - LOBE_TURN.y;
    return `${round(C + scale * (dx * cos - dy * sin))} ${round(C + scale * (dx * sin + dy * cos))}`;
  };
  let x = 0;
  let y = 0;
  let out = '';
  for (const [, cmd = '', args = ''] of LOBE_PATH.matchAll(
    /([MCLVHZ])([^MCLVHZ]*)/g,
  )) {
    const n = (args.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
    if (cmd === 'Z') {
      out += 'Z';
      continue;
    }
    if (cmd === 'V') y = n[0] ?? y;
    else if (cmd === 'H') x = n[0] ?? x;
    else {
      x = n[n.length - 2] ?? x;
      y = n[n.length - 1] ?? y;
    }
    if (cmd === 'V' || cmd === 'H') {
      out += `L${at(x, y)}`;
      continue;
    }
    out += cmd;
    for (let i = 0; i + 1 < n.length; i += 2)
      out += `${i ? ' ' : ''}${at(n[i] ?? 0, n[i + 1] ?? 0)}`;
  }
  return out;
}

function Lobes({ scale = R / LOBE_TURN.tip }: { scale?: number }) {
  return (
    <>
      {[0, 120, 240].map((deg) => (
        <path key={deg} d={lobePath(deg, scale)} {...line} />
      ))}
    </>
  );
}

function Outline(props: SVGProps<SVGSVGElement>) {
  return (
    <Frame {...props}>
      <Lobes />
      <circle
        cx={C}
        cy={C}
        r={2}
        fill="currentColor"
        className="text-brand-mark"
      />
    </Frame>
  );
}

const SLOT = 535 - 471;
export const LOCKUP: Solid = {
  loops: [0, 120, 240].flatMap((deg) => {
    const cos = Math.cos(rad(deg));
    const sin = Math.sin(rad(deg));
    return loopsFromPath(LOBE_PATH).map((loop) =>
      mapLoop(loop, ([x, y]) => {
        const dx = x - LOBE_TURN.x;
        const dy = y - LOBE_TURN.y;
        return [dx * cos - dy * sin, dx * sin + dy * cos];
      }),
    );
  }),
  height: SLOT,
  axis: [0, 0],
};
const ISOMETRIC_LAYERS = drawExtrusion(LOCKUP, ISOMETRIC, 'view', BOX - STROKE);

function Isometric(props: SVGProps<SVGSVGElement>) {
  return <Extrusion layers={ISOMETRIC_LAYERS} crop {...props} />;
}

const ROLLED_LAYERS = drawExtrusion(
  LOCKUP,
  { ...ISOMETRIC, roll: -30 },
  'balance',
);

function Rolled(props: SVGProps<SVGSVGElement>) {
  return (
    <Extrusion layers={ROLLED_LAYERS} width={BOX} height={BOX} {...props} />
  );
}

export const STATE_ILLUSTRATIONS = {
  outline: Outline,
  isometric: Isometric,
  rolled: Rolled,
} satisfies Record<string, (props: SVGProps<SVGSVGElement>) => ReactElement>;

export type StateIllustrationName = keyof typeof STATE_ILLUSTRATIONS;

export function StateIllustration({
  name,
  ...props
}: { name: StateIllustrationName } & SVGProps<SVGSVGElement>) {
  const Figure = STATE_ILLUSTRATIONS[name];
  return <Figure {...props} />;
}
