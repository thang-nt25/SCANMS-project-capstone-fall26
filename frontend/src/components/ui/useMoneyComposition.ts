import { useRef, useState, type ChangeEvent, type CompositionEvent } from 'react';

// While an IME owns the selection, echo its text verbatim. Formatting or moving
// the caret here can make the IME replay the last character.
export function useMoneyComposition(display: string, commit: (field: HTMLInputElement) => void) {
  const composing = useRef(false);
  const [draft, setDraft] = useState<string | null>(null);
  function finish(field: HTMLInputElement) {
    if (!composing.current) return;
    composing.current = false;
    setDraft(null);
    commit(field);
  }
  return {
    composing, finish,
    handlers: {
      value: draft ?? display,
      onCompositionStart(event: CompositionEvent<HTMLInputElement>) {
        composing.current = true;
        setDraft(event.currentTarget.value);
      },
      onCompositionEnd(event: CompositionEvent<HTMLInputElement>) {
        finish(event.currentTarget);
      },
      onChange(event: ChangeEvent<HTMLInputElement>) {
        if (composing.current || (event.nativeEvent as InputEvent).isComposing) {
          composing.current = true;
          setDraft(event.currentTarget.value);
        } else commit(event.currentTarget);
      },
    },
  };
}
