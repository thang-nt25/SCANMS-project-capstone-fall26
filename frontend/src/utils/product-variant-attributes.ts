export function normalizeVariantAttributes(
  variant: { name: string; attributes?: Record<string, unknown>; tier1Value?: string; tier2Value?: string },
  primaryKey: string,
  secondaryKey: string,
): Record<string, string> {
  const attributes = Object.fromEntries(
    Object.entries(variant.attributes ?? {}).flatMap(([key, value]) =>
      typeof value === 'string' && value.trim() ? [[key, value.trim()]] : [],
    ),
  );
  attributes[primaryKey] = variant.tier1Value?.trim() || attributes[primaryKey] || variant.name.trim();
  if (variant.tier2Value?.trim()) {
    attributes[secondaryKey === primaryKey ? 'specification' : secondaryKey] = variant.tier2Value.trim();
  }
  return attributes;
}
