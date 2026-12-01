'use client';

import type { ReactNode } from 'react';
import {
  Switch as AriaSwitch,
  type SwitchProps as AriaSwitchProps,
} from 'react-aria-components';
import { cx } from '@/lib/ui/cx';

const TRACK = 'switch-track control-face control-hairline rounded-full';
const THUMB = 'switch-thumb';

export type SwitchSize = 'sm' | 'md' | 'lg';

export function Switch({
  children,
  className,
  size = 'md',
  ...props
}: Omit<AriaSwitchProps, 'children' | 'className' | 'size'> & {
  children?: ReactNode;
  className?: string;
  size?: SwitchSize;
}) {
  return (
    <AriaSwitch
      {...props}
      data-size={size}
      className={cx(
        'switch text-meta text-muted inline-flex min-h-6 cursor-pointer items-center gap-2 data-[disabled]:cursor-not-allowed',
        className,
      )}
    >
      {children}
      <span aria-hidden="true" className={TRACK}>
        <span className={THUMB} />
      </span>
    </AriaSwitch>
  );
}
