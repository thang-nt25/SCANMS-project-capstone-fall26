import api from './api';

export interface KycProfile {
  id: string;
  userId: string;
  avatarUrl?: string | null;
  idCardNumber?: string;
  taxCode?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
  bio?: string;
  kycStatus: 'UNVERIFIED' | 'VERIFIED' | 'REJECTED';
  tier?: {
    id: string;
    name: string;
    description?: string | null;
    extraBonusPercentage: number;
  };
  socialLinksJson?: {
    frontCardUrl?: string;
    backCardUrl?: string;
    platform?: string;
    channelName?: string;
    channelUrl?: string;
    followerCount?: number;
    channelProofUrl?: string;
    submittedAt?: string;
    rejectionReason?: string;
    [key: string]: any;
  };
  user?: {
    id: string;
    fullName: string;
    email: string;
    phoneNumber?: string;
    avatarUrl?: string | null;
    role?: string;
    socialChannels?: Array<{
      id: string;
      platformName: string;
      channelName: string;
      channelUrl: string;
      followerCount: number;
      isPrimary: boolean;
      status?: string;
    }>;
  };
}

export interface StoreApplication {
  id: string;
  name: string;
  slug: string;
  description?: string;
  isVerified: boolean;
  onboardingStatus: 'DRAFT' | 'PENDING_APPROVAL' | 'NEEDS_INFO' | 'VERIFIED' | 'REJECTED';
  onboardingData?: Partial<ApplyShopData>;
  onboardingSubmittedAt?: string;
  onboardingReviewedAt?: string;
  onboardingReviewNote?: string | null;
  policyShipping?: string; // Địa chỉ kho hàng
  policyReturn?: string;   // JSON giấy tờ pháp lý
  createdAt?: string;
  updatedAt?: string;
  owner?: {
    id: string;
    fullName: string;
    email: string;
    phoneNumber?: string;
    role: string;
  };
}

export interface SocialChannelFormItem {
  id?: string;
  platform: 'TIKTOK' | 'FACEBOOK' | 'YOUTUBE' | 'INSTAGRAM' | 'ZALO' | 'TELEGRAM' | 'THREADS' | 'SHOPEE_VIDEO' | 'LEMON8' | 'OTHER';
  channelName: string;
  channelUrl: string;
  followerCount: number;
  channelProofUrl?: string;
  isPrimary?: boolean;
}

export interface ApplyKolData {
  birthDate?: string;
  idCardNumber: string;
  taxCode?: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountName: string;
  bio?: string;
  frontCardUrl?: string;
  backCardUrl?: string;
  platform?: SocialChannelFormItem['platform'];
  channelName?: string;
  channelUrl?: string;
  followerCount?: number;
  channelProofUrl?: string;
  channels?: SocialChannelFormItem[];
  specialtyCategories?: string[];
  contentStyles?: string[];
}

export interface ApplyShopData {
  shopName: string;
  description?: string;
  warehouseAddress: string;
  businessType: 'INDIVIDUAL' | 'HOUSEHOLD' | 'ENTERPRISE';
  taxCode: string;
  businessLicenseUrl?: string;
  brandAuthorizationUrl?: string;
  contactPhone: string;
  contactEmail: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountName: string;
  idCardNumber?: string;
  frontCardUrl?: string;
  backCardUrl?: string;
}

export interface UpgradeStatusResponse {
  userRole: string;
  kolApplication: {
    id: string;
    status: 'UNVERIFIED' | 'VERIFIED' | 'REJECTED';
    reviewStatus?: 'DRAFT' | 'PENDING_APPROVAL' | 'NEEDS_INFO' | 'VERIFIED' | 'REJECTED';
    rejectionReason?: string | null;
    idCardNumber?: string | null;
    taxCode?: string | null;
    bankName?: string | null;
    bankAccountNumber?: string | null;
    bankAccountName?: string | null;
    bio?: string | null;
    tier?: string;
    totalFollowers: number;
    socialLinksJson?: any;
    channels?: any[];
    submittedAt: string;
    updatedAt: string;
  } | null;
  shopApplication: {
    id: string;
    name: string;
    description?: string | null;
    slug: string;
    isVerified: boolean;
    onboardingStatus: 'DRAFT' | 'PENDING_APPROVAL' | 'NEEDS_INFO' | 'VERIFIED' | 'REJECTED';
    onboardingData?: Partial<ApplyShopData>;
    onboardingReviewNote?: string | null;
    warehouseAddress?: string;
    submittedAt: string;
    updatedAt: string;
  } | null;
}

export interface KycReviewEvent {
  submittedAt?: string;
  profileId?: string;
  id: string;
  applicantName: string;
  status: 'VERIFIED' | 'NEEDS_INFO' | 'REJECTED';
  note: string | null;
  reviewedAt: string;
  reviewerName: string | null;
}

export const kycService = {
  async getMyKyc(options: { forceRefresh?: boolean } = {}): Promise<KycProfile> {
    const res: any = await api.get('/kyc/profile', options.forceRefresh
      ? { headers: { 'x-skip-cache': 'true' } }
      : undefined);
    return res.data;
  },

  async submitKyc(data: {
    birthDate?: string;
    idCardNumber: string;
    taxCode?: string;
    bankName: string;
    bankAccountNumber: string;
    bankAccountName: string;
    bio?: string;
    frontCardUrl?: string;
    backCardUrl?: string;
    channelProofUrl?: string;
    platform?: string;
    channelName?: string;
    channelUrl?: string;
    followerCount?: number;
  }) {
    const res: any = await api.put('/kyc/submit', data);
    return res.data;
  },

  async applyKolUpgrade(data: ApplyKolData) {
    const res: any = await api.post('/kyc/upgrade/kol', data);
    return res.data;
  },

  async getMyUpgradeStatus(forceRefresh = false): Promise<UpgradeStatusResponse> {
    const res: any = await api.get('/kyc/upgrade/my-status', forceRefresh ? { headers: { 'x-skip-cache': 'true' } } : undefined);
    return res.data;
  },

  async getPendingKyc(): Promise<KycProfile[]> {
    const res: any = await api.get('/kyc/admin/pending');
    return res.data;
  },

  async getUpgradeApplications(): Promise<{
    kolApplications: KycProfile[];
    shopApplications: StoreApplication[];
  }> {
    const res: any = await api.get('/kyc/admin/applications');
    return res.data;
  },

  async getKolReviewHistory(): Promise<KycReviewEvent[]> {
    const res = await api.get('/kyc/admin/review-history');
    return res.data;
  },

  async getKolReviewDetail(id: string): Promise<{ profile: (KycProfile & { updatedAt?: string }) | null; source: 'CURRENT_PROFILE' }> {
    const res = await api.get(`/kyc/admin/review-history/${encodeURIComponent(id)}`);
    return res.data;
  },

  async reviewKyc(profileId: string, status: 'VERIFIED' | 'REJECTED', note?: string) {
    const res: any = await api.patch(`/kyc/admin/${profileId}/review`, { status, note });
    return res.data;
  },

  async reviewKolApplication(
    profileId: string,
    status: 'VERIFIED' | 'NEEDS_INFO' | 'REJECTED',
    note?: string,
    requestedItems?: string[],
    channelRubric?: {
      ownerAndFollowerMatched?: boolean;
      avgViews?: number;
      engagementTier?: 'HIGH' | 'HEALTHY' | 'LOW' | 'UNKNOWN';
      growthClean?: boolean;
      note?: string;
    },
  ) {
    const res: any = await api.patch(`/kyc/admin/kol/${profileId}/review`, {
      status,
      note,
      requestedItems,
      ...(channelRubric ? { channelRubric } : {}),
    });
    return res.data;
  },

  async reviewShopApplication(
    storeId: string,
    status: 'VERIFIED' | 'NEEDS_INFO' | 'REJECTED',
    note?: string,
  ) {
    const res: any = await api.patch(`/kyc/admin/shop/${storeId}/review`, { status, note });
    return res.data;
  },
};

export type ReviewRules = {
  version:string; age:number; followers:number; channels:number; platforms:string[];
  reminders:boolean; retryAllowed?:boolean; retryAfter?:number; bank:boolean; proof:boolean; phone:boolean; hours:number; retry:boolean;
  supplement:boolean; supplementDays:number; retryDays:number;
};
export type PolicyData = {
  active:ReviewRules; platforms:string[];
  history:{rules:ReviewRules; author:string; reason:string; starts:string; createdAt:string}[];
};
export async function readPolicy():Promise<ReviewRules> {
  return (await api.get('/kyc/policy',{headers:{'x-skip-cache':'true'}})).data;
}
export async function policyHistory():Promise<PolicyData> {
  return (await api.get('/kyc/admin/policy',{headers:{'x-skip-cache':'true'}})).data;
}
export async function savePolicy({version,...rules}:ReviewRules,reason:string,starts?:string):Promise<PolicyData> {
  return (await api.post('/kyc/admin/policy',{...rules,reason,starts})).data;
}
