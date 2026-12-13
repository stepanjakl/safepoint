'use client';

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
} from 'react';

import { moveProcess } from '@/lib/shell/navigation';

export const ROW_HEIGHT = 42;

const AUTOSCROLL_EDGE = 32;
const AUTOSCROLL_STEP = 12;

export type Drag = {
  id: string;
  startY: number;
  startScrollTop: number;
  index: number;
  targetIndex: number;
  original: string[];
  offset: number;
};

export function useProcessReorder({
  order,
  customising,
  draft,
  setDraft,
}: {
  order: string[];
  customising: boolean;
  draft: string[] | null;
  setDraft: (next: string[]) => void;
}) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const handles = useRef(new Map<string, HTMLButtonElement>());
  const rows = useRef(new Map<string, HTMLLIElement>());
  const focusHandle = useRef<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrollBounds = useRef<{ top: number; bottom: number } | null>(null);
  const pointerY = useRef(0);
  const autoScroll = useRef<number | null>(null);

  useLayoutEffect(() => {
    const active = dragRef.current;
    if (active) {
      const row = rows.current.get(active.id);
      if (row)
        row.style.transform = `translateY(${active.index * ROW_HEIGHT + active.offset}px)`;
    }
    const id = focusHandle.current;
    if (id !== null) {
      handles.current.get(id)?.focus({ preventScroll: true });
      focusHandle.current = null;
    }
  }, [draft, drag]);

  function move(id: string, index: number) {
    if (
      !customising ||
      index === order.indexOf(id) ||
      index < 0 ||
      index >= order.length
    )
      return;
    setDraft(moveProcess(order, id, index));
  }

  function moveFromKeyboard(id: string, index: number) {
    focusHandle.current = id;
    move(id, index);
  }

  function autoScrollStep(y: number) {
    const bounds = scrollBounds.current;
    if (!bounds) return 0;
    if (y < bounds.top + AUTOSCROLL_EDGE) return -AUTOSCROLL_STEP;
    if (y > bounds.bottom - AUTOSCROLL_EDGE) return AUTOSCROLL_STEP;
    return 0;
  }

  function applyDrag() {
    const active = dragRef.current;
    if (!active) return;
    const scrollTop = scrollRef.current?.scrollTop ?? 0;
    const travel =
      pointerY.current - active.startY + (scrollTop - active.startScrollTop);
    const offset = Math.max(
      -active.index * ROW_HEIGHT,
      Math.min(
        (active.original.length - active.index - 1) * ROW_HEIGHT,
        travel,
      ),
    );
    active.offset = offset;
    const row = rows.current.get(active.id);
    if (row)
      row.style.transform = `translateY(${active.index * ROW_HEIGHT + offset}px)`;
    const nextIndex = Math.round(
      (active.index * ROW_HEIGHT + offset) / ROW_HEIGHT,
    );
    if (nextIndex !== active.targetIndex) {
      active.targetIndex = nextIndex;
      setDrag({ ...active });
      setDraft(moveProcess(active.original, active.id, nextIndex));
    }
  }

  function stopAutoScroll() {
    if (autoScroll.current !== null) cancelAnimationFrame(autoScroll.current);
    autoScroll.current = null;
  }

  function autoScrollFrame() {
    const box = scrollRef.current;
    const active = dragRef.current;
    if (!box || !active) {
      autoScroll.current = null;
      return;
    }
    const step = autoScrollStep(pointerY.current);
    if (step === 0) {
      autoScroll.current = null;
      return;
    }
    const before = box.scrollTop;
    box.scrollTop = before + step;
    if (box.scrollTop !== before) applyDrag();
    autoScroll.current = requestAnimationFrame(autoScrollFrame);
  }

  function ensureAutoScroll() {
    if (autoScroll.current === null && autoScrollStep(pointerY.current) !== 0)
      autoScroll.current = requestAnimationFrame(autoScrollFrame);
  }

  useEffect(() => stopAutoScroll, []);

  function finishDrag(cancel: boolean) {
    const active = dragRef.current;
    stopAutoScroll();
    scrollBounds.current = null;
    if (!active) return;
    const finalIndex = cancel
      ? active.index
      : Math.max(
          0,
          Math.min(
            active.original.length - 1,
            Math.round(
              (active.index * ROW_HEIGHT + active.offset) / ROW_HEIGHT,
            ),
          ),
        );
    const row = rows.current.get(active.id);
    if (row) row.style.transform = `translateY(${finalIndex * ROW_HEIGHT}px)`;
    if (cancel) {
      setDraft(active.original);
    } else {
      setDraft(moveProcess(active.original, active.id, finalIndex));
    }
    dragRef.current = null;
    focusHandle.current = active.id;
    setDrag(null);
  }

  function cancelDrag() {
    if (dragRef.current) finishDrag(true);
  }

  function startDrag(event: PointerEvent<HTMLButtonElement>, id: string) {
    if (event.button !== 0 || !event.isPrimary || !customising) return;
    pointerY.current = event.clientY;
    const index = order.indexOf(id);
    const active: Drag = {
      id,
      startY: event.clientY,
      startScrollTop: scrollRef.current?.scrollTop ?? 0,
      index,
      targetIndex: index,
      original: [...order],
      offset: 0,
    };
    const bounds = scrollRef.current?.getBoundingClientRect();
    scrollBounds.current = bounds
      ? { top: bounds.top, bottom: bounds.bottom }
      : null;
    dragRef.current = active;
    setDrag(active);
    event.currentTarget.setPointerCapture(event.pointerId);
    stopAutoScroll();
    ensureAutoScroll();
  }

  function dragMove(event: PointerEvent<HTMLButtonElement>) {
    if (!dragRef.current) return;
    pointerY.current = event.clientY;
    applyDrag();
    ensureAutoScroll();
  }

  function escapeDrag() {
    if (!dragRef.current) return false;
    finishDrag(true);
    return true;
  }

  function registerHandle(id: string, element: HTMLButtonElement | null) {
    if (element) handles.current.set(id, element);
    else handles.current.delete(id);
  }

  function registerRow(id: string, element: HTMLLIElement | null) {
    if (element) rows.current.set(id, element);
    else rows.current.delete(id);
  }

  return {
    drag,
    scrollRef,
    moveFromKeyboard,
    startDrag,
    dragMove,
    finishDrag,
    cancelDrag,
    escapeDrag,
    registerHandle,
    registerRow,
  };
}

export type ProcessReorder = ReturnType<typeof useProcessReorder>;
