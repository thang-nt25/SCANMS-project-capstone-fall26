export type PayoutStatus = "PENDING" | "PROCESSING" | "APPROVED" | "REJECTED";

export interface WalletSummary {
  cooperationStores?: {
    storeId: string;
    storeName: string;
    logoUrl: string | null;
    status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'BLOCKED';
    requestedByKol: boolean;
    availableBalance: string;
    pendingBalance: string;
    hasWallet: boolean;
    conditionalDealEscrowBalance?: string;
  }[];
  stores: {
    storeId: string;
    storeName: string;
    pendingBalance: string;
    availableBalance: string;
    isActive: boolean;
    conditionalDealEscrowBalance?: string;
  }[];
  unallocatedAvailableBalance: string;
  unallocatedPendingBalance: string;
  pendingBalance: string;
  availableBalance: string;
  shoppingBalance?: string;
  conditionalDealEscrowBalance?: string;
  dealBalanceConsistency?: { allocatedBalance: string; requiresReview: boolean };
  lockedPayoutBalance?: string;
  earningsReviewRequired?: boolean;
  activeDeals?: {
    id: string;
    storeId: string;
    store: { id: string; name: string; logoUrl?: string | null };
    product: { id: string; title: string; imageUrl?: string | null };
    proposedCommissionRate: number;
    approvedCommissionRate: number;
    bonusRate: number;
    targetOrders?: number | null;
    targetRevenue?: number | null;
    commitmentStartedAt?: string | null;
    commitmentEndsAt?: string | null;
  }[];
  balanceConsistency?: {
    requiresReview: boolean;
    allocatedAvailableBalance: string;
    allocatedPendingBalance: string;
    unallocatedAvailableBalance: string;
    unallocatedPendingBalance: string;
  };
  minimumWithdrawalAmount: string;
  withdrawalTaxPolicy: { threshold: string; rate: string; policy?: string; month?: string; monthlyGross?: string; brackets?: { ceiling: string | null; rate: string }[] };
  kycStatus: "UNVERIFIED" | "VERIFIED" | "REJECTED";
  canWithdraw: boolean;
  bankAccount: {
    bankName: string;
    maskedAccountNumber: string;
    accountName: string;
  } | null;
}

export interface WithdrawalRequest {
  bankRefCode?: string | null;
  transferProvider?: string | null;
  storeId: string | null;
  store: { name: string } | null;
  batchId: string | null;
  id: string;
  amount: string;
  taxAmount: string;
  operatingFeeAmount?: string;
  netAmount: string;
  taxCalculated: boolean;
  status: PayoutStatus;
  createdAt: string;
  processedAt: string | null;
  rejectedReason?: string | null;
  refundedAmount?: string | null;
}

export interface WithdrawalHistory {
  requests: WithdrawalRequest[];
  total: number;
  page: number;
  limit: number;
}

export interface PayosWalletTopUp {
  id: string;
  orderCode: number;
  amount: number;
  status: 'CREATING' | 'PENDING' | 'UNDERPAID' | 'PROCESSING' | 'PAID' | 'CANCELLED' | 'EXPIRED' | 'FAILED';
  paymentLinkId: string | null;
  checkoutUrl: string | null;
  qrCode: string | null;
  bin: string | null;
  accountNumber: string | null;
  accountName: string | null;
  description: string | null;
  expiresAt: string;
  paidAt: string | null;
}

export interface LedgerEntry {
  id: string;
  transactionType:
    | "COMMISSION_PENDING"
    | "COMMISSION_APPROVED"
    | "PAYOUT_WITHDRAW"
    | "REVERSAL"
    | "PAYOUT_REJECT_REFUND";
  balanceBucket: "AVAILABLE" | "PENDING" | "SHOPPING";
  amount: string;
  balanceBefore: string;
  balanceAfter: string;
  referenceId: string | null;
  referenceType: string | null;
  referenceDetails?: {
    withdrawalStatus?: 'PENDING' | 'PROCESSING' | 'APPROVED' | 'REJECTED';
    processedAt?: string | null;
      topUpCode?: string;
    storeName: string | null;
    orderId: string | null;
    orderCode: string | null;
    period: string | null;
  } | null;
  createdAt: string;
}

export interface LedgerHistory {
  entries: LedgerEntry[];
  total: number;
  page: number;
  limit: number;
}
