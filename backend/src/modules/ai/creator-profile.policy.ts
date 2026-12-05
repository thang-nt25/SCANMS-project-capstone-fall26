/** Only public marketing evidence enters the local model. Never serialize the
 * entire profile JSON: it can also contain account/policy metadata. */
export function creatorSpecialtyCategories(json: unknown): string[] {
  if (!json || typeof json !== 'object' || Array.isArray(json)) return [];
  const { specialtyCategories } = json as Record<string, unknown>;
  return Array.isArray(specialtyCategories)
    ? specialtyCategories
        .filter((category): category is string => typeof category === 'string' && Boolean(category.trim()))
        .map((category) => category.trim())
        .slice(0, 20)
    : [];
}

export function creatorProfileText(creator: {
  collaboratorProfile?: {
    bio?: string | null;
    socialLinksJson?: unknown;
  } | null;
  socialChannels: Array<{ channelName?: string | null }>;
}) {
  const json = creator.collaboratorProfile?.socialLinksJson;
  const tags =
    json && typeof json === 'object' && !Array.isArray(json)
      ? (json as Record<string, unknown>).tags
      : [];
  return [
    ...creatorSpecialtyCategories(json),
    creator.collaboratorProfile?.bio,
    ...creator.socialChannels.map((channel) => channel.channelName),
    ...(Array.isArray(tags)
      ? tags
          .filter((tag): tag is string => typeof tag === 'string')
          .slice(0, 20)
      : []),
  ]
    .filter(
      (value): value is string =>
        typeof value === 'string' && Boolean(value.trim()),
    )
    .join(' · ')
    .normalize('NFC')
    .slice(0, 2000);
}
