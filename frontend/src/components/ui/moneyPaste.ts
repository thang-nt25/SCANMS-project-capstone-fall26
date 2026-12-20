/** Parse complete pasted amounts, never concatenate a fractional part into VND. */
export function parseMoneyPaste(text: string, decimals: boolean): string | null {
  const value = text.normalize('NFKC').replace(/\s/g,'').replace(/^(?:VND|₫|đ)|(?:VND|₫|đ)$/gi,'');
  const match = /^(\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))?$/.exec(value)
    ?? /^(\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$/.exec(value)
    ?? /^(\d+)(?:[.,](\d{1,2}))?$/.exec(value);
  if (!match || (!decimals && Number(match[2] || 0) !== 0)) return null;
  return match[1].replace(/[.,]/g,'') + (decimals && match[2] ? '.' + match[2] : '');
}
