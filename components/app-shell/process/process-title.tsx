'use client';

import { useRef, useState, type MouseEvent } from 'react';
import { PROCESS_NAME_MAX, useProcessName } from './process-names-store';

export function ProcessTitle({
  processId,
  fallback,
}: {
  processId: string;
  fallback: string;
}) {
  const { name, rename } = useProcessName(processId, fallback);
  const [draft, setDraft] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const discard = useRef(false);
  const value = draft ?? name;

  const finish = () => {
    const next = draft?.trim() ?? '';
    setDraft(null);
    if (discard.current) {
      discard.current = false;
      return;
    }
    if (next && next !== name) {
      rename(next);
      setAnnouncement(`Renamed to ${next.slice(0, PROCESS_NAME_MAX)}`);
    }
  };

  const onMouseDown = (event: MouseEvent) => {
    const input = field.current;
    if (!input || event.button !== 0 || document.activeElement === input) {
      return;
    }
    event.preventDefault();
    input.focus();
    const end = input.value.length;
    input.setSelectionRange(end, end);
    input.scrollLeft = input.scrollWidth;
  };

  return (
    <>
      <h2 className="process-header-title max-shell:text-body shell:text-title flex flex-none [font-weight:550]">
        <span
          onMouseDown={onMouseDown}
          className="title-field inline-grid min-w-0 cursor-text grid-cols-[minmax(0,max-content)] items-center"
        >
          <span
            aria-hidden="true"
            className="invisible col-start-1 row-start-1 overflow-hidden whitespace-pre"
          >
            {value || ' '}
          </span>
          <input
            ref={field}
            value={value}
            size={1}
            maxLength={PROCESS_NAME_MAX}
            aria-label="Process name"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="done"
            onFocus={() => setDraft(name)}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={finish}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.currentTarget.blur();
              } else if (event.key === 'Escape') {
                event.stopPropagation();
                discard.current = true;
                event.currentTarget.blur();
              }
            }}
            className="col-start-1 row-start-1 w-full min-w-0 bg-transparent text-ellipsis outline-none focus:text-clip"
          />
        </span>
      </h2>
      <span className="sr-only" aria-live="polite">
        {announcement}
      </span>
    </>
  );
}
