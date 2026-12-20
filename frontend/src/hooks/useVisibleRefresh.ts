import { useEffect, useRef } from 'react';

/** Refresh visible workspaces without resetting forms or overlapping requests. */
export function useVisibleRefresh(refresh: () => Promise<unknown>, enabled = true, immediate = false) {
  const latest = useRef(refresh);
  latest.current = refresh;
  useEffect(() => {
    if (!enabled) return;
    let running = false;
    let disposed = false;
    const run = async () => {
      if (disposed || running || document.visibilityState === 'hidden') return;
      running = true;
      try { await latest.current(); } catch { /* Keep the last successful view on transient failures. */ }
      finally { running = false; }
    };
    if (immediate) void run();
    const timer = window.setInterval(() => void run(), 5000);
    window.addEventListener('focus', run);
    document.addEventListener('visibilitychange', run);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', run);
      document.removeEventListener('visibilitychange', run);
    };
  }, [enabled, immediate]);
}
