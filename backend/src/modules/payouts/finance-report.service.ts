import { costBreakdown, costFile, costSource } from './finance-cost-detail';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ReturnRequestStatus, UserRole } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import { actualPayoutWhere, isTestPayout } from './payout-environment';
import { COMMISSION_HOLD_DAYS } from '../commissions/commission.constants';
import { cleanGoodsRevenue } from './finance-revenue';
import { escrowProductIncome } from './escrow-product-income';
import { payoutFeeAccount, payoutFeeAccountAliases } from './finance-posting';
import { escrowWalletBalances } from './escrow-wallet-summary';
import { escrowReportWhere, type EscrowReportFilters } from './escrow-report-query';

const resolvedReturnStatuses: ReturnRequestStatus[] = ['CLOSED', 'EXPIRED', 'COMPLETED', 'REFUNDED'];
const waitingExchangeStatuses: ReturnRequestStatus[] = ['EXCHANGE_SHIPPED', 'AWAITING_CUSTOMER_CONFIRMATION'];

function escrowReviewWhere(includeWaitingExchange: boolean): Prisma.CommissionWhereInput {
  return {
    status: 'PENDING',
    order: { OR: [
      { rawPayload: { path: ['selfReferralReviewRequired'], equals: true } },
      { returnRequests: { some: { OR: [
        { status: { notIn: includeWaitingExchange ? resolvedReturnStatuses : [...resolvedReturnStatuses, ...waitingExchangeStatuses] } },
        { dispute: { is: { status: 'OPEN' } } },
      ] } } },
    ] },
  };
}

@Injectable()
export class FinanceReportService {
  constructor(private readonly prisma: PrismaService) {}

  async pendingWork(userId: string) {
    const [kol, customer, escrow, policies, grants, exchangeCandidates, rewardPolicies, paidMonths] = await Promise.all([
      this.prisma.payoutRequest.count({ where: { status: 'PENDING' } }),
      this.prisma.customerWithdrawal.count({ where: { status: 'PENDING' } }),
      this.prisma.commission.count({ where: escrowReviewWhere(true) }),
      this.prisma.storeMonthlyRewardPolicy.findMany({ where: { status: 'PENDING', createdBy: { not: userId } }, select: { yearMonth: true } }),
      this.prisma.storeMonthlyRewardGrant.findMany({ where: { status: 'PENDING', requestedBy: { not: userId }, policy: { status: 'APPROVED' } }, select: { policy: { select: { yearMonth: true } } } }),
      this.prisma.commission.findMany({
        where: { status: 'PENDING', order: { returnRequests: { some: { status: { in: waitingExchangeStatuses } } } } },
        select: { order: { select: { rawPayload: true, returnRequests: { select: { status: true, dispute: { select: { status: true } } } } } } },
      }),
      this.prisma.storeMonthlyRewardPolicy.findMany({
        select: { yearMonth: true, status: true, grants: { select: { status: true } } },
      }),
      this.prisma.monthlyBonusResult.groupBy({
        by: ['yearMonth'], where: { status: 'PAID', store: { isDeleted: false } },
      }),
    ]);
    const periodMap = new Map<string, { month: string; pending: number; approved: number; rejected: number; other: number }>();
    for (const policy of rewardPolicies) {
      const period = periodMap.get(policy.yearMonth) ?? { month: policy.yearMonth, pending: 0, approved: 0, rejected: 0, other: 0 };
      for (const status of [policy.status, ...policy.grants.map(grant => grant.status)]) {
        if (status === 'PENDING') period.pending++;
        else if (status === 'APPROVED' || status === 'PAID') period.approved++;
        else if (status === 'REJECTED') period.rejected++;
        else period.other++;
      }
      periodMap.set(policy.yearMonth, period);
    }
    for (const { yearMonth } of paidMonths) {
      if (!periodMap.has(yearMonth)) {
        periodMap.set(yearMonth, { month: yearMonth, pending: 0, approved: 0, rejected: 0, other: 0 });
      }
    }
    const escrowWaitingExchange = exchangeCandidates.filter(item => {
      const risk = item.order.rawPayload as Prisma.JsonObject | null;
      const active = item.order.returnRequests.filter(claim => !resolvedReturnStatuses.includes(claim.status));
      return risk?.selfReferralReviewRequired !== true && !item.order.returnRequests.some(claim => claim.dispute?.status === 'OPEN')
        && active.length > 0 && active.every(claim => waitingExchangeStatuses.includes(claim.status));
    }).length;
    return { kol, customer, escrow, escrowWaitingExchange, monthly: { policies: policies.length, grants: grants.length, total: policies.length + grants.length,
      months: [...new Set([...policies.map(p => p.yearMonth), ...grants.map(g => g.policy.yearMonth)])].sort(),
      periods: [...periodMap.values()].sort((a, b) => a.month.localeCompare(b.month)),
    }, checkedAt: new Date().toISOString() };
  }

  async storePnl(storeId: string, userId: string, role: UserRole, includeEntries = false) {
    const store = await this.prisma.store.findFirst({
      where: { id: storeId, isDeleted: false },
      select: { id: true, ownerId: true, name: true },
    });
    if (!store) throw new NotFoundException('Không tìm thấy nhãn hàng');
    if (role === UserRole.SHOP_MANAGER) {
      const staff = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { storeId: true },
      });
      if (store.ownerId !== userId && staff?.storeId !== storeId)
        throw new ForbiddenException('Không được xem tài chính nhãn hàng khác');
    }
    const [
      orders,
      commissions,
      bonuses,
      samples,
      costs,
      sampleRequests,
      bonusClawbacks,
      unrecognizedCommissions,
    ] = await Promise.all([
      this.prisma.order.findMany({
        where: { storeId, status: 'COMPLETED' },
        select: {
          id: true,
          externalOrderSn: true,
          subtotalAmount: true,
          finalAmount: true,
          couponDiscountAmount: true,
          discountAmount: true,
          refundedAmount: true,
        },
      }),
      this.prisma.commission.aggregate({
        where: { order: { storeId, status: 'COMPLETED' }, status: { not: 'REVERSED' } },
        _sum: { commissionAmount: true },
      }),
      this.prisma.monthlyBonusResult.aggregate({
        where: { storeId, status: 'PAID' },
        _sum: { bonusAmount: true },
      }),
      this.prisma.sampleShippingCharge.aggregate({
        where: { storeId, payer: 'SHOP' },
        _sum: { amount: true },
      }),
      this.prisma.financeCostEntry.findMany({ where: { storeId } }),
      this.prisma.sampleProductRequest.findMany({
        where: { product: { storeId }, trackingNumber: { not: null } },
        select: { id: true },
      }),
      this.prisma.bonusAdjustment.aggregate({
        where: {
          storeId,
          status: 'APPLIED',
          originalSettlement: { status: 'PAID' },
        },
        _sum: { adjustmentAmount: true },
      }),
      this.prisma.commission.aggregate({
        where: { order: { storeId, status: { not: 'COMPLETED' } }, status: { not: 'REVERSED' } },
        _sum: { commissionAmount: true },
      }),
    ]);
    const zero = new Prisma.Decimal(0);
    const netRevenue = orders.reduce(
      (sum, order) => sum.plus(cleanGoodsRevenue(order)),
      zero,
    );
    const commission = commissions._sum.commissionAmount ?? zero;
    const bonus = (bonuses._sum.bonusAmount ?? zero).plus(
      bonusClawbacks._sum.adjustmentAmount ?? 0,
    );
    const shipping = samples._sum.amount ?? zero;
    const costBySubject = new Map(
      costs.map((row) => [`${row.subjectType}:${row.subjectId}`, row.amount]),
    );
    const cogsComplete = orders.every((order) =>
      costBySubject.has(`ORDER:${order.id}`),
    );
    const samplesComplete = sampleRequests.every((sample) =>
      costBySubject.has(`SAMPLE:${sample.id}`),
    );
    const cogs = orders
      .reduce((sum, order) => {
        const amount = costBySubject.get(`ORDER:${order.id}`) ?? zero;
        const retained = order.finalAmount.gt(0)
          ? Prisma.Decimal.max(
              0,
              order.finalAmount.minus(order.refundedAmount),
            ).div(order.finalAmount)
          : zero;
        return sum.plus(amount.mul(retained));
      }, zero)
      .toDecimalPlaces(2);
    const sampleProductCost = sampleRequests.reduce(
      (sum, sample) => sum.plus(costBySubject.get(`SAMPLE:${sample.id}`) ?? 0),
      zero,
    );
    const marketing = commission
      .plus(bonus)
      .plus(shipping)
      .plus(sampleProductCost);
    const canEdit = role === UserRole.SYSTEM_ADMIN || role === UserRole.SYSTEM_MANAGER;
    const costEntries = includeEntries && canEdit ? (() => {
      const codes = new Map(orders.map(order => [order.id, order.externalOrderSn]));
      const sampleIds = new Set(sampleRequests.map(sample => sample.id));
      return costs.filter(row =>
        (row.subjectType === 'ORDER' && codes.has(row.subjectId)) ||
        (row.subjectType === 'SAMPLE' && sampleIds.has(row.subjectId)),
      ).map(row => ({
        subjectType: row.subjectType,
        subjectId: row.subjectId,
        code: row.subjectType === 'ORDER' ? codes.get(row.subjectId) : null,
        amount: row.amount.toFixed(2),
        evidence: row.evidence,
      }));
    })() : undefined;
    return {
      storeId,
      storeName: store.name,
      ...(costEntries && { costEntries }),
      scope: 'ALL_TIME',
      recognitionBasis: 'COMPLETED_ORDERS',
      unrecognizedCommissions: (unrecognizedCommissions._sum.commissionAmount ?? zero).toFixed(2),
      netRevenue: netRevenue.toFixed(2),
      commissions: commission.toFixed(2),
      monthlyBonuses: bonus.toFixed(2),
      sampleShipping: shipping.toFixed(2),
      knownMarketingExpense: marketing.toFixed(2),
      sampleProductCost: samplesComplete ? sampleProductCost.toFixed(2) : null,
      cogs: cogsComplete ? cogs.toFixed(2) : null,
      contributionProfit:
        cogsComplete && samplesComplete
          ? netRevenue.minus(cogs).minus(marketing).toFixed(2)
          : null,
      missingCostSources: [
        ...(!cogsComplete ? ['COGS'] : []),
        ...(!samplesComplete ? ['SAMPLE_PRODUCT_COST'] : []),
      ],
      ordersMissingCost: orders
        .filter((order) => !costBySubject.has(`ORDER:${order.id}`))
        .map((order) => ({ id: order.id, code: order.externalOrderSn })),
      samplesMissingCost: sampleRequests
        .filter((sample) => !costBySubject.has(`SAMPLE:${sample.id}`))
        .map((sample) => sample.id),
    };
  }

  async executive(yearMonth?: string) {
    if (yearMonth && !/^\d{4}-(0[1-9]|1[0-2])$/.test(yearMonth)) throw new BadRequestException('Kỳ báo cáo phải có dạng YYYY-MM');
    const [year, month] = (yearMonth ?? '').split('-').map(Number);
    const period = yearMonth ? { gte: new Date(Date.UTC(year, month - 1, 1, -7)), lt: new Date(Date.UTC(year, month, 1, -7)) } : undefined;
    const completedOrder = { status: 'COMPLETED' as const, ...(period ? { completedAt: period } : {}) };
    const sandboxFilter: Prisma.PayoutRequestWhereInput = { OR: [{ transferProvider: 'BIDV_SANDBOX' }, { bankRefCode: { startsWith: 'SBX-' } }] };
    return this.prisma.$transaction(
      async (tx) => {
        const [orders, commissions, bonuses, wallets, payouts, bonusClawbacks, unrecognizedCommissions, sandboxPayouts] =
          await Promise.all([
            tx.order.findMany({ where: completedOrder }),
            tx.commission.aggregate({
              where: { status: { not: 'REVERSED' }, order: completedOrder },
              _sum: { commissionAmount: true },
            }),
            tx.monthlyBonusResult.aggregate({
              where: { status: 'PAID', ...(yearMonth ? { yearMonth } : {}) },
              _sum: { bonusAmount: true },
            }),
            tx.wallet.aggregate({
              where: { collaborator: { role: UserRole.COLLABORATOR } },
              _sum: { pendingBalance: true, availableBalance: true },
            }),
            tx.payoutRequest.aggregate({
              where: { status: 'APPROVED', ...(period ? { processedAt: period } : {}), AND: [
                { OR: [{ transferProvider: null }, { transferProvider: { not: 'BIDV_SANDBOX' } }] },
                { OR: [{ bankRefCode: null }, { bankRefCode: { not: { startsWith: 'SBX-' } } }] },
              ] },
              _sum: { amount: true, taxAmount: true, netAmount: true },
              _count: true,
            }),
            tx.bonusAdjustment.aggregate({
              where: {
                status: 'APPLIED',
                originalSettlement: { status: 'PAID' },
                ...(yearMonth ? { targetYearMonth: yearMonth } : {}),
              },
              _sum: { adjustmentAmount: true },
            }),
            tx.commission.aggregate({
              where: { status: { not: 'REVERSED' }, order: { status: { not: 'COMPLETED' }, ...(period ? { createdAt: period } : {}) } },
              _sum: { commissionAmount: true },
            }),
            tx.payoutRequest.aggregate({ where: { status: 'APPROVED', ...(period ? { processedAt: period } : {}), ...sandboxFilter }, _sum: { netAmount: true, taxAmount: true }, _count: true }),
          ]);
        const gmv = orders.reduce(
          (sum, order) => sum.plus(order.subtotalAmount),
          new Prisma.Decimal(0),
        );
        const revenue = orders.reduce(
          (sum, order) => sum.plus(cleanGoodsRevenue(order)),
          new Prisma.Decimal(0),
        );
        const expense = (
          commissions._sum.commissionAmount ?? new Prisma.Decimal(0)
        )
          .plus(bonuses._sum.bonusAmount ?? 0)
          .plus(bonusClawbacks._sum.adjustmentAmount ?? 0);
        return {
          asOf: new Date().toISOString(),
          scope: yearMonth ? 'MONTH' : 'ALL_TIME',
          yearMonth: yearMonth ?? null,
          walletScope: 'CURRENT_BALANCE',
          sandboxNetPaid: (sandboxPayouts._sum.netAmount ?? new Prisma.Decimal(0)).toFixed(2),
          sandboxTaxWithheld: (sandboxPayouts._sum.taxAmount ?? new Prisma.Decimal(0)).toFixed(2),
          sandboxPaidCount: sandboxPayouts._count,
          recognitionBasis: 'COMPLETED_ORDERS',
          unrecognizedCommissions: (unrecognizedCommissions._sum.commissionAmount ?? new Prisma.Decimal(0)).toFixed(2),
          holdDays: COMMISSION_HOLD_DAYS,
          gmv: gmv.toFixed(2),
          netRevenue: revenue.toFixed(2),
          ordersCount: orders.length,
          affiliateExpense: expense.toFixed(2),
          affiliateExpenseRatio: revenue.gt(0)
            ? expense.div(revenue).mul(100).toFixed(2)
            : null,
          escrowPending: (
            wallets._sum.pendingBalance ?? new Prisma.Decimal(0)
          ).toFixed(2),
          availableEarnings: (
            wallets._sum.availableBalance ?? new Prisma.Decimal(0)
          ).toFixed(2),
          grossPaid: (payouts._sum.amount ?? new Prisma.Decimal(0)).toFixed(2),
          netPaid: (payouts._sum.netAmount ?? new Prisma.Decimal(0)).toFixed(2),
          operatingFeeRevenue: (payouts._sum.taxAmount ?? new Prisma.Decimal(0)).toFixed(2),
          operatingFeeRecognition: 'COMPLETED_REAL_PAYOUTS',
          taxWithheld: (
            payouts._sum.taxAmount ?? new Prisma.Decimal(0)
          ).toFixed(2),
          paidCount: payouts._count,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async productCost(productId: string, userId: string, amount?: string) {
    return this.prisma.$transaction(async tx => {
      const product = await tx.product.findFirst({
        where: { id: productId, isDeleted: false, store: {
          isDeleted: false, isActive: true,
          OR: [{ ownerId: userId }, { staffMembers: { some: { id: userId } } }],
        } },
        select: { storeId: true, unitCost: { select: { amount: true, storeId: true } } },
      });
      if (!product) throw new NotFoundException('Không tìm thấy sản phẩm thuộc cửa hàng bạn quản lý.');
      const { storeId, unitCost } = product;
      const previous = unitCost?.storeId === storeId ? unitCost.amount.toFixed(2) : null;
      if (amount === undefined) return { amount: previous };
      const data = { storeId, amount: new Prisma.Decimal(amount), recordedById: userId };
      await tx.productUnitCost.upsert({
        where: { productId }, create: { productId, ...data }, update: { ...data, recordedAt: new Date() },
      });
      await tx.auditLog.create({ data: { userId, action: 'SET_PRODUCT_UNIT_COST', details: { storeId, productId, previous, amount } } });
      return { amount };
    });
  }

  async monthlyCosts(yearMonth: string) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(yearMonth ?? ''))
      throw new BadRequestException('Kỳ giá vốn phải có dạng YYYY-MM');
    const [year, month] = yearMonth.split('-').map(Number);
    const period = { gte: new Date(Date.UTC(year, month - 1, 1, -7)), lt: new Date(Date.UTC(year, month, 1, -7)) };
    const store = { select: { id: true, name: true } };
    const [orders, samples, stores] = await Promise.all([
      this.prisma.order.findMany({
        where: { status: 'COMPLETED', completedAt: period },
        select: { id: true, externalOrderSn: true, completedAt: true, store },
      }),
      this.prisma.sampleProductRequest.findMany({
        where: { trackingNumber: { not: null }, OR: [{ grantedAt: period }, { grantedAt: null, createdAt: period }] },
        select: { id: true, grantedAt: true, createdAt: true, product: { select: { store } } },
      }),
      this.prisma.store.findMany({ where: { isActive: true, isDeleted: false }, select: store.select }),
    ]);
    const subjects = [
      ...orders.map(o => ({ subjectType: 'ORDER', subjectId: o.id, code: o.externalOrderSn || o.id.slice(0, 8).toUpperCase(), store: o.store, date: o.completedAt! })),
      ...samples.map(s => ({ subjectType: 'SAMPLE', subjectId: s.id, code: s.id.slice(0, 8).toUpperCase(), store: s.product.store, date: s.grantedAt ?? s.createdAt })),
    ];
    const entries = await this.prisma.financeCostEntry.findMany({
      where: { subjectId: { in: subjects.map(s => s.subjectId) } },
      select: { subjectId: true, subjectType: true, storeId: true, amount: true, evidence: true },
    });
    const bySubject = new Map(entries.map(e => [e.subjectType + ':' + e.subjectId, e]));
    const items = subjects.sort((a, b) => b.date.getTime() - a.date.getTime() || a.subjectId.localeCompare(b.subjectId))
      .map(({ subjectType, subjectId, code, store }) => {
        const entry = bySubject.get(subjectType + ':' + subjectId);
        const cost = entry?.storeId === store.id ? entry : null;
        return { subjectType, subjectId, code, storeId: store.id, storeName: store.name,
          amount: cost?.amount.toFixed(2) ?? null, evidence: cost?.evidence ?? '' };
      });
    return { yearMonth, items, stores };
  }

  async costDetails(storeId: string, subjectType: string, subjectId: string) {
    const [source, entry] = await Promise.all([
      costSource(this.prisma, storeId, subjectType, subjectId),
      this.prisma.financeCostEntry.findFirst({
        where: { storeId, subjectType, subjectId },
        select: { id: true, amount: true, evidence: true, recordedAt: true, detail: { select: { lines: true, fileName: true } } },
      }),
    ]);
    const saved = entry?.detail?.lines;
    const prices = new Map<string, string>();
    if (Array.isArray(saved)) for (const line of saved) {
      if (line && typeof line === 'object' && !Array.isArray(line) && typeof line.id === 'string' && typeof line.unitCost === 'string')
        prices.set(line.id, line.unitCost);
    }
    return {
      date: source.date, version: entry?.recordedAt.toISOString() ?? 'new',
      amount: entry?.amount.toFixed(2) ?? null, evidence: entry?.evidence ?? '',
      attachment: entry?.detail?.fileName ? { entryId: entry.id, name: entry.detail.fileName } : null,
      items: source.items.map(({ id, product, variant, quantity }) => ({
        id, quantity, title: product.title, variant: variant?.name || product.sku,
        imageUrl: variant?.imageUrl || product.imageUrl,
        unitCost: prices.get(id) ?? (entry && source.items.length === 1 && quantity === 1 ? entry.amount.toFixed(2) : null),
      })),
    };
  }

  async recordCost(storeId: string, actorId: string, input: {
    subjectType: string; subjectId: string; amount: string; evidence: string; lines?: string; version?: string;
  }, file?: Express.Multer.File) {
    const { subjectType, subjectId, evidence, amount } = input;
    if (!['ORDER', 'SAMPLE'].includes(subjectType) || !/^[0-9a-f-]{36}$/i.test(subjectId ?? '') ||
        typeof amount !== 'string' || !/^\d{1,13}(\.\d{1,2})?$/.test(amount) ||
        typeof evidence !== 'string' || !evidence.trim() || evidence.length > 500)
      throw new BadRequestException('Kiểm tra giá vốn và căn cứ kế toán.');
    const attachment = file ? costFile(file) : undefined;
    return this.prisma.$transaction(async tx => {
      const source = await costSource(tx, storeId, subjectType, subjectId);
      const where = { subjectType_subjectId: { subjectType, subjectId } };
      const current = await tx.financeCostEntry.findUnique({ where, select: {
        storeId: true, recordedAt: true, detail: { select: { entryId: true } },
      } });
      if ((current && current.storeId !== storeId) ||
          (input.version !== undefined && input.version !== (current?.recordedAt.toISOString() ?? 'new')))
        throw new ConflictException('Dữ liệu đã thay đổi. Hãy mở lại khoản này để kiểm tra.');
      const breakdown = input.lines === undefined ? null : costBreakdown(source.items, input.lines);
      if (!breakdown && (attachment || current?.detail || input.version !== undefined))
        throw new BadRequestException('Cần chi tiết giá vốn từng sản phẩm.');
      if (breakdown && !breakdown.total.equals(amount))
        throw new BadRequestException('Tổng giá vốn chưa khớp với chi tiết sản phẩm.');
      const data = { amount: breakdown?.total ?? new Prisma.Decimal(amount), evidence: evidence.trim(), recordedById: actorId };
      const row = await tx.financeCostEntry.upsert({
        where, create: { storeId, subjectType, subjectId, ...data },
        update: { ...data, recordedAt: new Date() }, select: { id: true },
      });
      if (breakdown) {
        const detail = { lines: breakdown.lines, ...attachment };
        await tx.financeCostDetail.upsert({
          where: { entryId: row.id }, create: { entryId: row.id, ...detail }, update: detail,
        });
      }
      await tx.auditLog.create({ data: {
        userId: actorId, action: 'RECORD_ACTUAL_FINANCE_COST',
        details: { id: row.id, storeId, subjectType, subjectId, amount, evidence: data.evidence,
          lines: breakdown?.lines ?? [], uploadedFile: attachment?.fileName ?? null },
      } });
      return { id: row.id };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async monthlyTax(yearMonth: string, includeCertificates = false) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(yearMonth ?? ''))
      throw new BadRequestException('Kỳ phí vận hành phải có dạng YYYY-MM');
    const [year, month] = yearMonth.split('-').map(Number);
    const start = new Date(Date.UTC(year, month - 1, 1, -7));
    const end = new Date(Date.UTC(year, month, 1, -7));
    const items = await this.prisma.payoutRequest.findMany({
      where: { status: 'APPROVED', processedAt: { gte: start, lt: end } },
      select: {
        id: true,
        collaboratorId: true,
        amount: true,
        taxAmount: true,
        netAmount: true,
        bankRefCode: true,
        transferProvider: true,
        processedAt: true,
        collaborator: {
          select: {
            fullName: true,
            avatarUrl: true,
            collaboratorProfile: { select: { taxCode: true, avatarUrl: true } },
          },
        },
      },
      orderBy: [{ processedAt: 'asc' }, { id: 'asc' }],
    });
    const realItems = items.filter(row => !isTestPayout(row));
    const sandboxItems = items.filter(isTestPayout);
    const taxedIds = includeCertificates
      ? realItems.filter(row => row.taxAmount.gt(0)).map(row => row.id)
      : [];
    const certificates = taxedIds.length
      ? await this.prisma.payoutTaxCertificate.findMany({
          where: { payoutId: { in: taxedIds } },
          select: { payoutId: true, issuer: true, certificateNumber: true, issuedAt: true },
        })
      : [];
    const certificatesByPayout = new Map(certificates.map(row => [row.payoutId, row]));
    const total = (rows: typeof items, key: 'amount' | 'taxAmount' | 'netAmount') =>
      rows
        .reduce((sum, row) => sum.plus(row[key]), new Prisma.Decimal(0))
        .toFixed(2);
    return {
      yearMonth,
      items: includeCertificates
        ? realItems.map(row => ({ ...row, certificate: certificatesByPayout.get(row.id) ?? null }))
        : realItems,
      gross: total(realItems, 'amount'),
      tax: total(realItems, 'taxAmount'),
      operatingFeeRevenue: total(realItems, 'taxAmount'),
      net: total(realItems, 'netAmount'),
      sandbox: { count: sandboxItems.length, gross: total(sandboxItems, 'amount'), tax: total(sandboxItems, 'taxAmount'), net: total(sandboxItems, 'netAmount') },
      missingTaxCodes: [],
    };
  }

  async reconcileLedger(yearMonth?: string) {
    if (yearMonth) return this.reconcileMonth(yearMonth);
    return this.prisma.$transaction(
      async (tx) => {
        const [wallets, reserved, debits, credits] = await Promise.all([
          tx.wallet.aggregate({
            _sum: {
              availableBalance: true,
              pendingBalance: true,
              shoppingBalance: true,
            },
          }),
          tx.payoutRequest.aggregate({
            where: { status: { in: ['PENDING', 'PROCESSING'] } },
            _sum: { amount: true },
          }),
          tx.financePosting.groupBy({
            by: ['debitAccount'],
            _sum: { amount: true },
          }),
          tx.financePosting.groupBy({
            by: ['creditAccount'],
            _sum: { amount: true },
          }),
        ]);
        const book = (account: string) =>
          new Prisma.Decimal(
            credits.find((row) => row.creditAccount === account)?._sum.amount ??
              0,
          ).minus(
            debits.find((row) => row.debitAccount === account)?._sum.amount ??
              0,
          );
        const buckets = [
          ['PARTNER_EARNINGS_PAYABLE', wallets._sum.availableBalance],
          ['AFFILIATE_ESCROW', wallets._sum.pendingBalance],
          ['CUSTOMER_FUNDS', wallets._sum.shoppingBalance],
          ['PAYOUT_RESERVED', reserved._sum.amount],
        ] as const;
        const items = buckets.map(([account, value]) => {
          const expected = new Prisma.Decimal(value ?? 0),
            actual = book(account);
          return {
            account,
            walletAmount: expected.toFixed(2),
            bookAmount: actual.toFixed(2),
            difference: actual.minus(expected).toFixed(2),
          };
        });
        return {
          asOf: new Date().toISOString(),
          balanced: items.every((row) => row.difference === '0.00'),
          items,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  private async reconcileMonth(yearMonth: string) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(yearMonth))
      throw new BadRequestException('Kỳ đối soát phải có dạng YYYY-MM');
    const [year, month] = yearMonth.split('-').map(Number);
    const start = new Date(Date.UTC(year, month - 1, 1, -7));
    const end = new Date(Date.UTC(year, month, 1, -7));
    return this.prisma.$transaction(async tx => {
      const [ledgers, postings, created, completed, paid, customerPaid] = await Promise.all([
        tx.financialLedger.groupBy({ by: ['balanceBucket'], where: { createdAt: { gte: start, lt: end } }, _sum: { amount: true } }),
        tx.financePosting.findMany({ where: { createdAt: { gte: start, lt: end } }, select: { debitAccount: true, creditAccount: true, amount: true, referenceType: true } }),
        tx.payoutRequest.aggregate({ where: { createdAt: { gte: start, lt: end } }, _sum: { amount: true } }),
        tx.payoutRequest.aggregate({ where: { status: { in: ['APPROVED', 'REJECTED'] }, processedAt: { gte: start, lt: end } }, _sum: { amount: true } }),
        tx.payoutRequest.findMany({ where: { status: 'APPROVED', processedAt: { gte: start, lt: end } }, select: { transferProvider: true, bankRefCode: true, netAmount: true, taxAmount: true } }),
        tx.customerWithdrawal.aggregate({ where: { status: 'APPROVED', processedAt: { gte: start, lt: end } }, _sum: { amount: true } }),
      ]);
      // This row compares completed withdrawals only, excluding bank receipts/top-ups.
      const book = (account: string) => postings.filter(row => account !== 'CORPORATE_BANK' || ['PAYOUT_REQUEST', 'CUSTOMER_WITHDRAWAL'].includes(row.referenceType)).reduce((sum, row) => sum.plus(payoutFeeAccount(row.creditAccount) === account ? row.amount : 0).minus(payoutFeeAccount(row.debitAccount) === account ? row.amount : 0), new Prisma.Decimal(0));
      const movement = (bucket: string) => new Prisma.Decimal(ledgers.find(row => row.balanceBucket === bucket)?._sum.amount ?? 0);
      const paidTotal = (sandbox: boolean, key: 'netAmount' | 'taxAmount') => paid.filter(row => (row.transferProvider === 'BIDV_SANDBOX' || !!row.bankRefCode?.startsWith('SBX-')) === sandbox).reduce((sum, row) => sum.plus(row[key]), new Prisma.Decimal(0));
      const values = [
        ['PARTNER_EARNINGS_PAYABLE', movement('AVAILABLE')],
        ['AFFILIATE_ESCROW', movement('PENDING')],
        ['CUSTOMER_FUNDS', movement('SHOPPING')],
        ['PAYOUT_RESERVED', new Prisma.Decimal(created._sum.amount ?? 0).minus(completed._sum.amount ?? 0)],
        ['CORPORATE_BANK', paidTotal(false, 'netAmount').plus(customerPaid._sum.amount ?? 0)],
        ['OPERATING_FEE_REVENUE', paidTotal(false, 'taxAmount')],
        ['BIDV_SANDBOX_BANK', paidTotal(true, 'netAmount')],
        ['SANDBOX_OPERATING_FEE', paidTotal(true, 'taxAmount')],
      ] as const;
      const items = values.map(([account, expected]) => ({ account, walletAmount: expected.toFixed(2), bookAmount: book(account).toFixed(2), difference: book(account).minus(expected).toFixed(2) }));
      return { yearMonth, basis: 'MONTHLY_MOVEMENT', start, end, asOf: new Date().toISOString(), balanced: items.every(row => row.difference === '0.00'), items };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  }

  async reconciliationDetails(yearMonth: string, account: string, page = 1) {
    account = payoutFeeAccount(account);
    const buckets: Record<string, 'AVAILABLE' | 'PENDING' | 'SHOPPING'> = {
      PARTNER_EARNINGS_PAYABLE: 'AVAILABLE', AFFILIATE_ESCROW: 'PENDING', CUSTOMER_FUNDS: 'SHOPPING',
    };
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(yearMonth ?? '') || !Number.isInteger(page) || page < 1 ||
      ![...Object.keys(buckets), 'PAYOUT_RESERVED', 'CORPORATE_BANK', 'OPERATING_FEE_REVENUE', 'BIDV_SANDBOX_BANK', 'SANDBOX_OPERATING_FEE'].includes(account))
      throw new BadRequestException('Kỳ, tài khoản hoặc trang đối soát không hợp lệ');
    const [year, month] = yearMonth.split('-').map(Number);
    const period = { gte: new Date(Date.UTC(year, month - 1, 1, -7)), lt: new Date(Date.UTC(year, month, 1, -7)) };
    const take = 20, skip = (page - 1) * take;
    return this.prisma.$transaction(async tx => {
      const where: Prisma.FinancePostingWhereInput = { createdAt: period, OR: [{ debitAccount: { in: payoutFeeAccountAliases(account) } }, { creditAccount: { in: payoutFeeAccountAliases(account) } }],
        ...(account === 'CORPORATE_BANK' ? { referenceType: { in: ['PAYOUT_REQUEST', 'CUSTOMER_WITHDRAWAL'] } } : {}) };
      const [bookRows, bookCount] = await Promise.all([
        tx.financePosting.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip, take }),
        tx.financePosting.count({ where }),
      ]);
      const linked = await tx.payoutRequest.findMany({ where: { id: { in: bookRows.filter(row => ['PAYOUT_REQUEST', 'PAYOUT_SANDBOX'].includes(row.referenceType)).map(row => row.referenceId) } }, select: { id: true, createdAt: true, processedAt: true, status: true } });
      const book = bookRows.map(row => ({ ...row, debitAccount: payoutFeeAccount(row.debitAccount), creditAccount: payoutFeeAccount(row.creditAccount), amount: row.amount.toFixed(2), signedAmount: (payoutFeeAccount(row.creditAccount) === account ? row.amount : row.amount.negated()).toFixed(2), payout: linked.find(payout => payout.id === row.referenceId) ?? null }));
      type Source = { id: string; referenceId: string | null; referenceType: string; createdAt: Date; amount: string; status?: string; processedAt?: Date | null };
      let source: Source[] = [], sourceCount = 0, sourceHasMore = false;
      if (buckets[account]) {
        const sourceWhere = { balanceBucket: buckets[account], createdAt: period };
        const [rows, count] = await Promise.all([
          tx.financialLedger.findMany({ where: sourceWhere, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip, take }),
          tx.financialLedger.count({ where: sourceWhere }),
        ]);
        sourceCount = count;
        sourceHasMore = count > page * take;
        source = rows.map(row => ({ id: row.id, referenceId: row.referenceId, referenceType: row.referenceType ?? row.transactionType, createdAt: row.createdAt, amount: row.amount.toFixed(2) }));
      } else {
        const payoutWhere: Prisma.PayoutRequestWhereInput = account === 'PAYOUT_RESERVED'
          ? { OR: [{ createdAt: period }, { status: { in: ['APPROVED', 'REJECTED'] }, processedAt: period }] }
          : { status: 'APPROVED', processedAt: period };
        if (account !== 'PAYOUT_RESERVED') {
          const sandbox: Prisma.PayoutRequestWhereInput = { OR: [{ transferProvider: 'BIDV_SANDBOX' }, { bankRefCode: { startsWith: 'SBX-' } }] };
          payoutWhere.AND = [account.startsWith('BIDV_') || account.startsWith('SANDBOX_') ? sandbox : actualPayoutWhere];
        }
        const [rows, count] = await Promise.all([
          tx.payoutRequest.findMany({ where: payoutWhere, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip, take }),
          tx.payoutRequest.count({ where: payoutWhere }),
        ]);
        sourceCount = count;
        sourceHasMore = count > page * take;
        for (const row of rows) {
          const base = { referenceId: row.id, referenceType: 'PAYOUT_REQUEST', status: row.status, processedAt: row.processedAt };
          if (account === 'PAYOUT_RESERVED') {
            if (row.createdAt >= period.gte && row.createdAt < period.lt) source.push({ ...base, id: `${row.id}:created`, createdAt: row.createdAt, amount: row.amount.toFixed(2) });
            if (row.processedAt && row.processedAt >= period.gte && row.processedAt < period.lt && ['APPROVED', 'REJECTED'].includes(row.status)) source.push({ ...base, id: `${row.id}:closed`, createdAt: row.processedAt, amount: row.amount.negated().toFixed(2) });
          } else source.push({ ...base, id: row.id, createdAt: row.processedAt!, amount: (account === 'OPERATING_FEE_REVENUE' || account === 'SANDBOX_OPERATING_FEE' ? row.taxAmount : row.netAmount).toFixed(2) });
        }
        if (account === 'CORPORATE_BANK') {
          const customerWhere = { status: 'APPROVED' as const, processedAt: period };
          const [rows, count] = await Promise.all([
            tx.customerWithdrawal.findMany({ where: customerWhere, orderBy: [{ processedAt: 'desc' }, { id: 'desc' }], skip, take }),
            tx.customerWithdrawal.count({ where: customerWhere }),
          ]);
          sourceCount += count;
          sourceHasMore ||= count > page * take;
          source.push(...rows.map(row => ({ id: row.id, referenceId: row.id, referenceType: 'CUSTOMER_WITHDRAWAL', createdAt: row.processedAt!, amount: row.amount.toFixed(2), status: row.status })));
        }
      }
      return { yearMonth, account, page, take, book, bookCount, source, sourceCount,
        hasMore: bookCount > page * take || sourceHasMore };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  }

  async escrowMovements(id: string, page = 1) {
    if (!Number.isInteger(page) || page < 1)
      throw new BadRequestException('Trang không hợp lệ');
    const commission = await this.prisma.commission.findUnique({
      where: { id },
      select: {
        id: true,
        collaboratorId: true,
        order: { select: { externalOrderSn: true, refunds: { select: { id: true } } } },
        status: true,
        dealBonusAmount: true,
        dealBonusStatus: true,
      },
    });
    if (!commission) throw new NotFoundException('Không tìm thấy khoản thù lao');
    const [dealEvents, voucherCorrections] = await Promise.all([this.prisma.auditLog.findMany({
      where: { userId: commission.collaboratorId, action: 'CONDITIONAL_DEAL_MOVEMENT', details: { path: ['commissionId'], equals: commission.id } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * 10, take: 11,
      select: { id: true, createdAt: true, details: true },
    }), this.prisma.auditLog.findMany({
      where: { action: 'SHOP_VOUCHER_COMMISSION_FIX_V1', details: { path: ['commissionBefore', 'id'], equals: commission.id } },
      select: { eventId: true },
    })]);
    // Refund clawbacks use the order refund ID rather than the commission ID.
    const where: Prisma.FinancialLedgerWhereInput = {
      wallet: { collaboratorId: commission.collaboratorId },
      OR: [
        { referenceType: 'COMMISSION', referenceId: commission.id },
        { referenceType: 'VOUCHER_COMMISSION_FIX', referenceId: { in: voucherCorrections.map(entry => entry.eventId).filter((id): id is string => Boolean(id)) } },
        {
          referenceType: 'ORDER_REFUND',
          referenceId: { in: commission.order.refunds.map((refund) => refund.id) },
          transactionType: 'REVERSAL',
        },
      ],
    };
    // These are read-only ledger queries; run them together without transaction
    // BEGIN/COMMIT round trips. Each query retains the same owner and reference scope.
    const [items, total] = await Promise.all([
      this.prisma.financialLedger.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * 10, take: 10,
        select: { id: true, createdAt: true, transactionType: true, referenceType: true, balanceBucket: true,
          amount: true, balanceBefore: true, balanceAfter: true },
      }),
      this.prisma.financialLedger.count({ where }),
    ]);
    const walletBalances = await escrowWalletBalances(this.prisma, commission.collaboratorId, [...items.map(row => row.id), ...dealEvents.slice(0, 10).map(row => row.id)]);
    return { items, total, page, limit: 10, orderCode: commission.order.externalOrderSn, walletBalances,
      dealHold: { amount: String(commission.dealBonusAmount ?? 0), status: commission.dealBonusStatus,
        isHeld: commission.dealBonusStatus === 'PENDING_KPI' || (commission.dealBonusStatus === 'QUALIFIED' && commission.status === 'PENDING') },
      dealMovements: dealEvents.slice(0, 10).map(event => ({ id: event.id, createdAt: event.createdAt, ...(event.details as Prisma.JsonObject) })),
      hasMoreDealMovements: dealEvents.length > 10,
    };
  }

  async escrow(page = 1, reviewOnly = false, filters: EscrowReportFilters = {}) {
    if (!Number.isInteger(page) || page < 1)
      throw new BadRequestException('Trang không hợp lệ');
    const baseWhere: Prisma.CommissionWhereInput = reviewOnly ? escrowReviewWhere(false) : { OR: [
      { status: 'PENDING' },
      { status: { in: ['APPROVED', 'PAID'] }, dealBonusStatus: 'PENDING_KPI', dealBonusAmount: { gt: 0 } },
    ] };
    const where = escrowReportWhere(baseWhere, filters, new Date(), escrowReviewWhere(true));
    const [[items, total, aggregate], summary] = await Promise.all([Promise.all([
      this.prisma.commission.findMany({
        where,
        orderBy: [{ order: { createdAt: 'desc' } }, { id: 'desc' }],
        skip: (page - 1) * 10,
        take: 10,
        select: {
          id: true,
          commissionAmount: true,
          baseCommissionAmount: true,
          status: true,
          baseCommissionRate: true,
          dealBonusRate: true,
          dealProposalId: true,
          dealBonusAmount: true,
          dealBonusStatus: true,
          availableAt: true,
          order: {
            select: {
              id: true,
              externalOrderSn: true,
              status: true,
              createdAt: true,
              completedAt: true,
              clickedAt: true,
              referralLink: { select: { createdAt: true, shortCode: true } },
              attributedCollaborator: { select: {
                fullName: true, avatarUrl: true, collaboratorProfile: { select: { avatarUrl: true } },
              } },
                finalAmount: true,
                deliveredAt: true,
                orderItems: { select: { id: true, quantity: true, unitPrice: true, appliedCommissionRate: true, product: { select: { title: true, imageUrl: true } }, variant: { select: { name: true } } } },
              store: { select: { name: true } },
              returnRequests: { select: { id: true, status: true, resolution: true, refund: { select: { status: true } }, items: { select: { orderItemId: true, quantity: true } }, dispute: { select: { status: true } } }, orderBy: { submittedAt: 'desc' } },
              rawPayload: true,
            },
          },
        },
      }),
      this.prisma.commission.count({ where }),
      this.prisma.commission.aggregate({
        where,
        _sum: { commissionAmount: true },
      }),
    ]), filters.includeSummary ? this.escrowReportSummary(where) : Promise.resolve(undefined)]);
    return {
      ...(summary ? { summary } : {}),
      items: items.map((item) => {
        const { rawPayload, returnRequests, ...order } = item.order;
        const risk = rawPayload as Prisma.JsonObject | null;
        const activeReturns = returnRequests.filter(claim => !resolvedReturnStatuses.includes(claim.status));
        const activeReturn = activeReturns.find(claim => !waitingExchangeStatuses.includes(claim.status)) ?? activeReturns[0];
        const openDispute = returnRequests.find(claim => claim.dispute?.status === 'OPEN');
        return {
          ...item,
          pendingStandardAmount: item.status && item.status !== 'PENDING' ? '0.00' : (item.baseCommissionAmount ?? item.commissionAmount).toFixed(2),
          pendingDealAmount: (item.dealBonusStatus === 'PENDING_KPI' || (item.status === 'PENDING' && item.dealBonusStatus === 'QUALIFIED'))
            ? (item.dealBonusAmount ?? new Prisma.Decimal(0)).toFixed(2) : '0.00',
          order: {
            ...order,
            attributedCollaborator: order.attributedCollaborator ? {
              fullName: order.attributedCollaborator.fullName,
              avatarUrl: order.attributedCollaborator.avatarUrl?.trim()
                || order.attributedCollaborator.collaboratorProfile?.avatarUrl?.trim() || null,
            } : null,
            orderItems: order.orderItems?.map(line => ({ ...line, ...escrowProductIncome(line, returnRequests) })),
            hasReturnHistory: returnRequests.length > 0,
            returnRequest: returnRequests[0] ? { id: returnRequests[0].id, status: returnRequests[0].status } : null,
            reviewReturnId: (openDispute ?? activeReturn)?.id ?? null,
            holdReasons: [
              ...(activeReturn ? [activeReturn.status === 'EXCHANGE_SHIPPED' ? 'Chờ giao hàng đổi' : activeReturn.status === 'AWAITING_CUSTOMER_CONFIRMATION' ? 'Chờ khách xác nhận hàng đổi' : 'Đang xử lý đổi trả'] : []),
              ...(openDispute ? ['Tranh chấp chưa giải quyết'] : []),
              ...(risk?.selfReferralReviewRequired === true ? ['Cần kiểm tra ghi nhận tiếp thị'] : []),
              ...(!activeReturn && !openDispute && !['DELIVERED', 'COMPLETED'].includes(order.status) ? ['Đơn chưa đủ trạng thái giải tỏa'] : []),
            ],
            shopConfirmedAt: typeof risk?.shopConfirmedAt === 'string' ? risk.shopConfirmedAt : null,
            handedToShippingAt: typeof risk?.ghnShippedAt === 'string' ? risk.ghnShippedAt : null,
            referralReviewRequired: risk?.selfReferralReviewRequired === true,
              testFixture: risk?.testFixture === true,
            referralRiskSignals: Array.isArray(risk?.selfReferralRiskSignals)
              ? risk.selfReferralRiskSignals
              : [],
          },
        };
      }),
      total,
      page,
      limit: 10,
      holdDays: COMMISSION_HOLD_DAYS,
      pendingAmount: aggregate._sum.commissionAmount?.toFixed(2) ?? '0.00',
    };
  }

  private async escrowReportSummary(where: Prisma.CommissionWhereInput) {
    const [known, legacy, deal, waitingCount, reviewCount, stores] = await Promise.all([
      this.prisma.commission.aggregate({ where: { AND: [where, { status: 'PENDING', baseCommissionAmount: { not: null } }] }, _sum: { baseCommissionAmount: true } }),
      this.prisma.commission.aggregate({ where: { AND: [where, { status: 'PENDING', baseCommissionAmount: null }] }, _sum: { commissionAmount: true } }),
      this.prisma.commission.aggregate({ where: { AND: [where, { OR: [{ dealBonusStatus: 'PENDING_KPI' }, { status: 'PENDING', dealBonusStatus: 'QUALIFIED' }] }] }, _sum: { dealBonusAmount: true } }),
      this.prisma.commission.count({ where: { AND: [where, { status: 'PENDING', availableAt: { gt: new Date() } }] } }),
      this.prisma.commission.count({ where: { AND: [where, escrowReviewWhere(false)] } }),
      this.prisma.store.findMany({ where: { isDeleted: false }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    ]);
    return {
      pendingStandardAmount: (known._sum.baseCommissionAmount ?? new Prisma.Decimal(0)).add(legacy._sum.commissionAmount ?? 0).toFixed(2),
      pendingDealAmount: deal._sum.dealBonusAmount?.toFixed(2) ?? '0.00',
      waitingCount, reviewCount, stores,
    };
  }

  async taxStatements(collaboratorId: string) {
    const requests = await this.prisma.payoutRequest.findMany({
      where: { collaboratorId, status: 'APPROVED' },
      select: {
        id: true,
        amount: true,
        taxAmount: true,
        netAmount: true,
        bankRefCode: true,
        transferProvider: true,
        processedAt: true,
      },
      orderBy: [{ processedAt: 'desc' }, { id: 'desc' }],
    });
    return { items: requests };
  }

  async receipt(collaboratorId: string, id: string) {
    const payout = await this.prisma.payoutRequest.findFirst({
      where: { id, collaboratorId, status: 'APPROVED' },
      select: {
        id: true,
        amount: true,
        taxAmount: true,
        netAmount: true,
        bankRefCode: true,
        transferProvider: true,
        processedAt: true,
        bankAccountNumber: true,
        collaborator: {
          select: {
            fullName: true,
            collaboratorProfile: { select: { taxCode: true } },
          },
        },
      },
    });
    if (!payout)
      throw new NotFoundException('Không tìm thấy bảng kê chi trả của bạn');
    const sandbox = isTestPayout(payout);
    const certificate = !sandbox && payout.taxAmount.gt(0)
      ? await this.prisma.payoutTaxCertificate.findUnique({
          where: { payoutId: id },
          select: { issuer: true, certificateNumber: true, issuedAt: true },
        })
      : null;
    return {
      ...payout,
      bankAccountNumber: `••••${payout.bankAccountNumber?.slice(-4) ?? ''}`,
      documentType: sandbox ? 'SANDBOX_PAYOUT_STATEMENT' : 'PAYOUT_STATEMENT',
      environment: sandbox ? 'SANDBOX' : 'LIVE',
      legalTaxCertificate: false,
      certificate,
    };
  }
}
