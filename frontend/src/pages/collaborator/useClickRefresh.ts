import { useEffect } from 'react';

// Refetch immediately, then recheck after asynchronous click processing.
export function useClickRefresh(enabled: boolean, refetch: (options: { cancelRefetch: boolean }) => Promise<unknown>) {
  useEffect(() => {
    if (!enabled) return;
    let followUp: number | undefined;
    let last = -Infinity;
    let generation = 0;
    const refresh = async (id: number, step = 0) => {
      if (document.hidden || id !== generation) return;
      await refetch({ cancelRefetch: false });
      if (id !== generation || document.hidden || step >= 2) return;
      followUp = window.setTimeout(() => void refresh(id, step + 1), step ? 1500 : 350);
    };
    const resume = () => {
      if (document.hidden) {
        clearTimeout(followUp);
        generation++;
        last = -Infinity;
        return;
      }
      const now = performance.now();
      if (now - last < 200) return;
      last = now;
      clearTimeout(followUp);
      void refresh(++generation);
    };
    window.addEventListener('focus', resume);
    document.addEventListener('visibilitychange', resume);
    return () => {
      generation++;
      window.removeEventListener('focus', resume);
      document.removeEventListener('visibilitychange', resume);
      clearTimeout(followUp);
    };
  }, [enabled, refetch]);
}

