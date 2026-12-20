import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PayoutRequest, PayoutStatus, Prisma, UserRole } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import { WalletsService } from '../wallets/wallets.service';
import {
  ApprovePayoutDto,
  QueryMerchantPayoutsDto,
  RejectPayoutDto,
  ReceiptApprovalDto,
} from './dto/manage-payout.dto';
import { PayoutBillService, StoredPayoutBill } from './payout-bill.service';
import {
  merchantPayoutScopes,
  merchantPayoutWhere,
} from './merchant-payout-query';
import { postFinance, postPayoutCompletion } from './finance-posting';
import { assertPayoutFunding } from './payout-funding';
import { assertPayoutNetSnapshot, lockPayoutTaxForRequest, refreshPendingMonthlyTax } from './payout-monthly-tax';
import { assertPayoutBeneficiary } from './payout-beneficiary';
import { managedStoreWhere } from '../../common/store-access';
import { isTestPayout } from './payout-environment';

@Injectable()
export class MerchantPayoutsService {
  private readonly logger = new Logger(MerchantPayoutsService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly wallets: WalletsService,
    private readonly bills: PayoutBillService,
  ) {}

  async assertStoreOwnership(
    storeId: string,
    userId: string,
    db: Prisma.TransactionClient = this.prisma,
  ) {
    const user = await db.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });

    if (
      user?.role === UserRole.SYSTEM_ADMIN ||
      user?.role === UserRole.SYSTEM_MANAGER
    ) {
      const store = await db.store.findFirst({
        where: { id: storeId, isDeleted: false },
      });
      if (!store) {
        throw new NotFoundException('Shop không tồn tại');
      }
      return store;
    }

    const store = await db.store.findFirst({
      where: {
        id: storeId,
        ...managedStoreWhere(userId),
      },
    });
    if (!store)
      throw new NotFoundException(
        'Shop không tồn tại hoặc bạn không có quyền quản lý',
      );
    return store;
  }

  async listPayouts(
    storeId: string,
    userId: string,
    query: QueryMerchantPayoutsDto,
  ) {
    await this.assertStoreOwnership(storeId, userId);
    const now = new Date();
    const where = merchantPayoutWhere(storeId, query, now);
    const scopes = merchantPayoutScopes(storeId, now);
    const limit = query.limit ?? 10;
    const result = await this.prisma.$transaction(
      async (tx) => {
        const total = await tx.payoutRequest.count({ where });
        // Filtering/approval may remove the last row on the last page.
        const page = Math.min(
          query.page ?? 1,
          Math.max(1, Math.ceil(total / limit)),
        );
        const sandbox: Prisma.PayoutRequestWhereInput = { OR: [{ transferProvider: 'BIDV_SANDBOX' }, { bankRefCode: { startsWith: 'SBX-' } }] };
        const [requests, pending, approvedToday, tax, kycPendingCount, sandboxToday, sandboxTax] =
          await Promise.all([
            tx.payoutRequest.findMany({
              where,
              include: {
                collaborator: {
                  select: {
                    fullName: true,
                    email: true,
                    phoneNumber: true,
                    collaboratorProfile: {
                      select: {
                        avatarUrl: true,
                        taxCode: true,
                        kycStatus: true,
                      },
                    },
                  },
                },
              },
              orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
              skip: (page - 1) * limit,
              take: limit,
            }),
            tx.payoutRequest.aggregate({
              where: scopes.pending,
              _count: { _all: true },
              _sum: { netAmount: true },
            }),
            tx.payoutRequest.aggregate({
              where: scopes.approvedToday,
              _count: { _all: true },
              _sum: { netAmount: true },
            }),
            tx.payoutRequest.aggregate({
              where: scopes.tax,
              _count: { _all: true },
              _sum: { taxAmount: true },
            }),
            tx.payoutRequest.count({ where: scopes.kyc }),
            tx.payoutRequest.aggregate({
              where: { AND: [scopes.approvedToday, sandbox] },
              _sum: { netAmount: true },
            }),
            tx.payoutRequest.aggregate({
              where: { AND: [scopes.tax, sandbox] },
              _sum: { taxAmount: true },
            }),
          ]);
        return {
          requests,
          total,
          page,
          summary: {
            scope: 'STORE' as const,
            timeZone: 'Asia/Ho_Chi_Minh',
            dayStart: scopes.start.toISOString(),
            dayEndExclusive: scopes.end.toISOString(),
            pending: {
              count: pending._count._all,
              netAmount: pending._sum.netAmount?.toFixed(2) ?? '0.00',
            },
            approvedToday: {
              count: approvedToday._count._all,
              netAmount: approvedToday._sum.netAmount?.toFixed(2) ?? '0.00',
            },
            withheldTax: {
              count: tax._count._all,
              amount: tax._sum.taxAmount?.toFixed(2) ?? '0.00',
            },
            kycPendingCount,
            breakdown: {
              approvedOutsideSandboxToday: (approvedToday._sum.netAmount ?? new Prisma.Decimal(0)).minus(sandboxToday._sum.netAmount ?? 0).toFixed(2),
              approvedSandboxToday: sandboxToday._sum.netAmount?.toFixed(2) ?? '0.00',
              withheldTaxOutsideSandbox: (tax._sum.taxAmount ?? new Prisma.Decimal(0)).minus(sandboxTax._sum.taxAmount ?? 0).toFixed(2),
              withheldTaxSandbox: sandboxTax._sum.taxAmount?.toFixed(2) ?? '0.00',
            },
          },
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    const { requests, total, page, summary } = result;
    return {
      requests: requests.map((request) => ({
        ...this.serializeStorePayout(request),
        collaboratorName: request.collaborator.fullName,
        collaboratorEmail: request.collaborator.email,
        collaboratorPhone: request.collaborator.phoneNumber,
        collaboratorAvatar:
          request.collaborator.collaboratorProfile?.avatarUrl ?? null,
        collaboratorTaxCode:
          request.collaborator.collaboratorProfile?.taxCode ?? null,
        kycStatus:
          request.collaborator.collaboratorProfile?.kycStatus ?? 'UNVERIFIED',
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      summary,
      maxBillBytes: this.bills.maxBillBytes,
    };
  }

  async approvePayout(
    storeId: string,
    userId: string,
    payoutId: string,
    dto: ApprovePayoutDto | ReceiptApprovalDto,
    file: Express.Multer.File,
  ) {
    await this.assertStoreOwnership(storeId, userId);
    this.bills.validateBill(file);
    const bankRefCode =
      typeof dto.bankRefCode === 'string'
        ? dto.bankRefCode.trim().toUpperCase()
        : null;
    if (!bankRefCode || !/^[A-Z0-9][A-Z0-9._/ -]{0,99}$/.test(bankRefCode))
      throw new BadRequestException('Mã giao dịch ngân hàng không hợp lệ');
    const initial = await this.findOwnedPayout(this.prisma, storeId, payoutId);
    this.assertApprovable(initial);
    await this.assertFundedPayout(this.prisma, initial);
    let uploaded: StoredPayoutBill | undefined;
    try {
      uploaded = await this.bills.uploadBill(file);
      const bill = uploaded;
      const result = await this.prisma.$transaction(async (tx) => {
        await this.assertStoreOwnership(storeId, userId, tx);
        const request = await this.lockPayout(tx, storeId, payoutId);
        this.assertApprovable(request);
        await this.assertFundedPayout(tx, request);
        assertPayoutNetSnapshot(request, dto.expectedNetAmount);
        if (request.transferLeaseUntil && request.transferLeaseUntil > new Date())
          throw new ConflictException('Đang đối soát giao dịch ngân hàng');
        if (request.status === PayoutStatus.PENDING) await assertPayoutBeneficiary(tx, request);
        await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${`bank-reference:${bankRefCode}`}, 0))`;
        if (
          await tx.payoutRequest.findFirst({
            where: { bankRefCode, id: { not: payoutId } },
          })
        )
          throw new ConflictException('Mã ngân hàng đã được ghi nhận');
        const approved = await tx.payoutRequest.update({
          where: { id: request.id },
          data: {
            status: PayoutStatus.APPROVED,
            bankRefCode,
            proofImageUrl: bill.secureUrl,
            proofImagePublicId: bill.publicId,
            proofImageFormat: bill.format,
            proofImageSha256: bill.sha256,
            approvedById: userId,
            processedAt: new Date(),
              transferProvider: 'MANUAL',
          },
        });
        await tx.auditLog.create({
          data: {
            userId,
            action: 'APPROVE_PAYOUT',
            details: {
              storeId,
              payoutId,
              batchId: request.batchId,
              grossAmount: request.amount.toFixed(2),
              taxAmount: request.taxAmount.toFixed(2),
              netAmount: request.netAmount.toFixed(2),
              note: dto.note ?? null,
              bankRefCode,
            },
          },
        });
        await postPayoutCompletion(tx, request);
        await tx.notification.create({ data: {
          userId: request.collaboratorId, type: 'PAYOUT_COMPLETED',
          title: 'Đã chi trả thu nhập đối tác',
          message: `Đã chuyển ${request.netAmount.toFixed(2)} VND; phí vận hành ${request.taxAmount.toFixed(2)} VND.`,
          data: { payoutId, actionUrl: '/collaborator/wallet' },
        } });
        // Gross was debited at request creation; approval NEVER debits again.
        return this.serializePayout(approved);
      });
      this.logger.log(`Payout approved: payoutId=${payoutId}`);
      return result;
    } catch (error: unknown) {
      if (uploaded) await this.cleanupUncommittedBill(uploaded.publicId);
      if (error instanceof HttpException) throw error;
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw new ConflictException(
          'Mã giao dịch hoặc ảnh bill đã được sử dụng cho payout khác',
        );
      this.logger.error(
        `Payout approval failed: errorType=${error instanceof Error ? error.name : 'UnknownError'}`,
      );
      throw new InternalServerErrorException(
        'Không thể xác nhận payout; tải lại trạng thái trước khi thử lại',
      );
    }
  }

  async rejectPayout(
    storeId: string,
    userId: string,
    payoutId: string,
    dto: RejectPayoutDto,
  ) {
    await this.assertStoreOwnership(storeId, userId);
    const reason = typeof dto.reason === 'string' ? dto.reason.trim() : '';
    if (!reason || reason.length > 500)
      throw new BadRequestException('Cần lý do từ chối, tối đa 500 ký tự');
    return this.prisma.$transaction(async (tx) => {
      await this.assertStoreOwnership(storeId, userId, tx);
      const request = await this.lockPayout(tx, storeId, payoutId);
      // Exported requests may already be sent to a bank. Never auto-refund them.
      if (request.status !== PayoutStatus.PENDING || request.batchId)
        throw new ConflictException(
          'Chỉ được từ chối payout PENDING chưa đưa vào lô thanh toán',
        );
      await this.assertFundedPayout(tx, request);
      await this.wallets.refundRejectedWithdrawal(
        tx,
        request.collaboratorId,
        request.amount,
        { id: request.id, type: 'PAYOUT_REQUEST' },
        storeId,
      );
      const rejected = await tx.payoutRequest.update({
        where: { id: request.id },
        data: {
          status: PayoutStatus.REJECTED,
          rejectedReason: reason,
          processedAt: new Date(),
        },
      });
      await refreshPendingMonthlyTax(tx, request.collaboratorId, request.createdAt);
      await postFinance(
        tx,
        request.id,
        'PAYOUT_REFUND',
        'PAYOUT_RESERVED',
        'PARTNER_EARNINGS_PAYABLE',
        request.amount,
      );
      await tx.auditLog.create({
        data: {
          userId,
          action: 'REJECT_PAYOUT',
          details: {
            storeId,
            payoutId,
            refundedAmount: request.amount.toFixed(2),
            reason,
          },
        },
      });
      return this.serializePayout(rejected);
    });
  }

  async getBill(storeId: string, userId: string, payoutId: string) {
    await this.assertStoreOwnership(storeId, userId);
    const request = await this.findOwnedPayout(this.prisma, storeId, payoutId);
    if (!request.proofImagePublicId || !request.proofImageFormat)
      throw new NotFoundException('Không có ảnh bill được lưu theo luồng mới');
    return {
      url: this.bills.getBillDownloadUrl(
        request.proofImagePublicId,
        request.proofImageFormat,
      ),
      expiresInSeconds: 120,
    };
  }

  async lockPayout(
    tx: Prisma.TransactionClient,
    storeId: string,
    payoutId: string,
  ) {
    await lockPayoutTaxForRequest(tx, payoutId);
    await tx.$queryRaw(
      Prisma.sql`SELECT id FROM payout_requests WHERE id = ${payoutId}::uuid AND store_id = ${storeId}::uuid FOR UPDATE`,
    );
    return this.findOwnedPayout(tx, storeId, payoutId);
  }

  async assertFundedPayout(
    tx: Prisma.TransactionClient,
    request: PayoutRequest,
  ) {
    return assertPayoutFunding(tx, request);
  }

  serializeStorePayout(request: PayoutRequest) {
    const { taxContext, ...storePayout } = this.serializePayout(request);
    void taxContext;
    return storePayout;
  }

  serializePayout(request: PayoutRequest) {
    return {
      id: request.id,
      storeId: request.storeId,
      collaboratorId: request.collaboratorId,
      amount: request.amount.toFixed(2),
      taxAmount: request.taxAmount.toFixed(2),
      netAmount: request.netAmount.toFixed(2),
      taxContext: request.taxContext,
      status: request.status,
      bankName: request.bankName,
      bankAccountNumber: request.bankAccountNumber,
      bankAccountName: request.bankAccountName,
      bankRefCode: request.bankRefCode,
      transferProvider: request.transferProvider,
      hasBill: Boolean(request.proofImagePublicId),
      batchId: request.batchId,
      approvedById: request.approvedById,
      rejectedReason: request.rejectedReason,
      createdAt: request.createdAt,
      processedAt: request.processedAt,
    };
  }

  private async findOwnedPayout(
    db: Prisma.TransactionClient,
    storeId: string,
    payoutId: string,
  ) {
    const request = await db.payoutRequest.findFirst({
      where: { id: payoutId, storeId },
    });
    if (!request)
      throw new NotFoundException('Payout không tồn tại hoặc không thuộc shop');
    return request;
  }

  private assertApprovable(request: PayoutRequest) {
    if (request.status === 'PROCESSING' && request.transferProvider === 'MANUAL')
      throw new ConflictException('Lệnh đã được tiếp nhận tại mục Rút tiền KOL. Hãy đối soát tại đó.');
    if (isTestPayout(request))
      throw new ConflictException('Yêu cầu thử nghiệm cũ không thể xác nhận thành chuyển khoản thực tế.');
    if (
      request.status !== PayoutStatus.PENDING &&
      request.status !== PayoutStatus.PROCESSING
    )
      throw new ConflictException('Payout đã xử lý, không thể duyệt lại');
  }

  private async cleanupUncommittedBill(publicId: string) {
    try {
      // A lost commit acknowledgement must not lead to deleting a committed bill.
      const linked = await this.prisma.payoutRequest.findFirst({
        where: { proofImagePublicId: publicId },
        select: { id: true },
      });
      if (!linked) await this.bills.removeUnusedBill(publicId);
    } catch {
      this.logger.warn(
        'Bill cleanup deferred; database/storage state needs reconciliation',
      );
    }
  }
}
