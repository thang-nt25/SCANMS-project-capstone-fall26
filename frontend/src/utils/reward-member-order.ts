interface RewardRow {
  name: string;
  validRevenue: string | null;
  eligible?: boolean;
  error?: string | null;
  status?: string;
  grant?: { status: string } | null;
}

/** Put completed rewards first, followed by verified KPI achievements. */
export function sortRewardMembers<T extends RewardRow>(members: readonly T[]): T[] {
  const priority = (row: T) => {
    const status = row.grant?.status ?? row.status;
    if (status === 'PAID') return 0;
    if (!row.error && row.validRevenue !== null && row.eligible) return 1;
    if (status === 'APPROVED' || status === 'PENDING') return 2;
    return 3;
  };
  return [...members].sort((a, b) => priority(a) - priority(b)
    || Number(b.validRevenue ?? 0) - Number(a.validRevenue ?? 0)
    || a.name.localeCompare(b.name, 'vi'));
}
