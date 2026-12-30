export interface ProductActiveDealSummary {
  id: string;
  status: string;
  proposedRate: number;
  approvedRate: number | null;
  effectiveRate: number;
  targetOrders?: number | null;
  targetRevenue?: number | null;
  commitmentDays?: number | null;
  commitmentStartedAt?: string | null;
  commitmentEndsAt: string | null;
  createdAt?: string | null;
  isLocked: boolean;
  isExpired?: boolean;
  remainingDays: number | null;
}

const vnDate = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'Asia/Ho_Chi_Minh',
});

export function formatDealDate(iso?: string | null) {
  if (!iso) return null;
  const time = Date.parse(iso);
  return Number.isFinite(time) ? vnDate.format(new Date(time)) : null;
}

export function describeProductDeal(deal: ProductActiveDealSummary) {
  const rateText = `${Number(deal.effectiveRate).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%`;
  const endDate = formatDealDate(deal.commitmentEndsAt);
  if (deal.isLocked) {
    if (deal.status === 'PENDING') {
      return {
        tone: 'pending' as const,
        headline: `Chờ Cửa hàng duyệt ${rateText}`,
        deadline: deal.commitmentDays ? `Thời hạn đề xuất ${deal.commitmentDays} ngày` : 'Chờ duyệt thời hạn',
      };
    }
    if (deal.status === 'PENDING_ADMIN_APPROVAL') {
      return {
        tone: 'pending' as const,
        headline: `Chờ Admin duyệt ${rateText}`,
        deadline: deal.commitmentDays ? `Thời hạn đề xuất ${deal.commitmentDays} ngày` : 'Chờ duyệt thời hạn',
      };
    }
    return {
      tone: 'active' as const,
      headline: `Đang áp dụng ${rateText}`,
      deadline: endDate
        ? `Hạn ${endDate}${deal.remainingDays != null ? ` (Còn ${deal.remainingDays} ngày)` : ''}`
        : deal.commitmentDays
          ? `${deal.commitmentDays} ngày`
          : 'Không giới hạn ngày',
    };
  }
  return {
    tone: 'expired' as const,
    headline: `Thỏa thuận trước: ${rateText}`,
    deadline: endDate ? `Đã hết hạn ${endDate}` : 'Đã hết hạn chỉ tiêu',
  };
}

export function matchProductDealSummary(
  deals: any[],
  productId: string,
  storeId?: string,
): ProductActiveDealSummary | null {
  const nowMs = Date.now();
  const priority = (d: any) => {
    if (d.status === 'APPROVED') {
      return !d.commitmentEndsAt || Date.parse(d.commitmentEndsAt) > nowMs ? 3 : 1;
    }
    if (d.status === 'PENDING' || d.status === 'PENDING_ADMIN_APPROVAL') return 2;
    return 0;
  };
  const matched = (deals || [])
    .filter((d) => {
      if (!d || d.closedAt) return false;
      if (storeId && d.storeId && d.storeId !== storeId) return false;
      const matchesProduct =
        d.scopeType === 'STORE_WIDE' ||
        d.productId === productId ||
        d.product?.id === productId ||
        Boolean(d.scopeProducts?.some((sp: any) => (sp.productId || sp.product?.id) === productId));
      return matchesProduct && priority(d) > 0;
    })
    .sort((a, b) => {
      const pDiff = priority(b) - priority(a);
      if (pDiff !== 0) return pDiff;
      const rateDiff = Number(b.approvedCommissionRate ?? b.proposedCommissionRate ?? 0) - Number(a.approvedCommissionRate ?? a.proposedCommissionRate ?? 0);
      if (rateDiff !== 0) return rateDiff;
      return Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '');
    })[0];
  if (!matched) return null;
  const endsMs = matched.commitmentEndsAt ? Date.parse(matched.commitmentEndsAt) : NaN;
  const isApproved = matched.status === 'APPROVED';
  const isExpired = Boolean(isApproved && Number.isFinite(endsMs) && endsMs <= nowMs);
  const isLocked = isApproved ? !isExpired : true;
  const remainingDays = Number.isFinite(endsMs) && endsMs > nowMs
    ? Math.max(1, Math.ceil((endsMs - nowMs) / (1000 * 3600 * 24)))
    : null;
  return {
    id: matched.id,
    status: matched.status,
    proposedRate: Number(matched.proposedCommissionRate ?? 0),
    approvedRate: matched.approvedCommissionRate != null ? Number(matched.approvedCommissionRate) : null,
    effectiveRate: Number(matched.approvedCommissionRate ?? matched.proposedCommissionRate ?? 0),
    targetOrders: matched.targetOrders ?? null,
    targetRevenue: matched.targetRevenue != null ? Number(matched.targetRevenue) : null,
    commitmentDays: matched.commitmentDays ?? null,
    commitmentStartedAt: matched.commitmentStartedAt ?? null,
    commitmentEndsAt: matched.commitmentEndsAt ?? null,
    createdAt: matched.createdAt ?? null,
    isLocked,
    isExpired,
    remainingDays,
  };
}
