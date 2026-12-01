'use client';

import { Glyph } from '@/components/ui/glyph';
import { modeMarker, toneText } from '@/components/app-shell/markers';
import { cx } from '@/lib/ui/cx';
import { MODE_LABELS, type SystemLink } from '@/lib/shell/system-links';
import { SystemIcon } from './system-icon';

export function SystemDisc({
  link,
  className,
}: {
  link: SystemLink;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cx('system-disc pointer-events-none', className)}
      data-freshness={link.freshness?.state}
    >
      <SystemIcon icon={link.icon} />
    </span>
  );
}

export function SystemMeta({ link }: { link: SystemLink }) {
  if (link.mode) {
    const marker = modeMarker[link.mode];
    return (
      <span
        className={cx(
          'readout inline-flex items-center gap-1.5 whitespace-nowrap',
          toneText[marker.tone],
        )}
      >
        <Glyph name={marker.glyph} size={10} />
        {MODE_LABELS[link.mode]}
      </span>
    );
  }
  const freshness = link.freshness;
  if (!freshness || freshness.state === 'fresh') {
    const text = freshness?.label ?? link.detail;
    return text ? (
      <span className="text-meta text-muted group-aria-expanded/input-row:text-primary whitespace-nowrap">
        {text}
      </span>
    ) : null;
  }
  return (
    <span
      className={cx(
        'text-meta whitespace-nowrap',
        toneText[freshness.state === 'unavailable' ? 'blocked' : 'caution'],
      )}
    >
      {freshness.label}
    </span>
  );
}
