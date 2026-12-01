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
  const focusHandle = useRef<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pointerY = useRef(0);
  const autoScroll = useRef<number | null>(null);

  useLayoutEffect(() => {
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
    const nextDrag = { ...active, offset };
    dragRef.current = nextDrag;
    setDrag(nextDrag);
    setDraft(
      moveProcess(
        active.original,
        active.id,
        Math.round((active.index * ROW_HEIGHT + offset) / ROW_HEIGHT),
      ),
    );
  }

  function autoScrollFrame() {
    const box = scrollRef.current;
    const active = dragRef.current;
    if (!box || !active) {
      autoScroll.current = null;
      return;
    }
    const bounds = box.getBoundingClientRect();
    const step =
      pointerY.current < bounds.top + AUTOSCROLL_EDGE
        ? -AUTOSCROLL_STEP
        : pointerY.current > bounds.bottom - AUTOSCROLL_EDGE
          ? AUTOSCROLL_STEP
          : 0;
    if (step !== 0) {
      const before = box.scrollTop;
      box.scrollTop = before + step;
      if (box.scrollTop !== before) applyDrag();
    }
    autoScroll.current = requestAnimationFrame(autoScrollFrame);
  }

  function stopAutoScroll() {
    if (autoScroll.current !== null) cancelAnimationFrame(autoScroll.current);
    autoScroll.current = null;
  }

  useEffect(() => stopAutoScroll, []);

  function finishDrag(cancel: boolean) {
    const active = dragRef.current;
    stopAutoScroll();
    if (!active) return;
    if (cancel) {
      setDraft(active.original);
    } else {
      const index = Math.round(
        (active.index * ROW_HEIGHT + active.offset) / ROW_HEIGHT,
      );
      setDraft(moveProcess(active.original, active.id, index));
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
    const active = {
      id,
      startY: event.clientY,
      startScrollTop: scrollRef.current?.scrollTop ?? 0,
      index: order.indexOf(id),
      original: [...order],
      offset: 0,
    };
    dragRef.current = active;
    setDrag(active);
    event.currentTarget.setPointerCapture(event.pointerId);
    stopAutoScroll();
    autoScroll.current = requestAnimationFrame(autoScrollFrame);
  }

  function dragMove(event: PointerEvent<HTMLButtonElement>) {
    if (!dragRef.current) return;
    pointerY.current = event.clientY;
    applyDrag();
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
  };
}

export type ProcessReorder = ReturnType<typeof useProcessReorder>;
