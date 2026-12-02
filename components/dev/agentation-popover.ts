import { useEffect, type RefObject } from 'react';

const DEV_TOOLS_SELECTOR =
  'agentation-toolbar, [data-agentation-root], [data-feedback-toolbar], [data-annotation-popup], [data-annotation-marker], [data-agentation-portal], [data-style-inspector]';

export function useAgentationPopoverProps(
  triggerRef?: RefObject<HTMLElement | null>,
): {
  isNonModal?: boolean;
  shouldCloseOnInteractOutside?: (element: Element) => boolean;
} {
  if (
    process.env.NODE_ENV !== 'development' ||
    process.env.NEXT_PUBLIC_AGENTATION !== 'on'
  ) {
    return {};
  }
  return {
    isNonModal: true,
    shouldCloseOnInteractOutside: (element) =>
      !element.closest(DEV_TOOLS_SELECTOR) &&
      !triggerRef?.current?.contains(element),
  };
}

export function useAgentationPopoverDismiss(
  isOpen: boolean,
  onClose: () => void,
  popoverRef: RefObject<HTMLElement | null>,
  triggerRef?: RefObject<HTMLElement | null>,
  isNonModal = false,
) {
  useEffect(() => {
    if (
      !isOpen ||
      (!isNonModal &&
        (process.env.NODE_ENV !== 'development' ||
          process.env.NEXT_PUBLIC_AGENTATION !== 'on'))
    ) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (popoverRef.current?.contains(target)) return;
      if (triggerRef?.current?.contains(target)) return;
      if (target.closest(DEV_TOOLS_SELECTOR)) return;
      onClose();
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [isOpen, onClose, popoverRef, triggerRef, isNonModal]);
}

export function useNonModalPopover(
  isOpen: boolean,
  onClose: () => void,
  popoverRef: RefObject<HTMLElement | null>,
  triggerRef: RefObject<HTMLElement | null>,
) {
  const agentationProps = useAgentationPopoverProps(triggerRef);
  useAgentationPopoverDismiss(isOpen, onClose, popoverRef, triggerRef, true);
  return {
    isNonModal: true,
    shouldCloseOnInteractOutside:
      agentationProps.shouldCloseOnInteractOutside ??
      ((element: Element) =>
        !element.closest(DEV_TOOLS_SELECTOR) &&
        !triggerRef.current?.contains(element)),
  };
}
