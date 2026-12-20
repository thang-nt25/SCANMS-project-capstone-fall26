export type EngagementTier = 'HIGH' | 'HEALTHY' | 'LOW' | 'UNKNOWN';
export type ChannelVerificationStatus = 'EKYC_VERIFIED' | 'EKYC_PENDING' | 'EKYC_FLAGGED';

export interface ChannelRubric {
  ownerAndFollowerMatched: boolean;
  avgViews?: number | null;
  engagementTier: EngagementTier;
  growthClean: boolean;
  status: ChannelVerificationStatus;
  reviewedAt?: string;
  reviewerId?: string;
  note?: string;
}

export interface ChannelRubricInput {
  ownerAndFollowerMatched?: boolean;
  avgViews?: number | null;
  engagementTier?: EngagementTier;
  growthClean?: boolean;
  note?: string;
}

const VALID_TIERS: readonly EngagementTier[] = ['HIGH', 'HEALTHY', 'LOW', 'UNKNOWN'];

export function deriveRubricStatus(input: ChannelRubricInput): ChannelVerificationStatus {
  if (input.growthClean === false || input.ownerAndFollowerMatched === false) {
    return 'EKYC_FLAGGED';
  }
  if (input.ownerAndFollowerMatched === true && input.growthClean === true) {
    return 'EKYC_VERIFIED';
  }
  return 'EKYC_PENDING';
}

export function parseChannelRubric(socialLinksJson: unknown): ChannelRubric {
  const defaultRubric: ChannelRubric = {
    ownerAndFollowerMatched: false,
    avgViews: null,
    engagementTier: 'UNKNOWN',
    growthClean: true,
    status: 'EKYC_PENDING',
  };
  if (!socialLinksJson || typeof socialLinksJson !== 'object' || Array.isArray(socialLinksJson)) {
    return defaultRubric;
  }
  const raw = (socialLinksJson as Record<string, unknown>).channelRubric;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return defaultRubric;
  }
  const rec = raw as Record<string, unknown>;
  const tier = VALID_TIERS.includes(rec.engagementTier as EngagementTier)
    ? (rec.engagementTier as EngagementTier)
    : 'UNKNOWN';
  const avgViews =
    typeof rec.avgViews === 'number' && Number.isFinite(rec.avgViews) && rec.avgViews >= 0
      ? Math.round(rec.avgViews)
      : null;
  const ownerAndFollowerMatched = Boolean(rec.ownerAndFollowerMatched);
  const growthClean = rec.growthClean !== false;
  const status: ChannelVerificationStatus =
    rec.status === 'EKYC_VERIFIED' || rec.status === 'EKYC_FLAGGED' || rec.status === 'EKYC_PENDING'
      ? rec.status
      : deriveRubricStatus({ ownerAndFollowerMatched, growthClean });
  return {
    ownerAndFollowerMatched,
    avgViews,
    engagementTier: tier,
    growthClean,
    status,
    reviewedAt: typeof rec.reviewedAt === 'string' ? rec.reviewedAt : undefined,
    reviewerId: typeof rec.reviewerId === 'string' ? rec.reviewerId : undefined,
    note: typeof rec.note === 'string' ? rec.note : undefined,
  };
}

export function mergeChannelRubric(
  existingJson: unknown,
  input: ChannelRubricInput,
  reviewerId: string,
  now = new Date(),
): Record<string, unknown> {
  const base =
    existingJson && typeof existingJson === 'object' && !Array.isArray(existingJson)
      ? { ...(existingJson as Record<string, unknown>) }
      : {};
  const previous = parseChannelRubric(base);
  const ownerAndFollowerMatched =
    input.ownerAndFollowerMatched ?? previous.ownerAndFollowerMatched;
  const growthClean = input.growthClean ?? previous.growthClean;
  const engagementTier = input.engagementTier ?? previous.engagementTier;
  const avgViews =
    input.avgViews === undefined ? previous.avgViews : input.avgViews === null ? null : Math.max(0, Math.round(input.avgViews));
  const rubric: ChannelRubric = {
    ownerAndFollowerMatched,
    avgViews,
    engagementTier,
    growthClean,
    status: deriveRubricStatus({ ownerAndFollowerMatched, growthClean }),
    reviewedAt: now.toISOString(),
    reviewerId,
    ...(input.note !== undefined ? { note: input.note.trim().slice(0, 300) } : {}),
  };
  return { ...base, channelRubric: rubric };
}

/** Small bounded adjustment to Trust based on manual eKYC 4-criteria Rubric. */
export function rubricTrustDelta(rubric: ChannelRubric): number {
  if (rubric.status === 'EKYC_FLAGGED') return -15;
  if (rubric.status !== 'EKYC_VERIFIED') return 0;
  if (rubric.engagementTier === 'HIGH') return 5;
  if (rubric.engagementTier === 'HEALTHY') return 2;
  if (rubric.engagementTier === 'LOW') return -5;
  return 0;
}
