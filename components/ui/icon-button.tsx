'use client';

import { useState, type ReactNode, type Ref } from 'react';
import { Button as AriaButton, type ButtonProps } from 'react-aria-components';
import { cx } from '@/lib/ui/cx';
import { ICON_BOX, ICON_QUIET, type Shape } from './button';
import { Tooltip } from './tooltip';

export const ICON_FILLED =
  'control-wash max-shell:icon-button-wash bg-surface-hover text-icon-quiet-ink hover:bg-surface-selected hover:text-icon-quiet-ink-hover focus-visible:bg-surface-selected focus-visible:text-icon-quiet-ink-hover';
const FACES = {
  quiet: ICON_QUIET,
  filled: ICON_FILLED,
} as const;
const SHAPES = {
  corners: 'rounded-icon',
  round: 'rounded-full',
} satisfies Record<Shape, string>;

export function IconButton({
  label,
  description,
  placement = 'bottom',
  face = 'filled',
  shape = 'corners',
  hideTooltip = false,
  className,
  children,
  ref,
  ...props
}: Omit<ButtonProps, 'children' | 'className'> & {
  label: string;
  description?: ReactNode;
  placement?: 'top' | 'bottom' | 'left' | 'right';
  face?: keyof typeof FACES;
  shape?: Shape;
  hideTooltip?: boolean;
  className?: string;
  ref?: Ref<HTMLButtonElement>;
  children: ReactNode;
}) {
  const [held, setHeld] = useState(false);
  const button = (
    <AriaButton
      {...props}
      ref={ref}
      aria-label={label}
      onPressStart={(event) => {
        setHeld(true);
        props.onPressStart?.(event);
      }}
      onHoverEnd={(event) => {
        if (event.target.getAttribute('aria-expanded') !== 'true')
          setHeld(false);
        props.onHoverEnd?.(event);
      }}
      onBlur={(event) => {
        const next = event.relatedTarget;
        if (!(
          next instanceof Element &&
          next.closest('[role="dialog"], [role="menu"]')
        ))
          setHeld(false);
        props.onBlur?.(event);
      }}
      className={cx(
        ICON_BOX,
        SHAPES[shape],
        FACES[face],
        'aria-expanded:bg-surface-selected aria-expanded:text-primary size-7.5',
        className,
      )}
    >
      {children}
    </AriaButton>
  );
  if (hideTooltip) return button;
  return (
    <Tooltip
      label={label}
      description={description}
      placement={placement}
      isDisabled={held}
    >
      {button}
    </Tooltip>
  );
}
