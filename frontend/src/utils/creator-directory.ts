export const NEW_CREATOR_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

export function creatorJoinedTime(creator: { collaboratorJoinedAt?: string | null }) {
  return creator.collaboratorJoinedAt ? Date.parse(creator.collaboratorJoinedAt) : NaN;
}

export function isNewCreator(creator: { collaboratorJoinedAt?: string | null }, now = Date.now()) {
  const joined = creatorJoinedTime(creator);
  return Number.isFinite(joined) && joined <= now && joined >= now - NEW_CREATOR_WINDOW_MS;
}

export function newestCreatorsFirst<T extends { collaboratorJoinedAt?: string | null }>(creators: T[]) {
  return [...creators].sort((a, b) =>
    (creatorJoinedTime(b) || 0) - (creatorJoinedTime(a) || 0));
}
