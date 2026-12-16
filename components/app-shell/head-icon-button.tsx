'use client';

import type { ComponentProps, ReactNode, Ref } from 'react';
import { Button as AriaButton } from 'react-aria-components';
import { FadeInPlace } from '@/components/ui/fade-in-place';
import { Tooltip } from '@/components/ui/tooltip';

const SIZES = {
  alone: '-my-1 size-7',
  'in-pill': 'h-6 w-7',
  'in-pill-small': 'mr-0.5 size-5',
} as const;

const WASHES = {
  rest: 'bg-surface-hover hover:bg-surface-hover-strong focus-visible:bg-surface-selected data-[pressed]:bg-surface-hover-strong',
  none: '',
  strong:
    'hover:bg-surface-selected-strong focus-visible:bg-surface-selected-strong data-[pressed]:bg-surface-selected-strong',
} as const;

const INK =
  'hover:text-primary focus-visible:text-primary data-[pressed]:text-primary';

export function HeadIconButton({
  label,
  tooltip,
  size,
  wash,
  active = false,
  unavailable = false,
  mark = false,
  leads = false,
  descriptionId,
  onPress,
  ref,
  className = '',
  children,
}: {
  label: string;
  tooltip: Pick<
    ComponentProps<typeof Tooltip>,
    'label' | 'description' | 'placement' | 'triggerRef' | 'isDisabled'
  >;
  size: keyof typeof SIZES;
  wash: keyof typeof WASHES;
  active?: boolean;
  unavailable?: boolean;
  mark?: boolean;
  leads?: boolean;
  descriptionId?: string;
  onPress?: () => void;
  ref?: Ref<HTMLButtonElement>;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Tooltip {...tooltip}>
      <AriaButton
        ref={ref}
        aria-label={label}
        aria-describedby={descriptionId}
        aria-disabled={unavailable ? 'true' : undefined}
        data-leads={leads || undefined}
        onPress={unavailable ? undefined : onPress}
        className={`control-wash relative grid place-items-center rounded-full ${SIZES[size]} ${WASHES[wash]} ${
          unavailable
            ? 'text-muted cursor-default'
            : `${INK} ${active ? 'text-primary' : 'text-muted-strong'}`
        } ${className}`}
      >
        {children}
        <FadeInPlace show={mark} className="absolute inset-0 rotate-45">
          <span
            aria-hidden
            className="mark-on absolute top-0 left-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
          />
        </FadeInPlace>
      </AriaButton>
    </Tooltip>
  );
}
