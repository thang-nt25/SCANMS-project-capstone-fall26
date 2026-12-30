import { readStoreCommissionPolicy, storeStandardRate, assertDealRate } from '../commissions/store-commission-policy';
import { readCommissionSettings } from '../commissions/commission-settings';
import { resolvePublicAppUrl } from '../../common/public-app-url';
import { createDealProposal } from './deal-proposal-creation';
import { activeDealMap, sameDealScope } from './deal-scope.policy';
import { eligibleRevenue, evaluateRevenueKpi } from './deal-kpi.policy';
import { dealCursorWhere, encodeDealCursor } from './deal-cursor';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  CommissionStatus,
  CouponStatus,
  DealBonusStatus,
  ExclusiveDealScope,
  ExclusiveDealStatus,
  Prisma,
  TransactionType,
  UserRole,
  WalletBalanceBucket,
} from '@prisma/client';
import { WalletsService } from '../wallets/wallets.service';
import { PrismaService } from '../../core/database/prisma.service';
import {
  CacheService,
  NOOP_CACHE_SERVICE,
} from '../../core/cache/cache.service';
import { ChatGateway } from '../chat/chat.gateway';
import { ReferralLinksService } from '../referral-links/referral-links.service';
import { CreateExclusiveDealDto } from './dto/create-exclusive-deal.dto';
import { CreateShopDealOfferDto } from './dto/create-shop-deal-offer.dto';
import { TerminateExclusiveDealDto } from './dto/terminate-exclusive-deal.dto';
import { ApproveExclusiveDealDto } from './dto/approve-exclusive-deal.dto';
import { managedStoreWhere } from '../../common/policies/store-access.policy';
import { assertApprovedCooperation } from '../../common/policies/cooperation.policy';
import { InviteExclusiveDealDto } from './dto/invite-exclusive-deal.dto';
import {
  couponTerms,
  decideExclusiveDeal,
  lockDealPair,
} from './exclusive-deal-activation';
import {
  dealOrderWhere,
  DEAL_SETTLEMENT_DAYS,
  dealWindow,
  evaluateDealKpi,
  KpiDeal,
  validateDealKpi,
} from './deal-kpi.policy';
import { tierBonusByName } from '../commissions/commission-policy';

@Injectable()
export class AffiliateDealsService {
  private vipVoucherCode(
    proposalId: string,
    kolName: string,
    discountPercent: number,
  ) {
    const brand =
      kolName
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .replace(/[^A-Za-z]/g, '')
        .toUpperCase()
        .slice(0, 8) || 'KOL';
    return `${brand}${discountPercent}${proposalId.replace(/-/g, '').slice(0, 10).toUpperCase()}`.slice(
      0,
      20,
    );
  }
  constructor(
    private readonly prisma: PrismaService,
    private readonly chatGateway: ChatGateway,
    private readonly referralLinksService: ReferralLinksService,
    private readonly cache: CacheService = NOOP_CACHE_SERVICE,
    @Optional() private readonly walletsService?: WalletsService,
  ) {}

  private async attachIndustryPolicy<
    T extends {
      storeId: string;
      store?: { categoryName?: string | null };
      collaborator?: { collaboratorProfile?: { tier?: { name?: string | null } | null } | null } | null;
    },
  >(rows: T[]) {
    if (typeof this.prisma.auditLog?.findMany !== 'function') return rows;
    const policies = new Map<string, ReturnType<typeof readStoreCommissionPolicy>>();
    return Promise.all(
      rows.map(async (row) => {
        if (!policies.has(row.storeId)) {
          policies.set(
            row.storeId,
            readStoreCommissionPolicy(this.prisma, {
              id: row.storeId,
              categoryName: row.store?.categoryName,
            }),
          );
        }
        const policy = await policies.get(row.storeId)!;
        const tierName = row.collaborator?.collaboratorProfile?.tier?.name ?? '';
        return {
          ...row,
          publicCommissionRate: storeStandardRate(policy, tierName),
          baseIndustryRate: policy.baseRate,
          approvalThreshold: policy.approvalThreshold,
          maxRate: policy.maxRate,
          maxVoucherRate: policy.maxVoucherRate,
          policyVersion: policy.version,
        };
      }),
    );
  }
  private isSystemReviewer(role: UserRole) {
    return role === UserRole.SYSTEM_ADMIN || role === UserRole.SYSTEM_MANAGER;
  }

  private async calculateProgress(deal: KpiDeal, db: any = this.prisma) {
    const commissionPolicy =
      deal.storeId &&
      typeof db?.store?.findUnique === 'function' &&
      typeof db?.auditLog?.findMany === 'function'
        ? await readStoreCommissionPolicy(db, deal.storeId).catch(() =>
            readCommissionSettings(this.prisma),
          )
        : await readCommissionSettings(this.prisma);
    deal = { ...deal, baseRate: commissionPolicy.baseRate, maxRate: commissionPolicy.maxRate };
    // Older approved deals have a commitment window but no persisted settlement end.
    if (!deal.settlementEndsAt && deal.commitmentEndsAt) {
      deal = { ...deal, settlementEndsAt: new Date(deal.commitmentEndsAt.getTime() + DEAL_SETTLEMENT_DAYS * 86400000) };
    }
    if (deal.scopeType === 'SELECTED_PRODUCTS' && !deal.scopeProducts) {
      deal = { ...deal, scopeProducts: await db.exclusiveDealProduct.findMany({ where: { proposalId: deal.id }, select: { productId: true } }) };
    }
    if (
      deal.tierBonus === undefined &&
      deal.collaboratorId &&
      typeof db.collaboratorProfile?.findUnique === 'function'
    ) {
      const profile = await db.collaboratorProfile.findUnique({
        where: { userId: deal.collaboratorId },
        select: {
          tier: { select: { name: true, extraBonusPercentage: true } },
        },
      });
      const tier = profile?.tier;
      const tierBonus = tier?.name
        ? tierBonusByName(tier.name, commissionPolicy)
        : Number(tier?.extraBonusPercentage || 0);
      deal = { ...deal, tierBonus };
    }
    if (
      !deal.targetOrders &&
      deal.targetRevenue &&
      (!deal.commitmentStartedAt ||
        !deal.commitmentEndsAt ||
        !deal.settlementEndsAt)
    )
      return evaluateRevenueKpi(deal, 0, 0);
    if (
      !deal.targetOrders &&
      deal.targetRevenue &&
      deal.commitmentStartedAt &&
      deal.commitmentEndsAt &&
      deal.settlementEndsAt
    ) {
      if (deal.scopeType === 'SELECTED_PRODUCTS' && !deal.scopeProducts)
        deal = {
          ...deal,
          scopeProducts: await db.exclusiveDealProduct.findMany({
            where: { proposalId: deal.id },
            select: { productId: true },
          }),
        };
      const orders = await db.order.findMany({
        where: {
          ...dealOrderWhere(deal),
          status: {
            in: [
              'COMPLETED',
              'PENDING',
              'SHIPPING',
              'DELIVERED',
              'RETURN_REQUESTED',
              'DISPUTED',
            ],
          },
        },
        include: {
          orderItems: {
            include: { referralLink: { select: { collaboratorId: true } } },
          },
        },
        orderBy: { createdAt: 'desc' },
      });
      const valid = orders.filter(
        (order: any) =>
          (order.status === 'COMPLETED' || order.status === 'DELIVERED') &&
          Number(order.refundedAmount || 0) === 0 &&
          (order.completedAt || order.deliveredAt) &&
          (order.completedAt || order.deliveredAt) <=
            new Date(Math.min(Date.now(), deal.settlementEndsAt!.getTime())),
      );
      const pending = orders.filter((order: any) => !valid.includes(order));
      const ordersBreakdown = orders.slice(0, 30).map((order: any) => ({
        orderId: order.id,
        orderCode: order.externalOrderSn || order.id?.slice(0, 8),
        createdAt: order.createdAt,
        status: order.status,
        goodsAmount: Math.round(eligibleRevenue(order, deal, true)),
        qualified: valid.includes(order),
      }));
      const revenueProgress = await this.recordedDealAmounts(evaluateRevenueKpi(
        deal,
        valid.reduce(
          (sum: number, order: any) => sum + eligibleRevenue(order, deal),
          0,
        ),
        pending.reduce(
          (sum: number, order: any) => sum + eligibleRevenue(order, deal),
          0,
        ),
        valid.length,
        pending.length,
        new Date(),
        valid.reduce((sum: number, order: any) => sum + eligibleRevenue(order, deal, true), 0),
      ), deal, db);
      return { ...revenueProgress, ordersBreakdown };
    }
    if (
      !deal.targetOrders ||
      !deal.commitmentStartedAt ||
      !deal.commitmentEndsAt ||
      !deal.settlementEndsAt
    )
      return evaluateDealKpi(deal, 0, 0);
    const where = dealOrderWhere(deal);
    const deadline = new Date(
      Math.min(Date.now(), deal.settlementEndsAt.getTime()),
    );
    const [completed, pending, completedOrdersData, windowOrdersData] = await Promise.all([
      db.order.count({
        where: {
          ...where,
          status: { in: ['COMPLETED', 'DELIVERED'] },
          refundedAmount: 0,
          OR: [
            { completedAt: { lte: deadline } },
            { deliveredAt: { lte: deadline } },
          ],
        },
      }),
      db.order.count({
        where: {
          ...where,
          status: {
            in: ['PENDING', 'SHIPPING', 'RETURN_REQUESTED', 'DISPUTED'],
          },
        },
      }),
      typeof db?.order?.findMany === 'function'
        ? db.order.findMany({
            where: {
              ...where,
              status: { in: ['COMPLETED', 'DELIVERED'] },
              refundedAmount: 0,
              OR: [
                { completedAt: { lte: deadline } },
                { deliveredAt: { lte: deadline } },
              ],
            },
            select: {
              id: true,
              externalOrderSn: true,
              createdAt: true,
              status: true,
              attributedCollaboratorId: true,
              orderItems: {
                select: { productId: true, unitPrice: true, quantity: true, referralLinkId: true, referralLink: { select: { collaboratorId: true } } },
              },
            },
            orderBy: { createdAt: 'desc' },
          })
        : Promise.resolve([]),
      typeof db?.order?.findMany === 'function'
        ? db.order.findMany({
            where: {
              ...where,
              status: { in: ['PENDING', 'SHIPPING', 'RETURN_REQUESTED', 'DISPUTED'] },
            },
            select: {
              id: true,
              externalOrderSn: true,
              createdAt: true,
              status: true,
              attributedCollaboratorId: true,
              orderItems: {
                select: { productId: true, unitPrice: true, quantity: true, referralLinkId: true, referralLink: { select: { collaboratorId: true } } },
              },
            },
            orderBy: { createdAt: 'desc' },
            take: 15,
          })
        : Promise.resolve([]),
    ]);
    let validSales = 0;
    const completedRows = (completedOrdersData || []).slice(0, 20).map((order: any) => {
      const goodsAmount = eligibleRevenue(order, deal, true);
      validSales += goodsAmount;
      return {
        orderId: order.id,
        orderCode: order.externalOrderSn || order.id?.slice(0, 8),
        createdAt: order.createdAt,
        status: order.status,
        goodsAmount: Math.round(goodsAmount),
        qualified: true,
      };
    });
    for (const order of (completedOrdersData || []).slice(20)) {
      validSales += eligibleRevenue(order, deal, true);
    }
    const pendingRows = (windowOrdersData || []).map((order: any) => ({
      orderId: order.id,
      orderCode: order.externalOrderSn || order.id?.slice(0, 8),
      createdAt: order.createdAt,
      status: order.status,
      goodsAmount: Math.round(eligibleRevenue(order, deal, true)),
      qualified: false,
    }));
    const progressResult = await this.recordedDealAmounts(evaluateDealKpi(deal, completed, pending, new Date(), validSales), deal, db);
    return {
      ...progressResult,
      ...(typeof db?.order?.findMany === 'function'
        ? { ordersBreakdown: [...completedRows, ...pendingRows].slice(0, 30) }
        : {}),
    };
  }

  /** Financial totals use the rate and refund adjustments saved on each commission.
   * KPI counts still follow the commitment window; a tier change never reprices history. */
  private async recordedDealAmounts<T extends { baseCommissionEarned: number; vipRebateEscrow: number }>(progress: T, deal: KpiDeal, db: any): Promise<T> {
    if (!deal.id || typeof db.commission?.findMany !== 'function') return progress;
    const commissions = await db.commission.findMany({
      where: { dealProposalId: deal.id, collaboratorId: deal.collaboratorId, status: { not: 'REVERSED' } },
      select: { baseCommissionAmount: true, commissionAmount: true, dealBonusAmount: true },
    });
    return { ...progress,
      baseCommissionEarned: commissions.reduce((sum: number, row: any) => sum + Number(row.baseCommissionAmount ?? Math.max(0, Number(row.commissionAmount) - Number(row.dealBonusAmount || 0))), 0),
      vipRebateEscrow: commissions.reduce((sum: number, row: any) => sum + Number(row.dealBonusAmount || 0), 0),
    };
  }

  async getProgress(id: string, userId: string, role: UserRole) {
    const deal = await this.prisma.exclusiveDealProposal.findUnique({
      where: { id },
    });
    if (!deal) throw new NotFoundException('Không tìm thấy Deal.');
    if (deal.collaboratorId !== userId)
      await this.assertStoreAccess(deal.storeId, userId, role);
    return this.calculateProgress(deal);
  }

  async getProposalState(id: string, userId: string, role: UserRole) {
    const proposal = await this.prisma.exclusiveDealProposal.findUnique({
      where: { id },
      include: {
        store: { select: { isDeleted: true, name: true } },
        referralLink: true,
        product: { select: { id: true, title: true, imageUrl: true, price: true } },
        scopeProducts: { include: { product: { select: { id: true, title: true, imageUrl: true, price: true } } } },
      },
    });
    if (!proposal || proposal.store.isDeleted)
      throw new NotFoundException('Không tìm thấy đề nghị VIP.');
    if (role !== UserRole.COLLABORATOR || proposal.collaboratorId !== userId)
      await this.assertStoreAccess(proposal.storeId, userId, role);
    const commissionPolicy=await readStoreCommissionPolicy(this.prisma,proposal.storeId);
    const shortCode = proposal.referralLink?.shortCode;
    return {
      id: proposal.id,
      status: proposal.status,
      closedAt: proposal.closedAt,
      scopeType: proposal.scopeType,
      targetRevenue: proposal.targetRevenue,
      targetOrders: proposal.targetOrders,
      commitmentDays: proposal.commitmentDays,
      salesCommitment: proposal.salesCommitment,
      shopResponse: proposal.shopResponse,
      product: proposal.product,
      products: proposal.scopeProducts?.length ? proposal.scopeProducts.map(item => item.product) : proposal.product ? [proposal.product] : [],
      productTitle: proposal.product?.title,
      storeName: proposal.store.name,
      publicCommissionRate: commissionPolicy.baseRate,
      approvalThreshold:commissionPolicy.approvalThreshold,maxRate:commissionPolicy.maxRate,maxVoucherRate:commissionPolicy.maxVoucherRate,policyVersion:commissionPolicy.version,
      approvedCommissionRate: proposal.approvedCommissionRate,
      proposedCommissionRate: proposal.proposedCommissionRate,
      exceptionNote: proposal.exceptionNote,
      initiatorRole: proposal.initiatedById ? 'SHOP_MANAGER' : 'COLLABORATOR',
      couponTerms: proposal.initiatedById
        ? (proposal.offerTerms ?? { ...new ApproveExclusiveDealDto() })
        : proposal.offerTerms,
      shortUrl: shortCode
        ? `${resolvePublicAppUrl(process.env.PUBLIC_APP_URL, process.env.FRONTEND_URL)}/r/${shortCode}`
        : null,
      vipVoucherCode: proposal.referralLink?.customCouponCode || null,
    };
  }

  private async assertStoreAccess(
    storeId: string,
    userId: string,
    role: UserRole,
  ) {
    const store = await this.prisma.store.findUnique({
      where: { id: storeId },
      select: {
        id: true,
        ownerId: true,
        name: true,
        deletedAt: true,
        isDeleted: true,
      },
    });
    if (!store || store.deletedAt || store.isDeleted) {
      throw new NotFoundException('Không tìm thấy cửa hàng hoạt động.');
    }
    if (!this.isSystemReviewer(role)) {
      const managedStore =
        role === UserRole.SHOP_MANAGER
          ? await this.prisma.store.findFirst({
              where: { ...managedStoreWhere(userId), id: storeId },
              select: { id: true },
            })
          : null;
      if (!managedStore) {
        throw new ForbiddenException(
          'Bạn không có quyền xử lý đề xuất của Shop này.',
        );
      }
    }
    return store;
  }

  private async getCurrentApprovedDeals(
    pairs: Array<{ collaboratorId: string; productId: string }>,
  ) {
    return activeDealMap(this.prisma, pairs);
  }

  async getMyProposals(collaboratorId: string, page?: number, after?: string) {
    const commissionPolicy = await readCommissionSettings(this.prisma);
    const proposals = await this.prisma.exclusiveDealProposal.findMany({
      where: {
        collaboratorId,
        store: { isDeleted: false },
        ...dealCursorWhere(after),
      },
      include: {
        scopeProducts: { select: { productId: true } },
        collaborator: {
          select: {
            fullName: true,
            collaboratorProfile: { select: { tier: { select: { name: true } } } },
          },
        },
        product: {
          select: {
            id: true,
            title: true,
            imageUrl: true,
            price: true,
            customCommissionRate: true,
          },
        },
        store: {
          select: {
            id: true,
            name: true,
            logoUrl: true,
            defaultCommissionRate: true, categoryName:true,
          },
        },
        referralLink: {
          select: {
            id: true,
            shortCode: true,
            status: true,
            customCouponCode: true,
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...(page
        ? { ...(after ? {} : { skip: (page - 1) * 50 }), take: 50 }
        : {}),
    });
    const currentDeals = await this.getCurrentApprovedDeals(
      proposals.map((proposal) => ({
        collaboratorId,
        productId: proposal.productId,
      })),
    );
    const result = proposals.map((proposal) => ({
      ...proposal,
      vipVoucherCode: proposal.referralLink?.customCouponCode || null,
      proposedCommissionRate: Number(proposal.proposedCommissionRate),
      approvedCommissionRate:
        proposal.approvedCommissionRate === null
          ? null
          : Number(proposal.approvedCommissionRate),
      publicCommissionRate: commissionPolicy.baseRate,
      shortUrl: proposal.referralLink
        ? `${resolvePublicAppUrl(process.env.PUBLIC_APP_URL, process.env.FRONTEND_URL)}/r/${proposal.referralLink.shortCode}`
        : null,
      isCurrentDeal:
        proposal.status === 'APPROVED' &&
        !proposal.closedAt &&
        (!proposal.commitmentEndsAt || proposal.commitmentEndsAt > new Date()),
      currentCommissionRate:
        currentDeals.get(`${collaboratorId}:${proposal.productId}`)
          ?.approvedCommissionRate == null
          ? null
          : Number(
              currentDeals.get(`${collaboratorId}:${proposal.productId}`)
                .approvedCommissionRate,
            ),
    }));
    return this.attachIndustryPolicy(result);
  }

  private static readonly dealsMemoryCache = new Map<
    string,
    { data: any; cachedAt: number }
  >();

  async getShopProposals(
    userId: string,
    role: UserRole,
    page?: number,
    after?: string,
  ) {
    const commissionPolicy = await readCommissionSettings(this.prisma);
    const cursorWhere = dealCursorWhere(after);
    const cacheKey = `deals:shop:${userId}:${role}:${page ?? 'all'}:${after ?? ''}`;
    const now = Date.now();
    const memCached = AffiliateDealsService.dealsMemoryCache.get(cacheKey);
    if (memCached && now - memCached.cachedAt < 20000) {
      return memCached.data;
    }
    const cached = this.cache?.get ? await this.cache.get<any>(cacheKey) : null;
    if (cached) return cached;

    const proposals = await this.prisma.exclusiveDealProposal.findMany({
      where: {
        ...cursorWhere,
        collaborator: { isDeleted: false },
        store: this.isSystemReviewer(role)
          ? { isDeleted: false }
          : managedStoreWhere(userId),
      },
      include: {
        scopeProducts: { select: { productId: true } },
        collaborator: {
          select: {
            id: true,
            fullName: true,
            email: true,
            collaboratorProfile: {
            select: {
              avatarUrl: true,
              kycStatus: true,
              tier: { select: { name: true } },
            },
          },
          },
        },
        product: {
          select: {
            id: true,
            title: true,
            imageUrl: true,
            price: true,
            customCommissionRate: true,
          },
        },
        store: {
          select: { id: true, name: true, defaultCommissionRate: true, categoryName:true },
        },
        referralLink: {
          select: {
            id: true,
            shortCode: true,
            status: true,
            customCouponCode: true,
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...(page
        ? { ...(after ? {} : { skip: (page - 1) * 50 }), take: 50 }
        : {}),
    });
    const currentDeals = await this.getCurrentApprovedDeals(
      proposals.map((proposal) => ({
        collaboratorId: proposal.collaboratorId,
        productId: proposal.productId,
      })),
    );
    const shopProposalsResult = await this.attachIndustryPolicy(proposals.map((proposal) => ({
      ...proposal,
      vipVoucherCode: proposal.referralLink?.customCouponCode || null,
      proposedCommissionRate: Number(proposal.proposedCommissionRate),
      approvedCommissionRate:
        proposal.approvedCommissionRate === null
          ? null
          : Number(proposal.approvedCommissionRate),
      publicCommissionRate: commissionPolicy.baseRate,
      isCurrentDeal:
        proposal.status === 'APPROVED' &&
        !proposal.closedAt &&
        (!proposal.commitmentEndsAt || proposal.commitmentEndsAt > new Date()),
      currentCommissionRate:
        currentDeals.get(`${proposal.collaboratorId}:${proposal.productId}`)
          ?.approvedCommissionRate == null
          ? null
          : Number(
              currentDeals.get(
                `${proposal.collaboratorId}:${proposal.productId}`,
              ).approvedCommissionRate,
            ),
    })));
    AffiliateDealsService.dealsMemoryCache.set(cacheKey, {
      data: shopProposalsResult,
      cachedAt: now,
    });
    if (this.cache?.set) {
      await this.cache.set(cacheKey, shopProposalsResult, 30);
    }
    return shopProposalsResult;
  }

  async getShopActivePartners(userId: string, role: UserRole) {
    const commissionPolicy = await readCommissionSettings(this.prisma);
    // The set of accessible stores may change while the cached data is alive.
    const stores = await this.prisma.store.findMany({
      where: this.isSystemReviewer(role)
        ? { isDeleted: false }
        : managedStoreWhere(userId),
      select: { id: true },
      orderBy: { id: 'asc' },
    });
    const storeIds = stores.map((store) => store.id);
    const cacheKey = `affiliate:deals:active_partners:${userId}:${role}:${storeIds.join(',')}`;
    const cached = await this.cache.get<any>(cacheKey);
    if (cached) return cached;

    const rawDeals = await this.prisma.exclusiveDealProposal.findMany({
      where: {
        storeId: { in: storeIds },
        status: ExclusiveDealStatus.APPROVED,
        closedAt: null,
        store: { isDeleted: false },
        collaborator: { isDeleted: false },
      },
      include: {
        scopeProducts: { select: { productId: true } },
        collaborator: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phoneNumber: true,
            collaboratorProfile: {
              select: {
                avatarUrl: true,
                tier: { select: { name: true } },
                totalFollowers: true,
              },
            },
            socialChannels: {
              where: { isPrimary: true },
              select: {
                platformName: true,
                channelName: true,
                channelUrl: true,
                followerCount: true,
              },
              take: 1,
            },
          },
        },
        store: {
          select: { id: true, name: true, categoryName: true },
        },
        product: {
          select: {
            id: true,
            title: true,
            imageUrl: true,
            price: true,
          },
        },
        referralLink: {
          select: {
            shortCode: true,
            totalClicks: true,
            totalOrders: true,
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    // Mỗi KOL chỉ có duy nhất 1 Deal độc quyền có hiệu lực trên cùng 1 sản phẩm (bản mới nhất)
    const uniqueMap = new Map<string, (typeof rawDeals)[0]>();
    for (const deal of rawDeals) {
      const key = `${deal.storeId}:${deal.collaboratorId}:${deal.scopeKey || 'PRODUCT:' + deal.productId}`;
      if (!uniqueMap.has(key)) {
        uniqueMap.set(key, deal);
      }
    }
    const deals = Array.from(uniqueMap.values());

    const chunkSize = 6;
    const results: any[] = [];
    for (let i = 0; i < deals.length; i += chunkSize) {
      const chunk = deals.slice(i, i + chunkSize);
      const chunkResults = await Promise.all(
        chunk.map(async (deal) => {
          const tierName =
            deal.collaborator?.collaboratorProfile?.tier?.name || 'BRONZE';
          const storePolicy =
            typeof this.prisma.auditLog?.findMany === 'function'
              ? await readStoreCommissionPolicy(this.prisma, {
                  id: deal.storeId,
                  categoryName: (deal as any).store?.categoryName,
                }).catch(() => commissionPolicy as any)
              : (commissionPolicy as any);
          let progress: any = null;
          try {
            const tierBonus = tierBonusByName(tierName, storePolicy);
            progress = await this.calculateProgress({ ...deal, tierBonus });
          } catch {}

          const now = new Date();
          const isExpired = deal.commitmentEndsAt
            ? new Date(deal.commitmentEndsAt) < now
            : false;

          return {
            id: deal.id,
            collaboratorId: deal.collaboratorId,
            collaboratorName: deal.collaborator?.fullName || 'CTV',
            collaboratorEmail: deal.collaborator?.email,
            collaboratorAvatar:
              deal.collaborator?.collaboratorProfile?.avatarUrl,
            collaboratorTier:
              deal.collaborator?.collaboratorProfile?.tier?.name || 'Đồng',
            primaryChannel: deal.collaborator?.socialChannels?.[0] || null,
            productId: deal.productId,
            productTitle: deal.product?.title,
            productImage: deal.product?.imageUrl,
            productPrice: Number(deal.product?.price || 0),
            dealCommissionRate: Number(
              deal.approvedCommissionRate || deal.proposedCommissionRate || storePolicy.baseRate,
            ),
            publicCommissionRate: storeStandardRate(storePolicy, tierName),
            targetOrders: deal.targetOrders || 0,
            targetRevenue:
              deal.targetRevenue == null ? null : Number(deal.targetRevenue),
            scopeType: deal.scopeType,
            commitmentDays: deal.commitmentDays || 30,
            commitmentEndsAt: deal.commitmentEndsAt,
            isExpired,
            progress: progress || {
              completedOrders: 0,
              pendingOrders: 0,
              validRevenue: 0,
              targetOrders: deal.targetOrders || 0,
              status: isExpired ? 'EXPIRED' : 'IN_PROGRESS',
              percentComplete: 0,
            },
            referralLink: deal.referralLink
              ? {
                  shortCode: deal.referralLink.shortCode,
                  totalClicks: deal.referralLink.totalClicks,
                  totalOrders: deal.referralLink.totalOrders,
                }
              : null,
          };
        }),
      );
      results.push(...chunkResults);
    }

    const output = {
      success: true,
      totalPartners: new Set(results.map((r) => r.collaboratorId)).size,
      totalActiveDeals: results.filter((r) => !r.isExpired).length,
      averageCommissionRate:
        results.length > 0
          ? Math.round(
              results.reduce((sum, r) => sum + r.dealCommissionRate, 0) /
                results.length,
            )
          : 10,
      deals: results,
    };

    await this.cache.set(cacheKey, output, 45);
    return output;
  }

  async createProposal(collaboratorId: string, dto: CreateExclusiveDealDto) {
    return this.createPendingProposal(collaboratorId, dto);
  }

  async inviteShopOffer(
    userId: string,
    role: UserRole,
    dto: InviteExclusiveDealDto,
  ) {
    if (role !== UserRole.SHOP_MANAGER)
      throw new ForbiddenException(
        'Chỉ quản lý gian hàng được gửi đề nghị VIP.',
      );
    const product = await this.prisma.product.findFirst({
      where: { id: dto.productId, isDeleted: false },
      select: { storeId: true },
    });
    if (!product) throw new NotFoundException('Không tìm thấy sản phẩm.');
    await this.assertStoreAccess(product.storeId, userId, role);
    return this.createPendingProposal(
      dto.collaboratorId,
      dto,
      userId,
      couponTerms(dto.couponTerms),
    );
  }

  private async createPendingProposal(
    collaboratorId: string,
    dto: CreateExclusiveDealDto,
    initiatedById?: string,
    terms?: ApproveExclusiveDealDto,
  ) {
    return createDealProposal(
      this.prisma,
      this.chatGateway,
      collaboratorId,
      dto,
      initiatedById,
      terms,
    );
  }

  private decisionDependencies() {
    return {
      prisma: this.prisma,
      referralLinks: this.referralLinksService,
      chatGateway: this.chatGateway,
      cache: this.cache,
      voucherCode: (id: string, name: string, discount: number) =>
        this.vipVoucherCode(id, name, discount),
    };
  }

  async getCollaboratorDealProducts(collaboratorId: string, storeId?: string) {
    if (!collaboratorId) {
      throw new BadRequestException('collaboratorId là bắt buộc');
    }
    const approvedStores = await this.prisma.storeCollaborator.findMany({
      where: { collaboratorId, status: 'APPROVED', ...(storeId ? { storeId } : {}) },
      select: { storeId: true },
    });
    const where: Prisma.ProductWhereInput = {
      isDeleted: false,
      isActive: true,
      isAffiliateEnabled: true,
      moderationStatus: 'APPROVED',
      storeId: { in: approvedStores.map(relation => relation.storeId) },
    };
    const [products, activeDeals] = await Promise.all([
      this.prisma.product.findMany({
        where,
        select: {
          id: true,
          title: true,
          imageUrl: true,
          price: true,
          floorPrice: true,
          storeId: true,
          store: { select: { id: true, name: true, categoryName: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.exclusiveDealProposal.findMany({
        where: {
          collaboratorId,
          ...(storeId ? { storeId } : {}),
          closedAt: null,
          status: { in: ['APPROVED', 'PENDING', 'PENDING_ADMIN_APPROVAL'] },
        },
        include: {
          scopeProducts: { select: { productId: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
    ]);

    const now = new Date();
    const creator = await this.prisma.user.findUnique({where:{id:collaboratorId},include:{collaboratorProfile:{include:{tier:true}}}});
    const policies = new Map<string, ReturnType<typeof readStoreCommissionPolicy>>();
    const dealPriority = (d: any) => {
      if (d.status === 'APPROVED') {
        return !d.commitmentEndsAt || new Date(d.commitmentEndsAt) > now ? 3 : 1;
      }
      if (d.status === 'PENDING' || d.status === 'PENDING_ADMIN_APPROVAL') {
        return 2;
      }
      return 0;
    };
    return Promise.all(products.map(async (product) => {
      if(!policies.has(product.storeId))policies.set(product.storeId,readStoreCommissionPolicy(this.prisma,product.store));
      const commissionPolicy=await policies.get(product.storeId)!;
      const deal = activeDeals
        .filter(
          (d) =>
            d.storeId === product.storeId && (d.scopeType === 'STORE_WIDE' ||
            d.productId === product.id ||
            d.scopeProducts.some((sp) => sp.productId === product.id)),
        )
        .sort(
          (a, b) =>
            dealPriority(b) - dealPriority(a) ||
            Number(b.approvedCommissionRate ?? b.proposedCommissionRate ?? 0) -
              Number(a.approvedCommissionRate ?? a.proposedCommissionRate ?? 0) ||
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        )[0];

      let activeDealInfo: any = null;
      if (deal) {
        const isApproved = deal.status === 'APPROVED';
        const isExpired = Boolean(
          isApproved && deal.commitmentEndsAt && new Date(deal.commitmentEndsAt) <= now,
        );
        const isRunning = isApproved ? !isExpired : true;
        const remainingDays =
          deal.commitmentEndsAt && new Date(deal.commitmentEndsAt) > now
            ? Math.max(
                1,
                Math.ceil(
                  (new Date(deal.commitmentEndsAt).getTime() - now.getTime()) /
                    (1000 * 3600 * 24),
                ),
              )
            : null;

        activeDealInfo = {
          id: deal.id,
          status: deal.status,
          proposedRate: Number(deal.proposedCommissionRate),
          approvedRate: deal.approvedCommissionRate
            ? Number(deal.approvedCommissionRate)
            : null,
          effectiveRate: deal.approvedCommissionRate
            ? Number(deal.approvedCommissionRate)
            : Number(deal.proposedCommissionRate),
          targetOrders: deal.targetOrders ?? null,
          targetRevenue:
            deal.targetRevenue != null ? Number(deal.targetRevenue) : null,
          commitmentDays: deal.commitmentDays ?? null,
          commitmentStartedAt: deal.commitmentStartedAt
            ? deal.commitmentStartedAt.toISOString()
            : null,
          commitmentEndsAt: deal.commitmentEndsAt
            ? deal.commitmentEndsAt.toISOString()
            : null,
          createdAt: deal.createdAt.toISOString(),
          isLocked: isRunning,
          isExpired,
          remainingDays,
        };
      }

      return {
        id: product.id,
        title: product.title,
        imageUrl: product.imageUrl,
        price: Number(product.price),
        floorPrice: Number(product.floorPrice || 0),
        storeId: product.storeId,
        storeName: product.store.name,
        baseRate: commissionPolicy.baseRate,
        tierName: creator?.collaboratorProfile?.tier?.name ?? null,
        standardRate: storeStandardRate(commissionPolicy,creator?.collaboratorProfile?.tier?.name),
        maxRate: commissionPolicy.maxRate, approvalThreshold: commissionPolicy.approvalThreshold,
        maxVoucherRate: commissionPolicy.maxVoucherRate, policyVersion: commissionPolicy.version,
        activeDeal: activeDealInfo,
      };
    }));
  }

  async createShopOffer(
    shopOwnerId: string,
    role: UserRole,
    dto: CreateShopDealOfferDto,
  ) {
    const targetProductIds =
      dto.productIds && dto.productIds.length > 0
        ? dto.productIds
        : dto.productId
          ? [dto.productId]
          : [];
    if (targetProductIds.length === 0) {
      throw new BadRequestException(
        'Vui lòng chọn ít nhất một sản phẩm áp dụng thỏa thuận.',
      );
    }

    const products: any[] = this.prisma.product.findMany
      ? await this.prisma.product.findMany({
          where: { id: { in: targetProductIds }, moderationStatus: 'APPROVED' },
          include: { store: true },
        })
      : [
          await this.prisma.product.findFirst({
            where: { id: targetProductIds[0] },
            include: { store: true },
          }),
        ].filter(Boolean);
    if (products.length !== targetProductIds.length) {
      throw new BadRequestException(
        'Một hoặc nhiều sản phẩm không hợp lệ hoặc chưa được duyệt.',
      );
    }
    const storeId = products[0].storeId;
    const commissionPolicy = await readStoreCommissionPolicy(this.prisma, products[0].store);
    if (products.some((p) => p.storeId !== storeId)) {
      throw new BadRequestException(
        'Tất cả sản phẩm phải thuộc cùng một gian hàng.',
      );
    }
    for (const p of products) {
      if (
        p.deletedAt ||
        !p.isActive ||
        !p.isAffiliateEnabled ||
        !p.store ||
        p.store.deletedAt ||
        !p.store.isActive
      ) {
        throw new BadRequestException(
          `Sản phẩm "${p.title}" hiện không nhận tiếp thị liên kết.`,
        );
      }
    }
    await this.assertStoreAccess(storeId, shopOwnerId, role);
    await assertApprovedCooperation(this.prisma, storeId, dto.collaboratorId);

    const collaborator = await this.prisma.user.findUnique({
      where: { id: dto.collaboratorId },
      include: { collaboratorProfile: { include: { tier: true } } },
    });
    if (
      !collaborator ||
      !collaborator.isActive ||
      collaborator.deletedAt ||
      collaborator.role !== UserRole.COLLABORATOR
    ) {
      throw new ForbiddenException(
        'Tài khoản đối tác không tồn tại hoặc không hợp lệ.',
      );
    }

    const proposedRate = Number(dto.proposedCommissionRate);
    assertDealRate(commissionPolicy, proposedRate, storeStandardRate(commissionPolicy, collaborator.collaboratorProfile?.tier?.name));

    // Check if any product has an active deal that hasn't finished KPI commitment
    const now = new Date();
    const activeDeals = this.prisma.exclusiveDealProposal.findMany
      ? await this.prisma.exclusiveDealProposal.findMany({
          where: {
            collaboratorId: dto.collaboratorId,
            storeId,
            closedAt: null,
            status: { in: ['APPROVED', 'PENDING', 'PENDING_ADMIN_APPROVAL'] },
            OR: [
              { scopeType: 'STORE_WIDE' },
              { productId: { in: targetProductIds } },
              {
                scopeProducts: {
                  some: { productId: { in: targetProductIds } },
                },
              },
            ],
          },
          include: {
            product: { select: { id: true, title: true } },
            scopeProducts: {
              include: { product: { select: { id: true, title: true } } },
            },
          },
        })
      : [];

    const activeConflict = activeDeals.find((d) => {
      if (d.status === 'APPROVED') {
        return !d.commitmentEndsAt || d.commitmentEndsAt > now;
      }
      return true; // PENDING or PENDING_ADMIN_APPROVAL
    });

    if (activeConflict) {
      const conflictProduct = products.find(
        (p) =>
          p.id === activeConflict.productId ||
          activeConflict.scopeProducts?.some((sp) => sp.productId === p.id),
      );
      throw new BadRequestException(
        `Sản phẩm "${
          conflictProduct?.title || 'đã chọn'
        }" đang có thỏa thuận độc quyền (${
          activeConflict.status === 'APPROVED'
            ? 'còn thời hạn KPI'
            : 'đang chờ duyệt'
        }). Không thể tạo thỏa thuận mới.`,
      );
    }

    const kpi = validateDealKpi(dto.targetOrders, dto.commitmentDays);
    const salesCommitment = (dto.salesCommitment || '').trim();
    const offerTerms = { ...new ApproveExclusiveDealDto() };

    let conversation = await this.prisma.conversation.findFirst({
      where: { storeId, collaboratorId: dto.collaboratorId },
      select: { id: true },
    });
    if (!conversation) {
      conversation = await this.prisma.conversation.create({
        data: { storeId, collaboratorId: dto.collaboratorId },
        select: { id: true },
      });
    }

    const firstProduct = products[0];
    const isMultiProduct = targetProductIds.length > 1;
    const scopeType = isMultiProduct
      ? ExclusiveDealScope.SELECTED_PRODUCTS
      : ExclusiveDealScope.SINGLE_PRODUCT;

    const card = {
      type: 'EXCLUSIVE_DEAL_PROPOSAL',
      proposalId: '',
      productId: firstProduct.id,
      productTitle: isMultiProduct
        ? `${firstProduct.title} (+${targetProductIds.length - 1} sản phẩm khác)`
        : firstProduct.title,
      productImage: firstProduct.imageUrl,
      productIds: targetProductIds,
      productTitles: products.map((p) => p.title),
      products: products.map((p) => ({
        id: p.id,
        title: p.title,
        imageUrl: p.imageUrl,
        price: Number(p.price),
        baseRate: commissionPolicy.baseRate,
      })),
      scopeType,
      storeId,
      storeName: firstProduct.store.name,
      publicCommissionRate: commissionPolicy.baseRate,
      proposedCommissionRate: proposedRate,
      targetOrders: dto.targetOrders,
      commitmentDays: dto.commitmentDays,
      salesCommitment,
      couponTerms: offerTerms,
      offeredBy: 'SHOP',
      initiatorRole: 'SHOP_MANAGER',
      status: ExclusiveDealStatus.PENDING,
      requiresAdminApproval: proposedRate > commissionPolicy.approvalThreshold,
      createdAt: new Date().toISOString(),
    };

    const result = await this.prisma.$transaction(async (tx) => {
      const proposal = await tx.exclusiveDealProposal.create({
        data: {
          collaboratorId: dto.collaboratorId,
          storeId,
          productId: firstProduct.id,
          conversationId: conversation.id,
          initiatedById: shopOwnerId,
          proposedCommissionRate: new Prisma.Decimal(proposedRate),
          salesCommitment,
          offerTerms,
          scopeType,
          ...kpi,
        },
        include: {
          product: {
            select: { id: true, title: true, imageUrl: true, price: true },
          },
          store: { select: { id: true, name: true } },
        },
      });

      if (isMultiProduct) {
        await tx.exclusiveDealProduct.createMany({
          data: targetProductIds.map((productId) => ({
            proposalId: proposal.id,
            productId,
          })),
        });
      }

      const chatMessage = await tx.chatMessage.create({
        data: {
          conversationId: conversation.id,
          senderId: shopOwnerId,
          messageText: JSON.stringify({ ...card, proposalId: proposal.id }),
        },
        include: {
          sender: { select: { id: true, fullName: true, role: true } },
        },
      });
      await tx.conversation.update({
        where: { id: conversation.id },
        data: { lastMessageAt: new Date() },
      });
      return { proposal, chatMessage };
    });

    this.chatGateway.broadcastNewMessage(
      conversation.id,
      result.chatMessage,
      dto.collaboratorId,
    );
    return {
      ...result.proposal,
      proposedCommissionRate: Number(result.proposal.proposedCommissionRate),
      conversationId: conversation.id,
    };
  }

  async approveProposal(
    proposalId: string,
    userId: string,
    role: UserRole,
    dto: ApproveExclusiveDealDto = new ApproveExclusiveDealDto(),
  ) {
    return decideExclusiveDeal(
      this.decisionDependencies(),
      proposalId,
      userId,
      role,
      true,
      dto,
    );
  }

  async rejectProposal(
    proposalId: string,
    userId: string,
    role: UserRole,
    reason?: string,
  ) {
    return decideExclusiveDeal(
      this.decisionDependencies(),
      proposalId,
      userId,
      role,
      false,
      {},
      reason,
    );
  }

  async respondToOffer(
    proposalId: string,
    collaboratorId: string,
    accept: boolean,
    reason?: string,
  ) {
    return decideExclusiveDeal(
      this.decisionDependencies(),
      proposalId,
      collaboratorId,
      UserRole.COLLABORATOR,
      accept,
      {},
      reason,
    );
  }

  async listExceptions(role: UserRole, tab?: string, page?: number) {
    if (role !== UserRole.SYSTEM_ADMIN) {
      throw new ForbiddenException('Chỉ Admin được xem hàng đợi thỏa thuận đặc cách.');
    }

    const normalizedTab = (tab || 'pending').toLowerCase();

    let whereCondition: Prisma.ExclusiveDealProposalWhereInput = {
      status: 'PENDING_ADMIN_APPROVAL',
      closedAt: null,
    };

    if (normalizedTab === 'approved') {
      whereCondition = {
        status: 'APPROVED',
        adminApprovedById: { not: null },
      };
    } else if (normalizedTab === 'rejected') {
      whereCondition = {
        status: 'REJECTED',
        OR: [
          { adminApprovedById: { not: null } },
          { exceptionNote: { not: null } },
        ],
      };
    } else if (normalizedTab === 'all') {
      whereCondition = {
        OR: [
          { status: 'PENDING_ADMIN_APPROVAL' },
          { adminApprovedById: { not: null } },
          { exceptionNote: { not: null } },
        ],
      };
    }

    const items = await this.prisma.exclusiveDealProposal.findMany({
      where: {
        ...whereCondition,
        store: { isDeleted: false },
        collaborator: { isDeleted: false },
      },
      include: {
        store: { select: { id: true, name: true, slug: true, logoUrl: true } },
        collaborator: {
          select: {
            id: true,
            fullName: true,
            email: true,
            avatarUrl: true,
            collaboratorProfile: {
              select: {
                tier: { select: { name: true, extraBonusPercentage: true } },
              },
            },
          },
        },
        product: {
          select: {
            id: true,
            sku: true,
            title: true,
            price: true,
            originalPrice: true,
            floorPrice: true,
            imageUrl: true,
            categoryName: true,
            stockQuantity: true,
            description: true,
            origin: true,
            sampleEnabled: true,
          },
        },
        scopeProducts: {
          include: {
            product: {
              select: {
                id: true,
                sku: true,
                title: true,
                price: true,
                originalPrice: true,
                floorPrice: true,
                imageUrl: true,
                categoryName: true,
                stockQuantity: true,
                description: true,
                origin: true,
                sampleEnabled: true,
              },
            },
          },
        },
        exceptionReviewer: { select: { id: true, fullName: true, email: true } },
        reviewer: { select: { id: true, fullName: true, email: true } },
      },
      orderBy: normalizedTab === 'pending' ? [{ recipientAcceptedAt: 'asc' }, { id: 'asc' }] : [{ updatedAt: 'desc' }, { id: 'desc' }],
      ...(page ? { skip: (page - 1) * 50, take: 50 } : {}),
    });

    const activePartyFilter = {
      store: { isDeleted: false },
      collaborator: { isDeleted: false },
    };
    const [pendingCount, approvedCount, rejectedCount, escalatedProposals] =
      await Promise.all([
        this.prisma.exclusiveDealProposal.count({
          where: { status: 'PENDING_ADMIN_APPROVAL', closedAt: null, ...activePartyFilter },
        }),
        this.prisma.exclusiveDealProposal.count({
          where: {
            status: 'APPROVED',
            adminApprovedById: { not: null },
            ...activePartyFilter,
          },
        }),
        this.prisma.exclusiveDealProposal.count({
          where: {
            status: 'REJECTED',
            OR: [
              { adminApprovedById: { not: null } },
              { exceptionNote: { not: null } },
            ],
            ...activePartyFilter,
          },
        }),
        this.prisma.exclusiveDealProposal.findMany({
          where: { ...whereCondition, ...activePartyFilter },
          select: {
            targetOrders: true,
            targetRevenue: true,
            proposedCommissionRate: true,
            approvedCommissionRate: true,
          },
        }),
      ]);

    const totalTargetOrders = escalatedProposals.reduce(
      (sum, p) => sum + Number(p.targetOrders || 0),
      0,
    );
    const totalTargetRevenue = escalatedProposals.reduce(
      (sum, p) => sum + Number(p.targetRevenue || 0),
      0,
    );
    const avgRate =
      escalatedProposals.length > 0
        ? escalatedProposals.reduce(
            (sum, p) =>
              sum +
              Number(p.approvedCommissionRate ?? p.proposedCommissionRate ?? 0),
            0,
          ) / escalatedProposals.length
        : 0;

    return {
      items,
      total: await this.prisma.exclusiveDealProposal.count({ where: whereCondition }),
      page: page ?? 1,
      pageSize: 50,
      stats: {
        pendingCount,
        approvedCount,
        rejectedCount,
        totalTargetOrders,
        totalTargetRevenue,
        avgRate: Math.round(avgRate * 100) / 100,
      },
    };
  }

  async getProposalPage(kind: 'mine' | 'shop' | 'exceptions', userId: string, role: UserRole, page: number, after?: string, tab?: string) {
    if (!Number.isSafeInteger(page) || page < 1 || page > 1000000) throw new BadRequestException('Trang không hợp lệ');
    dealCursorWhere(after);
    if (kind === 'exceptions') {
      if (after !== undefined) throw new BadRequestException('Danh sách ngoại lệ sử dụng số trang.');
      return this.listExceptions(role, tab, page);
    }
    const where: Prisma.ExclusiveDealProposalWhereInput = kind === 'mine' ? { collaboratorId: userId } : { store: this.isSystemReviewer(role) ? { isDeleted: false } : managedStoreWhere(userId) };
    const [total, items] = await Promise.all([
      this.prisma.exclusiveDealProposal.count({ where }),
      kind === 'mine'
        ? after === undefined ? this.getMyProposals(userId, page) : this.getMyProposals(userId, page, after)
        : after === undefined ? this.getShopProposals(userId, role, page) : this.getShopProposals(userId, role, page, after),
    ]);
    return { items, total, page, pageSize: 50, nextCursor: items.length === 50 ? encodeDealCursor(items[items.length - 1]) : null };
  }

  async reviewException(
    id: string,
    actorId: string,
    role: UserRole,
    approve: boolean,
    note: string,
  ) {
    return decideExclusiveDeal(
      this.decisionDependencies(),
      id,
      actorId,
      role,
      approve,
      {},
      note,
      true,
    );
  }

  async getMyDealStatus(collaboratorId: string) {
    const profile = await this.prisma.collaboratorProfile.findUnique({
      where: { userId: collaboratorId },
      select: {
        sampleRequestsBlockedAt: true,
        sampleRequestsBlockReason: true,
        socialLinksJson: true,
      },
    });

    const meta = (profile?.socialLinksJson as any) || {};
    const dealViolations = meta.dealViolations || null;
    const cooldownUntil = dealViolations?.cooldownUntil
      ? new Date(dealViolations.cooldownUntil)
      : null;
    const now = new Date();
    const isBlocked = Boolean(cooldownUntil && cooldownUntil > now);
    const remainingDays = isBlocked
      ? Math.max(
          1,
          Math.ceil(
            (cooldownUntil!.getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
          ),
        )
      : 0;

    return {
      isBlocked,
      violationsCount: Number(dealViolations?.count || 0),
      cooldownUntil: isBlocked ? cooldownUntil?.toISOString() : null,
      remainingDays,
      reason: dealViolations?.lastViolationReason || null,
      sampleRequestsBlocked: Boolean(profile?.sampleRequestsBlockedAt),
      sampleRequestsBlockReason: profile?.sampleRequestsBlockReason || null,
    };
  }

  async terminateDeal(
    proposalId: string,
    userId: string,
    role: UserRole,
    dto: TerminateExclusiveDealDto,
  ) {
    const proposal = await this.prisma.exclusiveDealProposal.findUnique({
      where: { id: proposalId },
      include: {
        store: { select: { id: true, ownerId: true, name: true } },
        product: { select: { id: true, title: true } },
        referralLink: {
          select: { id: true, shortCode: true, customCouponCode: true },
        },
      },
    });
    if (!proposal)
      throw new NotFoundException('Không tìm thấy deal độc quyền.');
    await this.assertStoreAccess(proposal.storeId, userId, role);

    if (proposal.status !== ExclusiveDealStatus.APPROVED) {
      throw new BadRequestException(
        'Chỉ có thể kết thúc hoặc chế tài deal đang ở trạng thái đã duyệt.',
      );
    }

    if (proposal.closedAt)
      throw new BadRequestException('Deal đã được đóng trước đó.');
    const progress = await this.calculateProgress(proposal);
    if (!progress.canTerminate)
      throw new BadRequestException(
        'Chưa thể chế tài: Deal chưa hết kỳ đối soát, đã đạt KPI hoặc là Deal cũ chưa có KPI cấu trúc.',
      );

    const result = await this.prisma.$transaction(
      async (tx) => {
        // Serialize competing sanctions for the same collaborator, including different deals.
        await tx.$queryRaw`SELECT id FROM collaborator_profiles WHERE user_id = ${proposal.collaboratorId}::uuid FOR UPDATE`;
        const fresh = await tx.exclusiveDealProposal.findUnique({
          where: { id: proposalId },
        });
        if (!fresh || fresh.closedAt)
          throw new BadRequestException('Deal đã được đóng trước đó.');
        const finalProgress = await this.calculateProgress(fresh, tx);
        if (!finalProgress.canTerminate)
          throw new BadRequestException(
            'Kết quả KPI đã thay đổi. Vui lòng tải lại.',
          );
        const claimed = await tx.exclusiveDealProposal.updateMany({
          where: {
            id: proposalId,
            closedAt: null,
            status: ExclusiveDealStatus.APPROVED,
          },
          data: {
            closedAt: new Date(),
            shopResponse: `[ĐÃ ĐÓNG DEAL / CHẾ TÀI]: ${dto.reason}`,
          },
        });
        if (claimed.count !== 1)
          throw new BadRequestException('Deal vừa được xử lý ở nơi khác.');

        // Forfeit escrowed deal bonuses on commissions linked to this failed deal
        const pendingDealCommissions =
          typeof (tx as any).commission?.findMany === 'function'
            ? await (tx as any).commission.findMany({
                where: {
                  dealProposalId: proposalId,
                  dealBonusStatus: 'PENDING_KPI' as any,
                },
              })
            : [];
        for (const comm of pendingDealCommissions) {
          if (comm.dealBonusAmount && Number(comm.dealBonusAmount) > 0) {
            await tx.wallet.updateMany({
              where: { collaboratorId: proposal.collaboratorId },
              data: {
                conditionalDealEscrowBalance: {
                  decrement: comm.dealBonusAmount,
                },
                version: { increment: 1 },
              },
            });
          }
          await tx.commission.update({
            where: { id: comm.id },
            data: { dealBonusStatus: 'FORFEITED' as any },
          });
        }

        if (proposal.scopeType && proposal.scopeType !== 'SINGLE_PRODUCT')
          await tx.referralLink.updateMany({
            where: { dealResource: { proposalId } },
            data: {
              status: 'BLOCKED',
              disabledBy: userId,
              disabledAt: new Date(),
              disabledReason: dto.reason,
            },
          });
        // Deactivate VIP referral link so future orders revert to standard public rate
        if (proposal.referralLink?.id) {
          await tx.referralLink.update({
            where: { id: proposal.referralLink.id },
            data: {
              status: 'BLOCKED' as any,
              disabledReason: `Chủ Shop đóng deal độc quyền do không đạt cam kết: ${dto.reason}`,
              disabledBy: userId,
              disabledAt: new Date(),
            },
          });
        }

        if (proposal.referralLink?.customCouponCode)
          await tx.coupon.updateMany({
            where: {
              codeNormalized: proposal.referralLink.customCouponCode,
              storeId: proposal.storeId,
              status: CouponStatus.ACTIVE,
            },
            data: { status: CouponStatus.PAUSED },
          });

        // Update collaborator penalty level according to SCANMS 4-level sanction policy
        const profile = await tx.collaboratorProfile.findUnique({
          where: { userId: proposal.collaboratorId },
          select: {
            id: true,
            socialLinksJson: true,
            dealViolationCount: true,
            dealCooldownUntil: true,
            sampleRequestsBlockedAt: true,
          },
        });
        if (!profile?.id)
          throw new BadRequestException(
            'Thiếu hồ sơ KOL để ghi nhận kết quả xem xét. Chưa áp dụng chế tài.',
          );

        const meta = (profile?.socialLinksJson as any) || {};
        const prevCount = Math.max(
          Number(profile.dealViolationCount || 0),
          Number(meta.dealViolations?.count || 0),
        );
        const newCount = prevCount + 1;
        // Level 3 sanctions: 1 week (1st), 2 weeks (2nd), 3 weeks (3rd), 4 weeks (4th+)
        const cooldownWeeks = Math.min(newCount, 4);
        const cooldownDays = cooldownWeeks * 7;
        const cooldownUntil = new Date(
          Date.now() + cooldownDays * 24 * 60 * 60 * 1000,
        );

        meta.dealViolations = {
          count: newCount,
          cooldownUntil: cooldownUntil.toISOString(),
          lastViolationReason: dto.reason,
          lastViolatedAt: new Date().toISOString(),
        };

        const updateData: any = {
          dealViolationCount: newCount,
          dealCooldownUntil: cooldownUntil,
          socialLinksJson: meta,
        };

        // Sample privileges are managed separately by an explicit Admin decision.

        if (profile?.id) {
          await tx.collaboratorProfile.update({
            where: { id: profile.id },
            data: updateData,
          });
        }

        // Append decision message in chat
        const card = {
          type: 'EXCLUSIVE_DEAL_TERMINATION',
          proposalId,
          productTitle: proposal.product.title,
          status: 'TERMINATED',
          reason: dto.reason,
          violationsCount: newCount,
          cooldownWeeks,
          cooldownUntil: cooldownUntil.toLocaleDateString('vi-VN'),
          sampleRequestsBlocked: Boolean(profile?.sampleRequestsBlockedAt),
          escalatedDispute: Boolean(dto.escalateDispute),
          message: `Chủ Shop đã đóng deal độc quyền do không đạt cam kết (${dto.reason}). Hoa hồng các đơn hàng mới quay về mức tiêu chuẩn. Hệ thống áp dụng chế tài: Tạm khóa quyền xin deal ${cooldownWeeks} tuần. Vi phạm hàng mẫu cần được báo cáo riêng để Admin xét duyệt.`,
          decidedAt: new Date().toISOString(),
        };

        const chatMessage = await tx.chatMessage.create({
          data: {
            conversationId: proposal.conversationId,
            senderId: userId,
            messageText: JSON.stringify(card),
          },
          include: {
            sender: { select: { id: true, fullName: true, role: true } },
          },
        });
        await tx.conversation.update({
          where: { id: proposal.conversationId },
          data: { lastMessageAt: new Date() },
        });
        await tx.auditLog.create({
          data: {
            userId,
            action: 'EXCLUSIVE_DEAL_KPI_TERMINATED',
            details: {
              proposalId,
              reason: dto.reason,
              progress: JSON.parse(JSON.stringify(finalProgress)),
              violationsCount: newCount,
            },
          },
        });

        return {
          success: true,
          chatMessage,
          dealId: proposalId,
          violationsCount: newCount,
          cooldownWeeks,
          cooldownUntil: cooldownUntil.toISOString(),
          sampleRequestsBlocked: Boolean(profile?.sampleRequestsBlockedAt),
        };
      },
      { timeout: 15000 },
    );
    this.chatGateway.broadcastNewMessage(
      proposal.conversationId,
      result.chatMessage,
      proposal.collaboratorId,
    );
    const { chatMessage: _message, ...response } = result;
    await this.cache.delPrefix('affiliate:deals:active_partners:');
    return response;
  }

  async deleteProposal(proposalId: string, userId: string, role: UserRole) {
    const proposal = await this.prisma.exclusiveDealProposal.findUnique({
      where: { id: proposalId },
      include: {
        referralLink: { select: { id: true } },
        store: { select: { id: true, ownerId: true } },
      },
    });

    if (!proposal) {
      throw new NotFoundException('Không tìm thấy đề xuất Exclusive Deal.');
    }

    const isOwner = proposal.collaboratorId === userId;
    if (!isOwner) await this.assertStoreAccess(proposal.storeId, userId, role);
    if (proposal.status === ExclusiveDealStatus.APPROVED || proposal.closedAt) {
      throw new BadRequestException(
        'Không thể xoá lịch sử Deal đã duyệt. Dùng quy trình xem xét KPI để kết thúc Deal.',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await lockDealPair(
        tx,
        proposal.collaboratorId,
        'store:' + proposal.storeId,
      );
      const fresh = await tx.exclusiveDealProposal.findUniqueOrThrow({
        where: { id: proposalId },
      });
      if (fresh.status === 'APPROVED' || fresh.closedAt)
        throw new BadRequestException(
          'Approved agreements must retain their audit history.',
        );
      await tx.exclusiveDealProposal.update({
        where: { id: proposalId },
        data: {
          status: 'REJECTED',
          closedAt: new Date(),
          shopResponse: 'Withdrawn by participant',
        },
      });
      await tx.auditLog.create({
        data: {
          userId,
          action: 'EXCLUSIVE_DEAL_WITHDRAWN',
          details: { proposalId },
        },
      });
    });

    return {
      success: true,
      message: 'Đã xóa đề xuất Exclusive Deal thành công.',
      deletedId: proposalId,
    };
  }

  private async appendDecisionMessage(
    conversationId: string,
    senderId: string,
    recipientId: string,
    card: Record<string, unknown>,
  ) {
    const message = await this.prisma.$transaction(async (tx) => {
      const created = await tx.chatMessage.create({
        data: {
          conversationId,
          senderId,
          messageText: JSON.stringify(card),
        },
        include: {
          sender: { select: { id: true, fullName: true, role: true } },
        },
      });
      await tx.conversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: new Date() },
      });
      return created;
    });
    this.chatGateway.broadcastNewMessage(conversationId, message, recipientId);
  }

  async settleSuccessfulDeal(
    proposalId: string,
    actorId: string,
    role: UserRole,
  ) {
    const proposal = await this.prisma.exclusiveDealProposal.findUnique({
      where: { id: proposalId },
      include: {
        store: true,
        collaborator: { select: { id: true, fullName: true } },
      },
    });
    if (!proposal) throw new NotFoundException('Không tìm thấy Deal VIP.');
    if (proposal.closedAt)
      throw new BadRequestException('Deal đã được đóng/quyết toán trước đó.');

    if (role === UserRole.COLLABORATOR && actorId !== proposal.collaboratorId) {
      throw new ForbiddenException('Không có quyền thao tác trên Deal này.');
    }
    if (role === UserRole.SHOP_MANAGER) {
      await this.assertStoreAccess(proposal.storeId, actorId, role);
    }

    const progress = await this.calculateProgress(proposal);
    if (progress.state !== 'ACHIEVED' && (progress.percent || 0) < 100) {
      throw new BadRequestException(
        `Chưa thể quyết toán: Deal chưa đạt chỉ tiêu KPI cam kết (hiện đạt ${progress.percent}%).`,
      );
    }

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM collaborator_profiles WHERE user_id = ${proposal.collaboratorId}::uuid FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM commissions WHERE deal_proposal_id = ${proposalId}::uuid AND deal_bonus_status = 'PENDING_KPI' ORDER BY id ASC FOR UPDATE`;
      const fresh = await tx.exclusiveDealProposal.findUnique({
        where: { id: proposalId },
      });
      if (!fresh || fresh.closedAt)
        throw new BadRequestException('Deal đã được đóng trước đó.');

      const finalProgress = await this.calculateProgress(fresh, tx);
      if (
        finalProgress.state !== 'ACHIEVED' &&
        (finalProgress.percent || 0) < 100
      ) {
        throw new BadRequestException(
          'Trạng thái KPI đã thay đổi. Vui lòng thử lại.',
        );
      }

      await tx.exclusiveDealProposal.update({
        where: { id: proposalId },
        data: {
          closedAt: new Date(),
          shopResponse: `[ĐÃ QUYẾT TOÁN THÀNH CÔNG]: KOL hoàn thành ${finalProgress.percent}% KPI cam kết. Đã giải phóng toàn bộ Quỹ Ký Quỹ Escrow Deal VIP vào số dư khả dụng.`,
        },
      });

      const pendingDealCommissions =
        typeof (tx as any).commission?.findMany === 'function'
          ? await (tx as any).commission.findMany({
              where: {
                dealProposalId: proposalId,
                dealBonusStatus: DealBonusStatus.PENDING_KPI,
              },
              include: {
                order: { select: { storeId: true, status: true } },
              },
            })
          : [];

      let totalReleased = new Prisma.Decimal(0);
      for (const comm of pendingDealCommissions) {
        if (!comm.dealBonusAmount || Number(comm.dealBonusAmount) <= 0) {
          continue;
        }

        // C-04: Only release to availableBalance if order has already cleared 14-day hold (APPROVED/PAID).
        // If order is still within 14-day hold (PENDING), mark dealBonusStatus as QUALIFIED;
        // approvePendingCommission will release it when the 14-day return window matures.
        if (
          comm.status === CommissionStatus.APPROVED ||
          comm.status === CommissionStatus.PAID
        ) {
          const storeId = comm.order?.storeId || proposal.storeId;
          if (this.walletsService) {
            await this.walletsService.releaseConditionalDealBonus(
              tx,
              proposal.collaboratorId,
              comm.dealBonusAmount,
              { id: comm.id, type: 'COMMISSION' },
              storeId,
            );
          } else {
            const wallet = await tx.wallet.findUnique({
              where: { collaboratorId: proposal.collaboratorId },
            });
            if (wallet) {
              await tx.wallet.update({
                where: { id: wallet.id },
                data: {
                  conditionalDealEscrowBalance: {
                    decrement: comm.dealBonusAmount,
                  },
                  availableBalance: { increment: comm.dealBonusAmount },
                  version: { increment: 1 },
                },
              });
              if (storeId) {
                await tx.storeWallet.upsert({
                  where: { walletId_storeId: { walletId: wallet.id, storeId } },
                  create: {
                    walletId: wallet.id,
                    storeId,
                    availableBalance: comm.dealBonusAmount,
                    pendingBalance: new Prisma.Decimal(0),
                  },
                  update: {
                    availableBalance: { increment: comm.dealBonusAmount },
                  },
                });
              }
              if (typeof (tx as any).financialLedger?.create === 'function') {
                await (tx as any).financialLedger.create({
                  data: {
                    walletId: wallet.id,
                    referenceId: comm.id,
                    referenceType: 'COMMISSION',
                    balanceBucket: WalletBalanceBucket.AVAILABLE,
                    transactionType: TransactionType.COMMISSION_APPROVED,
                    amount: comm.dealBonusAmount,
                    balanceBefore: wallet.availableBalance,
                    balanceAfter: wallet.availableBalance.plus(
                      comm.dealBonusAmount,
                    ),
                    storeId,
                  },
                });
              }
            }
          }
          totalReleased = totalReleased.plus(comm.dealBonusAmount);
        }

        // C-01: Use DealBonusStatus.QUALIFIED instead of invalid 'RELEASED'
        await tx.commission.update({
          where: { id: comm.id },
          data: { dealBonusStatus: DealBonusStatus.QUALIFIED },
        });
      }

      return {
        proposalId,
        status: 'ACHIEVED',
        percent: finalProgress.percent,
        totalReleased,
        commissionsCount: pendingDealCommissions.length,
      };
    });

    if (proposal.conversationId) {
      await this.appendDecisionMessage(
        proposal.conversationId,
        actorId,
        proposal.collaboratorId,
        {
          type: 'EXCLUSIVE_DEAL_SETTLED',
          title: 'Quyết toán Deal VIP thành công',
          content: `🎉 Chúc mừng! Hợp đồng Deal VIP đã hoàn tất xuất sắc (${progress.percent}% KPI). Toàn bộ Quỹ Ký Quỹ Escrow đã được giải phóng vào Số dư Khả dụng của KOL!`,
          proposalId,
          percent: progress.percent,
        },
      );
    }

    AffiliateDealsService.dealsMemoryCache.clear();
    await Promise.all([
      this.cache.delPrefix('affiliate:deals:active_partners:'),
      this.cache.delPrefix(`deals:shop:${proposal.storeId}:`),
      this.cache.delPrefix(`deals:mine:${proposal.collaboratorId}:`),
    ]).catch(() => {});

    return result;
  }

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async autoSettleExpiredDeals() {
    const now = new Date();
    const candidates = await this.prisma.exclusiveDealProposal.findMany({
      where: {
        status: ExclusiveDealStatus.APPROVED,
        closedAt: null,
        settlementEndsAt: { lte: now },
      },
      include: {
        store: { select: { ownerId: true } },
      },
      take: 100,
    });
    for (const deal of candidates) {
      try {
        const progress = await this.calculateProgress(deal);
        if (progress.state === 'ACHIEVED' || (progress.percent || 0) >= 100) {
          await this.settleSuccessfulDeal(
            deal.id,
            deal.store?.ownerId || deal.collaboratorId,
            UserRole.SYSTEM_ADMIN,
          );
        }
      } catch {
        // Skip deals not yet ready for auto-settlement
      }
    }
  }
}
