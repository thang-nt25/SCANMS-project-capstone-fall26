import { useState, type ComponentPropsWithoutRef } from 'react';
import { useMoneyComposition } from '../ui/useMoneyComposition';
import { parseMoneyPaste } from '../ui/moneyPaste';

type TopUpAmountInputProps = Omit<
  ComponentPropsWithoutRef<'input'>,
  'type' | 'inputMode' | 'value' | 'onChange'
> & {
  value: string;
  onAmountChange: (amount: string) => void;
  digitLimit?: number;
  decimals?: boolean;
};

function formatAmount(value: string) {
  const [whole, fraction] = value.split('.');
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (fraction ? ',' + fraction : '');
}

export default function TopUpAmountInput({
  value,
  onAmountChange,
  digitLimit,
  decimals = false,
  onFocus,
  onBlur,
  ...props
}: TopUpAmountInputProps) {
  const [editing, setEditing] = useState(false);
  const [cleared, setCleared] = useState(false);
  const ime = useMoneyComposition(editing || props.pattern ? (cleared && value === '0' ? '' : value) : formatAmount(value), field => {
    const raw = field.value.normalize('NFKC');
    const digits = decimals ? raw.replace(',', '.').replace(/[^\d.]/g,'') : raw.replace(/\D/g, '').slice(0, digitLimit);
    setCleared(!digits);
    onAmountChange(digits);
  });

  return (
    <input
      {...props}
      type="text"
      inputMode={decimals ? 'decimal' : 'numeric'}
      autoComplete="off"
      {...ime.handlers}
      onPaste={event => {
        props.onPaste?.(event);
        if (event.defaultPrevented || ime.composing.current || props.readOnly) return;
        event.preventDefault();
        const field = event.currentTarget;
        const pasted = parseMoneyPaste(event.clipboardData.getData('text'), decimals);
        if (pasted == null) return;
        const start = field.selectionStart ?? field.value.length;
        const next = field.value.slice(0,start) + pasted + field.value.slice(field.selectionEnd ?? start);
        if ((digitLimit && next.length > digitLimit) || (decimals && !/^\d{1,13}(?:\.\d{0,2})?$/.test(next))) return;
        field.setRangeText(pasted, start, field.selectionEnd ?? start, 'end');
        setCleared(false);
        onAmountChange(next);
      }}
      onFocus={event => { setEditing(true); onFocus?.(event); }}
      onBlur={event => { ime.finish(event.currentTarget); setEditing(false); setCleared(false); onBlur?.(event); }}
    />
  );
}
