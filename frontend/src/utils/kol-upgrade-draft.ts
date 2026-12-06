/** Unowned legacy drafts must never be loaded for a newly signed-in account. */
export function kolUpgradeDraftKey(userId: string | null | undefined): string | null {
  return userId ? `scanms_kol_upgrade_draft:${userId}` : null;
}
