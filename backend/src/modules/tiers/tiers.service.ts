import {
  ConflictException,
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';
import {
  CacheService,
  NOOP_CACHE_SERVICE,
} from '../../core/cache/cache.service';
import { Prisma, type CollaboratorTier } from '@prisma/client';
import { Cron } from '@nestjs/schedule';
import { goodsDiscount } from '../coupons/voucher-pricing';
import { UpdateTierPolicyDto } from './dto/update-tier-policy.dto';

@Injectable()
export class TiersService implements OnApplicationBootstrap {
  private readonly logger = new Logger(TiersService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService = NOOP_CACHE_SERVICE,
  ) {}

  async onApplicationBootstrap() {
    if (process.env.SKIP_STARTUP_TIER_EVALUATION === 'true' || process.env.DISABLE_SCHEDULED_JOBS === 'true') {
      this.logger.log('Bỏ qua xét hạng khi khởi động theo cấu hình runtime.');
      return;
    }
    try {
      await this.evaluateAllCollaborators();
    } catch (error) {
      this.logger.error(
        'Chưa đồng bộ được cấp bậc KOL khi khởi động.',
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  private previousMonthWindow(now = new Date()) {
    // Tháng doanh số được tính theo múi giờ Việt Nam (UTC+7).
    const vietnamTime = new Date(now.getTime() + 7 * 60 * 60 * 1000);
    const year = vietnamTime.getUTCFullYear();
    const month = vietnamTime.getUTCMonth();
    return {
      gte: new Date(Date.UTC(year, month - 1, 1) - 7 * 60 * 60 * 1000),
      lt: new Date(Date.UTC(year, month, 1) - 7 * 60 * 60 * 1000),
    };
  }

  private tierMultiplier(tier: CollaboratorTier) {
    return Number(tier.commissionMultiplier);
  }

  /**
   * Lấy danh mục tất cả cấp bậc KOL
   */
  async getAllTiers() {
    const cached = await this.cache.get<any>('tiers:all');
    if (cached) return cached;

    const tiers = await this.prisma.collaboratorTier.findMany({
      orderBy: [
        { minRevenueThreshold: 'asc' },
        { createdAt: 'asc' },
        { id: 'asc' },
      ],
    });
    // Older seed runs may have created identical policies with different IDs.
    // Collapse those policies for display without deleting or reassigning profiles.
    const seen = new Set<string>();
    const result = tiers.filter((tier) => {
        const key = tier.code || tier.name.trim().toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });

    await this.cache.set('tiers:all', result, 300);
    return result;
  }

  private policyKey(tier: CollaboratorTier) {
    return tier.code || tier.name.trim().toLowerCase();
  }

  async updatePolicy(id: string, adminId: string, dto: UpdateTierPolicyDto) {
    if (!Number.isFinite(dto.minRevenueThreshold) || !Number.isFinite(dto.commissionMultiplier) ||
        !Number.isFinite(dto.maintenanceRatio) || !Number.isInteger(dto.version) ||
        dto.minRevenueThreshold < 0 || dto.commissionMultiplier < 1 || dto.commissionMultiplier > 2 ||
        dto.maintenanceRatio < 0 || dto.maintenanceRatio > 1)
      throw new BadRequestException('Giá trị chính sách bậc không hợp lệ.');
    const result = await this.prisma.$transaction(async (tx) => {
      const current = await tx.collaboratorTier.findUnique({ where: { id } });
      if (!current) throw new NotFoundException('Không tìm thấy bậc CTV.');
      const rows = await tx.collaboratorTier.findMany({ orderBy: [{ minRevenueThreshold: 'asc' }, { id: 'asc' }] });
      const seen = new Set<string>();
      const peers = rows.filter((tier) => {
        const key = tier.code || tier.name.trim().toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      const index = peers.findIndex((tier) => (tier.code || tier.name) === (current.code || current.name));
      if (index === 0 && dto.minRevenueThreshold !== 0)
        throw new BadRequestException('Bậc khởi điểm phải có ngưỡng 0.');
      if ((index > 0 && dto.minRevenueThreshold <= Number(peers[index - 1].minRevenueThreshold)) ||
          (index < peers.length - 1 && dto.minRevenueThreshold >= Number(peers[index + 1].minRevenueThreshold)))
        throw new BadRequestException('Ngưỡng lên hạng phải tăng theo thứ tự bậc.');
      if ((index > 0 && dto.commissionMultiplier < Number(peers[index - 1].commissionMultiplier)) ||
          (index < peers.length - 1 && dto.commissionMultiplier > Number(peers[index + 1].commissionMultiplier)))
        throw new BadRequestException('Hệ số phải tăng theo thứ tự bậc.');
      const changed = await tx.collaboratorTier.updateMany({
        where: { ...(current.code ? { code: current.code } : { id }), version: dto.version },
        data: {
          minRevenueThreshold: new Prisma.Decimal(dto.minRevenueThreshold),
          commissionMultiplier: new Prisma.Decimal(dto.commissionMultiplier),
          maintenanceRatio: new Prisma.Decimal(dto.maintenanceRatio),
          version: { increment: 1 },
        },
      });
      const expectedCount = current.code ? rows.filter((tier) => tier.code === current.code).length : 1;
      if (changed.count !== expectedCount) throw new ConflictException('Chính sách vừa được cập nhật. Vui lòng tải lại.');
      const updated = await tx.collaboratorTier.findUniqueOrThrow({ where: { id } });
      await tx.auditLog.create({ data: {
        userId: adminId, action: 'TIER_POLICY_UPDATED',
        details: { tierId: id, code: current.code, before: {
          minRevenueThreshold: String(current.minRevenueThreshold),
          commissionMultiplier: String(current.commissionMultiplier),
          maintenanceRatio: String(current.maintenanceRatio), version: current.version,
        }, after: { minRevenueThreshold: dto.minRevenueThreshold,
          commissionMultiplier: dto.commissionMultiplier, maintenanceRatio: dto.maintenanceRatio,
          version: updated.version } },
      } });
      return updated;
    });
    await this.cache.del('tiers:all');
    return result;
  }

  private async previousMonthSales(
    userId: string,
    period = this.previousMonthWindow(),
  ) {
    let revenue = 0;
    let orderCount = 0;
    let cursor: string | undefined;
    while (true) {
      const orders = await this.prisma.order.findMany({
        where: {
          attributedCollaboratorId: userId,
          status: { in: ['COMPLETED', 'DELIVERED'] },
          createdAt: period,
        },
        select: {
          id: true,
          subtotalAmount: true,
          discountAmount: true,
          couponDiscountAmount: true,
          finalAmount: true,
          refundedAmount: true,
        },
        orderBy: { id: 'asc' },
        take: 500,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
      for (const order of orders) {
        const netGoods = Math.max(
          0,
          Number(order.subtotalAmount) - goodsDiscount(order),
        );
        const paid = Math.max(0, Number(order.finalAmount));
        const refunded = Math.min(
          paid,
          Math.max(0, Number(order.refundedAmount || 0)),
        );
        // Refund records contain an amount for the whole order, without a goods/shipping split.
        // Allocate a partial refund proportionally, as the commission refund flow does.
        const netRevenue = paid > 0 ? (netGoods * (paid - refunded)) / paid : 0;
        revenue += netRevenue;
        if (netRevenue > 0) orderCount++;
      }
      if (orders.length < 500) break;
      cursor = orders[orders.length - 1].id;
    }
    return { revenue: Math.max(0, revenue), orderCount };
  }

  private qualifiedTier(tiers: CollaboratorTier[], revenue: number) {
    return (
      [...tiers]
        .reverse()
        .find((tier) => revenue >= Number(tier.minRevenueThreshold)) || tiers[0]
    );
  }

  getMaintenanceThreshold(tier: CollaboratorTier): number {
    return Math.round(Number(tier.minRevenueThreshold) * Number(tier.maintenanceRatio));
  }

  getStepDownTier(
    tiers: CollaboratorTier[],
    currentTier: CollaboratorTier,
  ): CollaboratorTier {
    const sorted = [...tiers].sort(
      (a, b) => Number(a.minRevenueThreshold) - Number(b.minRevenueThreshold),
    );
    const currentIndex = sorted.findIndex(
      (t) => t.id === currentTier.id || t.name === currentTier.name,
    );
    if (currentIndex <= 0) return sorted[0];
    return sorted[currentIndex - 1];
  }

  private async synchronizeTier(
    profile: { id: string; userId: string; tier: CollaboratorTier | null },
    matchedTier: CollaboratorTier,
    revenue: number,
    period: { gte: Date; lt: Date },
  ) {
    if (
      profile.tier &&
      this.policyKey(profile.tier) === this.policyKey(matchedTier)
    )
      return false;
    const month = new Intl.DateTimeFormat('en-GB', {
      month: '2-digit',
      year: 'numeric',
      timeZone: 'Asia/Ho_Chi_Minh',
    }).format(period.gte);
    const promoted =
      profile.tier &&
      Number(matchedTier.minRevenueThreshold) >
        Number(profile.tier.minRevenueThreshold);
    return this.prisma.$transaction(async (tx) => {
      const demotion = profile.tier &&
        Number(matchedTier.minRevenueThreshold) < Number(profile.tier.minRevenueThreshold);
      if (demotion) {
        // Serialize monthly demotions across cron, restarts and multiple instances.
        // The profile CAS below alone cannot stop a later run using the new tier.
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${profile.id}))`;
        const changes = await tx.notification.findMany({
          where: {
            userId: profile.userId,
            type: 'TIER_UPDATED',
            AND: [
              { data: { path: ['periodStart'], equals: period.gte.toISOString() } },
              { data: { path: ['periodEnd'], equals: period.lt.toISOString() } },
            ],
          },
          select: { data: true },
        });
        const alreadyDemoted = changes.some(({ data }) => {
          const change = data as Record<string, Prisma.JsonValue> | null;
          const previous = change?.previousMultiplier ?? change?.previousBonus;
          const next = change?.newMultiplier ?? change?.newBonus;
          return typeof previous === 'number' && typeof next === 'number' && next < previous;
        });
        if (alreadyDemoted) return false;
      }
      const result = await tx.collaboratorProfile.updateMany({
        where: { id: profile.id, tierId: profile.tier?.id || null },
        data: { tierId: matchedTier.id },
      });
      if (!result.count) {
        const persisted = await tx.collaboratorProfile.findUnique({
          where: { id: profile.id },
          include: { tier: true },
        });
        if (
          persisted?.tier &&
          this.policyKey(persisted.tier) === this.policyKey(matchedTier)
        )
          return false;
        throw new ConflictException(
          'Cấp bậc vừa được cập nhật ở nơi khác. Vui lòng tải lại.',
        );
      }
      await tx.notification.create({
        data: {
          userId: profile.userId,
          type: 'TIER_UPDATED',
          title: promoted
            ? `Bạn đã lên hạng ${matchedTier.name}`
            : `Cấp bậc chuyển tiếp Soft Landing: ${matchedTier.name}`,
          message: promoted
            ? `Chúc mừng! GMV hợp lệ tháng ${month} đạt ${revenue.toLocaleString('vi-VN')} đ, bạn đã thăng hạng ${matchedTier.name}. Hệ số hoa hồng ${this.tierMultiplier(matchedTier)}x.`
            : `Kỳ đánh giá tháng ${month}: Hệ thống đã áp dụng Soft Landing chuyển tiếp sang hạng ${matchedTier.name} (hệ số ${this.tierMultiplier(matchedTier)}x).`,
          data: {
            actionUrl: '/collaborator/tiers',
            oldTier: profile.tier?.name || null,
            newTier: matchedTier.name,
            previousMultiplier: profile.tier ? this.tierMultiplier(profile.tier) : 1,
            newMultiplier: this.tierMultiplier(matchedTier),
            revenue,
            threshold: Number(matchedTier.minRevenueThreshold),
            periodStart: period.gte.toISOString(),
            periodEnd: period.lt.toISOString(),
          },
        },
      });
      return true;
    });
  }

  /**
   * Xem cấp bậc hiện tại và tiến độ lên hạng của KOL (Hỗ trợ Ngưỡng duy trì 60% & Ân hạn 30 ngày)
   */
  async getMyTierStatus(userId: string) {
    const profile = await this.prisma.collaboratorProfile.findUnique({
      where: { userId },
      include: { tier: true },
    });

    if (!profile) {
      throw new NotFoundException('Không tìm thấy hồ sơ cộng tác viên');
    }

    const tiers = await this.getAllTiers();
    if (!tiers.length) {
      throw new NotFoundException('Chưa có chính sách cấp bậc được cấu hình');
    }

    // Tính tổng doanh thu từ các đơn hàng thành công mà KOL này mang lại
    const period = this.previousMonthWindow();
    const sales = await this.previousMonthSales(userId, period);
    const vietnamMonth = new Date(period.lt.getTime() + 7 * 60 * 60 * 1000);
    const currentEvaluation = new Date(period.lt.getTime() + 15 * 60 * 1000);
    const nextEvaluationAt =
      Date.now() < currentEvaluation.getTime()
        ? currentEvaluation
        : new Date(
            Date.UTC(
              vietnamMonth.getUTCFullYear(),
              vietnamMonth.getUTCMonth() + 1,
              1,
              0,
              15,
            ) -
              7 * 60 * 60 * 1000,
          );
    const currentRevenue = sales.revenue;
    const totalOrders = sales.orderCount;

    let currentTier = profile.tier || tiers[0];
    if (!profile.tier) {
      await this.synchronizeTier(profile, currentTier, currentRevenue, period);
    }

    // Kiểm tra thăng hạng nếu GMV đạt ngưỡng cao hơn
    const higherTierCandidate = this.qualifiedTier(tiers, currentRevenue);
    if (
      Number(higherTierCandidate.minRevenueThreshold) >
      Number(currentTier.minRevenueThreshold)
    ) {
      await this.synchronizeTier(
        profile,
        higherTierCandidate,
        currentRevenue,
        period,
      );
      // A concurrent writer is accepted only when it selected the same policy.
      currentTier = higherTierCandidate;
    }

    const maintenanceThreshold = this.getMaintenanceThreshold(currentTier);
    const isMaintained = currentRevenue >= maintenanceThreshold;
    const revenueNeededToMaintain = Math.max(
      0,
      maintenanceThreshold - currentRevenue,
    );
    const maintenanceProgressPercentage =
      maintenanceThreshold > 0
        ? Math.min(
            100,
            Math.max(
              0,
              Math.round((currentRevenue / maintenanceThreshold) * 100),
            ),
          )
        : 100;

    const nextTier =
      tiers.find(
        (tier) =>
          Number(tier.minRevenueThreshold) >
          Number(currentTier.minRevenueThreshold),
      ) || null;

    let progressPercentage = 100;
    let revenueNeeded = 0;

    if (nextTier) {
      const nextThreshold = Number(nextTier.minRevenueThreshold);
      progressPercentage = Math.min(
        100,
        Math.max(0, Math.round((currentRevenue / nextThreshold) * 100)),
      );
      revenueNeeded = Math.max(0, nextThreshold - currentRevenue);
    }

    const cycleStatus: 'PROMOTED_OR_EXCEEDED' | 'MAINTAINED' | 'GRACE_PERIOD' =
      currentRevenue >= Number(currentTier.minRevenueThreshold)
        ? 'PROMOTED_OR_EXCEEDED'
        : isMaintained
          ? 'MAINTAINED'
          : 'GRACE_PERIOD';

    const stepDownTier = this.getStepDownTier(tiers, currentTier);
    const nowTime = Date.now();
    const evalTime = nextEvaluationAt.getTime();
    const daysRemaining = Math.max(
      1,
      Math.ceil((evalTime - nowTime) / (24 * 60 * 60 * 1000)),
    );

    let recommendedProducts: any[] = [];
    if (typeof this.prisma?.product?.findMany === 'function') {
      try {
        recommendedProducts = await this.prisma.product.findMany({
          where: {
            isActive: true,
            isAffiliateEnabled: true,
            moderationStatus: 'APPROVED',
            deletedAt: null,
          },
          select: {
            id: true,
            title: true,
            price: true,
            imageUrl: true,
            customCommissionRate: true,
            store: { select: { id: true, name: true, logoUrl: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 4,
        });
      } catch {
        recommendedProducts = [];
      }
    }

    return {
      currentTier: {
        id: currentTier.id,
        name: currentTier.name,
        commissionMultiplier: this.tierMultiplier(currentTier),
        maintenanceRatio: Number(currentTier.maintenanceRatio),
        minRevenueThreshold: Number(currentTier.minRevenueThreshold),
        maintenanceThreshold,
      },
      currentRevenue,
      totalOrders,
      revenueBasis: 'PREVIOUS_MONTH_VIETNAM',
      assessmentPeriod: {
        startsAt: period.gte.toISOString(),
        endsAt: period.lt.toISOString(),
      },
      nextEvaluationAt: nextEvaluationAt.toISOString(),
      qualifiedTier: {
        id: currentTier.id,
        name: currentTier.name,
        commissionMultiplier: this.tierMultiplier(currentTier),
        maintenanceRatio: Number(currentTier.maintenanceRatio),
        minRevenueThreshold: Number(currentTier.minRevenueThreshold),
      },
      nextTier: nextTier
        ? {
            id: nextTier.id,
            name: nextTier.name,
            minRevenueThreshold: Number(nextTier.minRevenueThreshold),
            commissionMultiplier: this.tierMultiplier(nextTier),
            maintenanceRatio: Number(nextTier.maintenanceRatio),
          }
        : null,
      progressPercentage,
      revenueNeeded,
      // Governance: Duy trì 60% & Ân hạn 30 ngày Soft Landing
      maintenanceThreshold,
      maintenanceProgressPercentage,
      revenueNeededToMaintain,
      isMaintained,
      cycleStatus,
      daysRemaining,
      stepDownTier:
        stepDownTier && stepDownTier.id !== currentTier.id
          ? {
              id: stepDownTier.id,
              name: stepDownTier.name,
              commissionMultiplier: this.tierMultiplier(stepDownTier),
            }
          : null,
      recommendedProducts,
    };
  }

  /**
   * Xếp hạng KOL theo GMV tháng trước, áp dụng Ngưỡng duy trì 60% và Soft Landing.
   */
  @Cron('15 0 1 * *', { timeZone: 'Asia/Ho_Chi_Minh' })
  async evaluateAllCollaborators() {
    const tiers = await this.getAllTiers();
    if (!tiers.length) {
      throw new NotFoundException('Chưa có chính sách cấp bậc được cấu hình');
    }

    const profiles = await this.prisma.collaboratorProfile.findMany({
      include: { tier: true },
    });

    let updatedCount = 0;
    const details: any[] = [];
    const period = this.previousMonthWindow();

    for (const p of profiles) {
      const totalRevenue = (await this.previousMonthSales(p.userId, period))
        .revenue;
      const currentTier = p.tier || tiers[0];
      const maintenanceThreshold = this.getMaintenanceThreshold(currentTier);

      let targetTier = currentTier;
      const higherTier = this.qualifiedTier(tiers, totalRevenue);

      if (
        Number(higherTier.minRevenueThreshold) >
        Number(currentTier.minRevenueThreshold)
      ) {
        // Thăng hạng mới
        targetTier = higherTier;
      } else if (totalRevenue >= maintenanceThreshold) {
        // Đạt ngưỡng duy trì 60% -> Giữ nguyên hạng
        targetTier = currentTier;
      } else {
        // Dưới ngưỡng duy trì -> Áp dụng Soft Landing: Hạ 1 bậc thay vì rớt sốc xuống Đồng
        targetTier = this.getStepDownTier(tiers, currentTier);
      }

      if (this.policyKey(currentTier) !== this.policyKey(targetTier)) {
        const changed = await this.synchronizeTier(
          p,
          targetTier,
          totalRevenue,
          period,
        );
        if (!changed) continue;
        updatedCount++;
        details.push({
          userId: p.userId,
          oldTier: currentTier.name,
          newTier: targetTier.name,
          revenue: totalRevenue,
        });
      }
    }

    return {
      message: `Đã hoàn tất quét và đánh giá cấp bậc cho ${profiles.length} cộng tác viên (duy trì theo từng bậc và Soft Landing)`,
      updatedCount,
      details,
    };
  }
}
