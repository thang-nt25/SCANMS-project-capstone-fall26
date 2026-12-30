import {
  BadRequestException, ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { KycStatus, PayoutStatus, Prisma, UserRole } from '@prisma/client';
import { isUUID } from 'class-validator';
import { PrismaService } from '../../core/database/prisma.service';
import { WalletsService } from '../wallets/wallets.service';
import { WithdrawalPolicyService } from '../wallets/withdrawal-policy.service';
import { CreateWithdrawalDto } from './dto/create-withdrawal.dto';
import { QueryWithdrawalsDto } from './dto/query-withdrawals.dto';
import { randomUUID } from 'crypto';
import { PayoutTaxService } from './payout-tax.service';
import { postFinance } from './finance-posting';
import { lockPayoutTax, monthlyPayoutTax } from './payout-monthly-tax';

// FR-24 owns processing and approval.
const PAYOUT_SUMMARY_SELECT = {
  id: true,
  storeId: true,
  batchId: true,
  bankRefCode: true,
  transferProvider: true,
  store: { select: { name: true } },
  amount: true,
  taxAmount: true,
  taxContext: true,
  netAmount: true,
  status: true,
  createdAt: true,
  processedAt: true,
  rejectedReason: true,
} satisfies Prisma.PayoutRequestSelect;

@Injectable()
export class PayoutsService {
  private readonly logger = new Logger(PayoutsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly walletsService: WalletsService,
    private readonly policy: WithdrawalPolicyService,
    private readonly taxService: PayoutTaxService,
  ) {}

  async createWithdrawal(collaboratorId: string, dto: CreateWithdrawalDto) {
    // Keep money as Decimal throughout; never convert through floating-point Number.
    if (
      typeof dto.amount !== 'string' ||
      !/^\d{1,13}(\.\d{1,2})?$/.test(dto.amount)
    ) {
      throw new BadRequestException('Số tiền rút không hợp lệ');
    }
    const amount = new Prisma.Decimal(dto.amount);
    const storeId = dto.storeId?.trim() || null;
    if (storeId !== null && !isUUID(storeId, 'all')) {
      throw new BadRequestException('Mã cửa hàng không hợp lệ');
    }
    this.taxService.calculateTax(amount);
    if (amount.lessThan(this.policy.minimumAmount)) {
      throw new BadRequestException(
        `Số tiền rút tối thiểu là ${this.policy.minimumAmount.toFixed(2)} VNĐ`,
      );
    }

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        let validatedStoreId: string | null = null;
        if (storeId) {
          const store = await tx.store.findUnique({
            where: { id: storeId },
            include: { owner: { select: { isActive: true, isDeleted: true } } },
          });
          if (
            !store ||
            store.isDeleted ||
            !store.owner.isActive ||
            store.owner.isDeleted
          ) {
            throw new BadRequestException(
              'Cửa hàng không tồn tại hoặc không hoạt động',
            );
          }
          validatedStoreId = store.id;
        }
        const user = await tx.user.findUnique({
          where: { id: collaboratorId },
          select: {
            role: true,
            isActive: true,
            isDeleted: true,
            collaboratorProfile: {
              select: {
                kycStatus: true,
                bankName: true,
                bankAccountNumber: true,
                bankAccountName: true,
              },
            },
          },
        });
        if (
          !user ||
          user.role !== UserRole.COLLABORATOR ||
          !user.isActive ||
          user.isDeleted
        ) {
          throw new ForbiddenException('Tài khoản không được phép rút tiền');
        }
        const profile = user.collaboratorProfile;
        if (!profile || profile.kycStatus !== KycStatus.VERIFIED) {
          throw new BadRequestException(
            'Vui lòng hoàn tất xác minh KYC trước khi rút tiền',
          );
        }
        if (
          !profile.bankName.trim() ||
          !profile.bankAccountNumber.trim() ||
          !profile.bankAccountName.trim()
        ) {
          throw new BadRequestException(
            'Hồ sơ chưa có đầy đủ thông tin tài khoản ngân hàng',
          );
        }

        await lockPayoutTax(tx, collaboratorId);
        const createdAt = new Date();
        const taxCalculation = await monthlyPayoutTax(tx, collaboratorId, amount, createdAt);
        if (dto.expectedFeeRate != null && !new Prisma.Decimal(dto.expectedFeeRate).eq(taxCalculation.taxContext.rate))
          throw new ConflictException('Phí rút tiền đã thay đổi. Vui lòng kiểm tra lại số tiền thực nhận trước khi gửi.');
        const requestId = randomUUID();
        const wallet =
          await this.walletsService.debitAvailableBalanceForWithdrawal(
            tx,
            collaboratorId,
            amount,
            { id: requestId, type: 'PAYOUT_REQUEST' },
            validatedStoreId ?? undefined,
          );
        const request = await tx.payoutRequest.create({
          data: {
            id: requestId,
            collaboratorId,
            storeId: validatedStoreId,
            amount,
            taxAmount: taxCalculation.taxAmount,
            taxContext: taxCalculation.taxContext,
            createdAt,
            netAmount: taxCalculation.netAmount,
            status: PayoutStatus.PENDING,
            bankName: profile.bankName.trim(),
            bankAccountNumber: profile.bankAccountNumber.trim(),
            bankAccountName: profile.bankAccountName.trim(),
            // Only funds attributed to this validated store can be withdrawn.
            // Gross is debited once. Tax is withheld from it, not debited again.
            // Bank transfers and approval remain outside FR-23.
          },
          select: PAYOUT_SUMMARY_SELECT,
        });
        await postFinance(
          tx,
          requestId,
          'PAYOUT_RESERVE',
          'PARTNER_EARNINGS_PAYABLE',
          'PAYOUT_RESERVED',
          amount,
        );
        await tx.auditLog.create({
          data: {
            userId: collaboratorId,
            action: 'CREATE_PAYOUT_REQUEST',
            details: {
              payoutId: requestId,
              grossAmount: amount.toFixed(2),
              taxAmount: taxCalculation.taxAmount.toFixed(2),
              netAmount: taxCalculation.netAmount.toFixed(2),
            },
          },
        });

        return {
          message: 'Tạo yêu cầu rút tiền thành công, đang chờ xử lý',
          request: this.serializeRequest(request),
          availableBalance: wallet.availableBalance.toFixed(2),
        };
      });

      // No bank account numbers, credentials or full request payload in logs.
      this.logger.log(`Withdrawal created: requestId=${result.request.id}`);
      return result;
    } catch (error: unknown) {
      if (error instanceof HttpException) {
        throw error;
      }
      // Driver messages may contain connection details: only log the error class.
      this.logger.error(
        `Withdrawal transaction failed: errorType=${error instanceof Error ? error.name : 'UnknownError'}`,
      );
      throw new InternalServerErrorException(
        'Không thể tạo yêu cầu rút tiền, vui lòng thử lại sau',
      );
    }
  }

  async getMyWithdrawals(collaboratorId: string, query: QueryWithdrawalsDto) {
    const where = { collaboratorId, ...(query.status ? { status: query.status } : {}), ...(query.payoutId ? { id: query.payoutId } : {}) };
    const [requests, total] = await this.prisma.$transaction([
      this.prisma.payoutRequest.findMany({
        where,
        select: PAYOUT_SUMMARY_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.payoutRequest.count({ where }),
    ]);
    const rejectedIds = requests.filter(request => request.status === 'REJECTED').map(request => request.id);
    const refundEntries = rejectedIds.length ? await this.prisma.financialLedger.findMany({
      where: { wallet: { collaboratorId }, referenceType: 'PAYOUT_REQUEST', referenceId: { in: rejectedIds }, transactionType: 'PAYOUT_REJECT_REFUND', balanceBucket: 'AVAILABLE', amount: { gt: 0 } },
      select: { referenceId: true, amount: true },
    }) : [];
    const refundedById = new Map<string, Prisma.Decimal>();
    for (const entry of refundEntries) if (entry.referenceId) refundedById.set(entry.referenceId, (refundedById.get(entry.referenceId) ?? new Prisma.Decimal(0)).plus(entry.amount));
    return {
      requests: requests.map((request) => ({ ...this.serializeRequest(request), refundedAmount: refundedById.get(request.id)?.toFixed(2) ?? null })),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  private serializeRequest(
    request: Prisma.PayoutRequestGetPayload<{
      select: typeof PAYOUT_SUMMARY_SELECT;
    }>,
  ) {
    return {
      ...request,
      amount: request.amount.toFixed(2),
      taxAmount: request.taxAmount.toFixed(2),
      netAmount: request.netAmount.toFixed(2),
      // FR-22 requests may still have default zero tax/net snapshots. Never
      // silently recalculate historical requests using today's policy.
      taxCalculated:
        request.netAmount.greaterThan(0) &&
        request.netAmount.plus(request.taxAmount).equals(request.amount),
    };
  }
}
