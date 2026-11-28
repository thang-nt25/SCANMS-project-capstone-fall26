import { useCallback, useRef, useState } from "react";
/** Synchronous lock closes the gap before React renders a disabled button. */
export function useOperation() {
  const lock = useRef(false),
    errorVersion = useRef(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>(null);
  const clearError = useCallback(() => {
    // Ignore late failures from operations whose error was cleared.
    errorVersion.current += 1;
    setError(null);
  }, []);
  const run = async (
    action: () => Promise<unknown>,
    after?: () => void | Promise<unknown>,
  ) => {
    if (lock.current) return;
    lock.current = true;
    const version = errorVersion.current;
    setBusy(true);
    setError(null);
    try {
      await action();
      await after?.();
    } catch (caught) {
      if (version === errorVersion.current) setError(caught);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  return { busy, error, run, clearError };
}
