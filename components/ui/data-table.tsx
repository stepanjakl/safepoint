import type { ComponentPropsWithRef, ReactNode } from 'react';

import { cx } from '@/lib/ui/cx';

export function DataTable({
  as = 'div',
  className,
  variant = 'standard',
  children,
  ...props
}: ComponentPropsWithRef<'article'> & {
  as?: 'div' | 'article';
  variant?: 'standard' | 'compact';
  children: ReactNode;
}) {
  const Element = as as 'article';
  const standard = variant === 'standard';
  return (
    <Element
      {...props}
      className={cx(
        'min-w-0',
        standard
          ? 'data-table-card ground-raised bg-surface-primary rounded-shell'
          : 'bg-surface-inset rounded-control overflow-auto',
        className,
      )}
    >
      {standard ? <div className="data-table-clip">{children}</div> : children}
    </Element>
  );
}

export const DATA_TABLE_BODY =
  'text-dense w-full border-separate border-spacing-0';

export const DATA_TABLE_HEADING =
  'ground-band bg-surface-band readout text-muted-strong font-semibold';

export const DATA_TABLE_HEAD = cx(
  DATA_TABLE_HEADING,
  'border-raised-ring border-b-section py-3',
);

export const DATA_TABLE_SECONDARY_NAME = 'text-muted font-normal';

export const COMPACT_TABLE_BODY =
  'value text-meta border-separate border-spacing-0';
const COMPACT_TABLE_PADDING = 'px-3 py-1.5 whitespace-nowrap';
export const COMPACT_TABLE_CELL = cx(
  COMPACT_TABLE_PADDING,
  'border-rule-faint border-b',
);
export const COMPACT_TABLE_HEAD = cx(
  COMPACT_TABLE_PADDING,
  'readout text-primary text-left font-semibold',
);

export const DATA_TABLE_NAME = 'font-semibold';

export const DATA_TABLE_RULE = 'row-rule';
export const DATA_TABLE_RULE_ON = 'row-rule row-rule-flush';

export const DATA_TABLE_NAME_COLUMN = 'max-sm:hidden';
export const DATA_TABLE_NAME_UNDER = cx(
  DATA_TABLE_SECONDARY_NAME,
  'block sm:hidden',
);
