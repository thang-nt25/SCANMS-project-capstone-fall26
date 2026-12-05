import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PayoutTaxService } from './payout-tax.service';
import { payoutAmountsBalance } from './payout-operating-fee';

export async function assertPayoutFunding(
  tx: Prisma.TransactionClient,
  request: {
    id: string;
    collaboratorId: string;
    storeId?: string | null;
    amount: Prisma.Decimal;
    netAmount: Prisma.Decimal;
    taxAmount: Prisma.Decimal;
    operatingFeeAmount?: Prisma.Decimal | null;
    taxContext?: Prisma.JsonValue | null;
    status?: string;
  },
) {
  if (!payoutAmountsBalance(request))
    throw new BadRequestException('Yêu cầu thiếu số tiền đối soát hợp lệ');
  if (request.status === 'PENDING' && !request.operatingFeeAmount?.gt(0)) {
    const expected = new PayoutTaxService().calculateSnapshot(request.amount, request.taxContext);
    if (!expected.taxAmount.eq(request.taxAmount) || !expected.netAmount.eq(request.netAmount)) {
      throw new BadRequestException('Phiếu rút đang chờ có snapshot thuế khác chính sách hiện tại. Cần đối soát trước khi giải ngân.');
    }
  }
  const funded = await tx.financialLedger.aggregate({
    where: {
      referenceId: request.id,
      referenceType: 'PAYOUT_REQUEST',
      transactionType: 'PAYOUT_WITHDRAW',
      balanceBucket: 'AVAILABLE',
      wallet: { collaboratorId: request.collaboratorId },
      ...(request.storeId ? { storeId: request.storeId } : {}),
    },
    _sum: { amount: true },
  });
  if (!funded._sum.amount?.equals(request.amount.negated()))
    throw new BadRequestException(
      'Không có đủ bút toán giữ tiền cho yêu cầu này',
    );
}
