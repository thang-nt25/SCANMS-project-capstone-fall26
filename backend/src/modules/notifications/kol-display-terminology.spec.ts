import { kolDisplayTerminology } from './kol-display-terminology';

describe('KOL display terminology', () => {
  it.each([
    ['Mã ưu đãi KOC', 'Mã ưu đãi KOL'],
    ['Đối tác KOL/KOC', 'Đối tác KOL'],
    ['KOL / KOC tiếp thị', 'KOL tiếp thị'],
    ['KOC/KOL', 'KOL'],
    ['KOL hoặc KOC', 'KOL'],
    ['Koc được duyệt', 'KOL được duyệt'],
    ['Mã KOC10 · 200.000 ₫', 'Mã KOC10 · 200.000 ₫'],
    ['KOC_REQUEST / https://example.com/koc10', 'KOC_REQUEST / https://example.com/koc10'],
  ])('normalizes labels while preserving identifiers: %s', (input, expected) => {
    expect(kolDisplayTerminology(input)).toBe(expected);
  });
});
