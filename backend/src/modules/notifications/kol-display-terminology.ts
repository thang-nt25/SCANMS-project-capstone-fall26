/** Presentation only: keep persisted notification records and metadata intact. */
export function kolDisplayTerminology(value: string): string {
  return value
    .replace(/\b(?:KOL\s*\/\s*KOC|KOC\s*\/\s*KOL|KOL hoặc KOC)\b/gi, 'KOL')
    .replace(/\bKOC\b/gi, 'KOL');
}
