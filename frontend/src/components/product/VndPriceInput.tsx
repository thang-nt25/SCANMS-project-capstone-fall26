import { useLayoutEffect, useRef, useState, type ComponentPropsWithoutRef } from 'react';
import { useMoneyComposition } from '../ui/useMoneyComposition';
import { parseMoneyPaste } from '../ui/moneyPaste';

type Props = Omit<ComponentPropsWithoutRef<'input'>, 'type' | 'inputMode' | 'value' | 'onChange'> & {
  value: string | number;
  onValueChange: (numericValue: string) => void;
};
const digitsOf = (value: string) => value.replace(/\D/g, '');
const group = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const formatValue = (value: string | number) => { const [whole, fraction] = String(value).split('.'); return group(digitsOf(whole)) + (fraction != null ? `,${fraction}` : ''); };

/** Format Vietnamese prices while keeping the model numeric and the caret next
 * to the same digit, including edits across thousands separators. */
export function VndPriceInput({ value, onValueChange, onKeyDown, onBlur, ...props }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const selection = useRef<number | null>(null);
  const [, renderSelection] = useState(0);
  const [editingValue, setEditingValue] = useState<{ formatted: string; canonical: string } | null>(null);
  const formatted = editingValue && ((editingValue.canonical === '' && value === '') || (editingValue.canonical !== '' && value !== '' && Number(editingValue.canonical) === Number(value))) ? editingValue.formatted : formatValue(value);
  useLayoutEffect(() => {
    if (selection.current != null && document.activeElement === input.current) {
      input.current?.setSelectionRange(selection.current, selection.current);
      selection.current = null;
    }
  });
  const ime = useMoneyComposition(formatted, updatePrice);
  return <input {...props} ref={input} type="text" inputMode="numeric" autoComplete="off" {...ime.handlers}
    onPaste={event => {
      props.onPaste?.(event);
      if (event.defaultPrevented || ime.composing.current || props.readOnly) return;
      event.preventDefault();
      const pasted = parseMoneyPaste(event.clipboardData.getData('text'), true);
      if (pasted == null) return;
      const node = event.currentTarget;
      const start = node.selectionStart ?? node.value.length;
      const end = node.selectionEnd ?? start;
      const replacement = pasted.replace('.', ',');
      const next = node.value.slice(0,start) + replacement + node.value.slice(end);
      if (!/^[\d.]+(?:,\d{0,2})?$/.test(next)) return;
      node.setRangeText(replacement,start,end,'end');
      updatePrice(node);
    }}
    onKeyDown={event => {
      if (ime.composing.current || event.nativeEvent.isComposing || event.keyCode === 229) return;
      onKeyDown?.(event);
      if (event.defaultPrevented) return;
      const node = event.currentTarget, pos = node.selectionStart;
      if (pos == null || pos !== node.selectionEnd) return;
      // Skip the separator so Backspace/Delete always removes a digit.
      if (event.key === 'Backspace' && pos > 0 && node.value[pos - 1] === '.') node.setSelectionRange(pos - 1, pos - 1);
      if (event.key === 'Delete' && node.value[pos] === '.') node.setSelectionRange(pos + 1, pos + 1);
    }}
    onBlur={event => { ime.finish(event.currentTarget); setEditingValue(null); onBlur?.(event); }}/>;
  function updatePrice(node: HTMLInputElement) {
      const raw = node.value.normalize('NFKC');
      const before = raw.slice(0, node.selectionStart ?? raw.length).replace(/[^\d,]/g, '').length;
      const [rawWhole, ...fractionParts] = raw.split(',');
      const wholeDigits = digitsOf(rawWhole);
      const whole = wholeDigits.replace(/^0+(?=\d)/, '') || (fractionParts.length ? '0' : '');
      const fraction = fractionParts.length ? digitsOf(fractionParts.join('')).slice(0, 2) : null;
      const canonical = whole + (fraction != null ? `.${fraction}` : '');
      const removedZeros = Math.max(0, wholeDigits.length - whole.length);
      const targetDigit = Math.max(0, before - removedZeros);
      const next = group(whole) + (fraction != null ? `,${fraction}` : '');
      let position = 0, count = 0;
      while (position < next.length && count < targetDigit) { if (/[\d,]/.test(next[position])) count++; position++; }
      selection.current = position;
      setEditingValue({ formatted: next, canonical });
      onValueChange(canonical);
      renderSelection(current => current + 1);
  }
}
