// Separate from chat blocking: words such as lon, các, đủ, buổi, chó and Dell
// have legitimate meanings in product reviews and must not be blanket-filtered.
import { REVIEW_EN_PROFANITY, REVIEW_VI_ABBREVIATIONS, REVIEW_VI_ACCENTED, REVIEW_VI_PHRASES } from './review-profanity.words';

const accented = new RegExp(`(?<![\\p{L}\\p{N}])(?:${REVIEW_VI_ACCENTED.join('|')})(?![\\p{L}\\p{N}])`, 'giu');
const separator = '[\\s\\p{P}\\p{S}\\u200B-\\u200D\\uFEFF]{0,3}';
const leet: Record<string, string> = { a: '[a4@]', e: '[e3]', i: '[i1!]', o: '[o0]', s: '[s5$]', t: '[t7]', b: '[b8]' };
function termPattern(term: string): string {
  return term.split(' ').map(word => [...word].map(letter => `${leet[letter] || letter}{1,3}`).join(separator)).join(`${separator}[\\s\\p{P}\\p{S}\\u200B-\\u200D\\uFEFF]*`);
}
function vocabularyPattern(terms: readonly string[]): RegExp {
  // Longest literals first: match a complete phrase before a shorter word.
  const variants = [...new Set(terms)].sort((a, b) => b.length - a.length).map(termPattern);
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${variants.join('|')})(?![\\p{L}\\p{N}])`, 'gu');
}
const vietnamesePattern = vocabularyPattern([...REVIEW_VI_ABBREVIATIONS, ...REVIEW_VI_PHRASES]);
const englishPattern = vocabularyPattern(REVIEW_EN_PROFANITY);
const accentedCandidates = vocabularyPattern(REVIEW_VI_ACCENTED.map(word => word.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd')));

/** Vietnamese: dm -> d*. English: fuck -> fu**. Preserve surrounding text. */
export function maskReviewProfanity(text: string): string {
  const ranges: [number, number, number][] = [];
  for (const match of text.matchAll(accented)) ranges.push([match.index!, match.index! + match[0].length, 1]);
  let normalized = '';
  const offsets: { start: number; end: number }[] = [];
  let position = 0;
  for (const character of text) {
    const start = position;
    position += character.length;
    const folded = character.normalize('NFKD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase();
    if (!folded && offsets.length) offsets[offsets.length - 1].end = position;
    for (const unit of folded) {
      normalized += unit;
      for (let i = 0; i < unit.length; i++) offsets.push({ start, end: position });
    }
  }
  for (const [pattern, keep] of [[vietnamesePattern, 1], [englishPattern, 2]] as const) {
    for (const match of normalized.matchAll(pattern)) {
      ranges.push([offsets[match.index!].start, offsets[match.index! + match[0].length - 1].end, keep]);
    }
  }
  // Also cover decomposed Vietnamese accents without treating unaccented
  // everyday words as profanity.
  for (const match of normalized.matchAll(accentedCandidates)) {
    const start = offsets[match.index!].start;
    const end = offsets[match.index! + match[0].length - 1].end;
    const originalWord = text.slice(start, end).normalize('NFC').replace(/[^\p{L}\p{N}]/gu, '');
    if ([...originalWord.matchAll(accented)].length) ranges.push([start, end, 1]);
  }
  ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const merged: [number, number, number][] = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last && range[0] < last[1]) { last[1] = Math.max(last[1], range[1]); last[2] = Math.min(last[2], range[2]); }
    else merged.push([...range]);
  }
  let result = text;
  for (const [start, end, keep] of merged.reverse()) {
    // "Phò tá" is a normal verb, not an insult.
    if (text.slice(start, end).normalize('NFC').toLowerCase() === 'phò' && /^\s+tá(?![\p{L}\p{N}])/iu.test(text.slice(end).normalize('NFC'))) continue;
    let kept = 0;
    const masked = text.slice(start, end).replace(/[\p{L}\p{N}@!$*]\p{M}*/gu, character => {
      if (kept++ < keep) return character;
      return '*';
    });
    result = result.slice(0, start) + masked + result.slice(end);
  }
  return result;
}
