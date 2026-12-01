import ChainLink1Filled from 'blode-icons-react/icons/chain-link-1-filled';
import TableFilled from 'blode-icons-react/icons/table-filled';
import type { ComponentType, ReactNode } from 'react';

import { ICON_BOX } from '@/components/ui/button';
import { ICON_FILLED } from '@/components/ui/icon-button';
import { Tooltip } from '@/components/ui/tooltip';
import { cx } from '@/lib/ui/cx';
import { SOURCE_KINDS, type SourceKind } from '@/lib/sources/model';

const SOURCE_MARKS: Record<
  SourceKind,
  ComponentType<{ size?: number; className?: string; 'aria-hidden'?: boolean }>
> = {
  'google-sheets': TableFilled,
  database: TableFilled,
};

export function SourceHead({
  kind,
  title,
  titleId,
  children,
}: {
  kind: SourceKind;
  title?: string;
  titleId?: string;
  children?: ReactNode;
}) {
  const { name, mark } = SOURCE_KINDS[kind];
  const Mark = SOURCE_MARKS[kind];
  return (
    <header
      className={cx(
        'border-raised-ring border-b-section flex items-center justify-between gap-3 pr-3.5 pl-5',
        title ? 'py-2.5' : 'py-3.5',
      )}
    >
      <div
        className={cx('flex min-w-0 items-center', title ? 'gap-2' : 'gap-2.5')}
      >
        <Mark
          aria-hidden
          size={title ? 16 : 22}
          className={cx('flex-none', mark)}
        />
        <h3
          id={titleId}
          className={cx(
            'text-primary min-w-0 truncate font-semibold',
            title ? 'text-dense' : 'text-title',
          )}
        >
          {title ? (
            <>
              <span className="sr-only">{name}: </span>
              {title}
            </>
          ) : (
            name
          )}
        </h3>
      </div>
      {children}
    </header>
  );
}

export function SourceOpenLink({
  kind,
  href,
  title,
  quiet = false,
}: {
  kind: SourceKind;
  href: string;
  title?: string;
  quiet?: boolean;
}) {
  const source = SOURCE_KINDS[kind];
  const label = title ? `Open ${title} in ${source.name}` : source.open;
  return (
    <Tooltip label={label}>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${label} (opens in a new tab)`}
        className={cx(
          ICON_BOX,
          'size-7.5 rounded-full',
          quiet
            ? 'control-wash text-icon-quiet-ink hover:bg-surface-selected hover:text-icon-quiet-ink-hover focus-visible:bg-surface-selected focus-visible:text-icon-quiet-ink-hover'
            : ICON_FILLED,
        )}
      >
        <ChainLink1Filled aria-hidden size={14} />
      </a>
    </Tooltip>
  );
}
