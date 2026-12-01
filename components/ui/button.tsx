'use client';

import { Button as AriaButton, type ButtonProps } from 'react-aria-components';

import type { Ref } from 'react';

import { cx } from '@/lib/ui/cx';
import { MorphingLabel, plainLabel } from './morphing-text';

type Variant = 'primary' | 'secondary' | 'danger';

export type Slant = 'left' | 'right' | 'both';

const base =
  'inline-flex items-center justify-center gap-2 font-medium whitespace-nowrap data-[disabled]:cursor-not-allowed data-[disabled]:control-off data-[disabled]:text-muted';

const faces = {
  primary:
    'control-button-primary text-white interact:control-button-primary-hover',
  danger:
    'control-button-danger text-white interact:control-button-danger-hover',
  secondary:
    'control-button-secondary text-primary interact:control-button-secondary-hover',
} satisfies Record<Variant, string>;

const sizes = {
  xsmall: 'control-face text-micro h-6',
  small: 'control-face text-meta h-7',
  medium: 'control-face text-dense h-8',
  large: 'control-face text-dense h-9',
  touch: 'control-face text-dense h-10 pointer-coarse:h-11',
} as const;
const shapes = {
  corners: {
    xsmall: 'rounded-control px-2',
    small: 'rounded-control px-2.5',
    medium: 'rounded-icon px-3',
    large: 'rounded-shell px-3.5',
    touch: 'rounded-shell px-3.5',
  },
  round: {
    xsmall: 'rounded-full px-2.5',
    small: 'rounded-full px-3',
    medium: 'rounded-full px-3.5',
    large: 'rounded-full px-4',
    touch: 'rounded-full px-2.5',
  },
} as const;
export type Shape = keyof typeof shapes;

const SLANT_LAYERS = (
  <span aria-hidden="true" className="slant-shape">
    <span className="slant-at" data-d="focus">
      <span className="slant-paint slant-focus" />
    </span>
    <span className="slant-at" data-d="edge">
      <span className="slant-paint slant-ring" />
      <span className="slant-at" data-d="face">
        <span className="slant-paint slant-face" />
        <span className="slant-at" data-d="sheen">
          <span className="slant-paint slant-sheen" />
        </span>
      </span>
    </span>
  </span>
);

export function Button({
  variant = 'secondary',
  slant,
  size = 'large',
  shape = 'corners',
  className,
  children,
  ...props
}: ButtonProps & {
  variant?: Variant;
  slant?: Slant;
  size?: keyof typeof sizes;
  shape?: Shape;
  className?: string;
  ref?: Ref<HTMLButtonElement>;
}) {
  return (
    <AriaButton
      {...props}
      data-slant={slant}
      className={cx(
        base,
        faces[variant],
        !slant && size === 'touch'
          ? 'min-w-10 pointer-coarse:min-w-11'
          : 'min-w-11',
        slant
          ? 'slant text-dense h-(--slant-height) px-3.5'
          : `${sizes[size]} ${shapes[shape][size]}`,
        className,
      )}
    >
      {(values) => {
        const content =
          typeof children === 'function' ? children(values) : children;
        const label = plainLabel(content);
        return (
          <>
            {slant ? SLANT_LAYERS : null}
            {label === null ? content : <MorphingLabel text={label} />}
          </>
        );
      }}
    </AriaButton>
  );
}

export const ICON_BOX =
  'max-shell:icon-button-edge inline-grid flex-none cursor-pointer place-items-center p-0';
export const ICON_SHAPE = `${ICON_BOX} rounded-icon`;

export const ICON_QUIET =
  'control-wash text-icon-quiet-ink max-shell:icon-button-wash hover:bg-surface-selected hover:text-icon-quiet-ink-hover focus-visible:bg-surface-selected focus-visible:text-icon-quiet-ink-hover';
