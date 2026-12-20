import { useEffect, useRef, type RefObject } from 'react';

/**
 * Focuses `targetRef` once `open` goes from true to false. It runs after the commit that
 * closes the surface, so a target that is only mounted while closed is in the DOM by then.
 */
export function useFocusOnClose(open: boolean, targetRef: RefObject<HTMLElement | null>): void {
  const wasOpenRef = useRef(open);

  useEffect(() => {
    const wasOpen = wasOpenRef.current;
    wasOpenRef.current = open;
    if (wasOpen && !open) targetRef.current?.focus();
  }, [open, targetRef]);
}
