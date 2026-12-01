import { useCallback, useEffect, useState } from 'react';

/**
 * Tracks which fields of an open form the visitor has left, so validation copy appears on
 * blur instead of on every keystroke. State resets when the form closes.
 *
 * Usage:
 *   const { isTouched, markTouched } = useFieldTouched(open);
 *   <Input onBlur={() => markTouched('email')} aria-invalid={invalid && isTouched('email')} />
 */
export function useFieldTouched<K extends string>(open: boolean) {
  const [touched, setTouched] = useState<Partial<Record<K, true>>>({});

  useEffect(() => {
    if (!open) setTouched({});
  }, [open]);

  const markTouched = useCallback((field: K) => {
    setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));
  }, []);

  const isTouched = useCallback((field: K) => touched[field] === true, [touched]);

  return { isTouched, markTouched };
}
