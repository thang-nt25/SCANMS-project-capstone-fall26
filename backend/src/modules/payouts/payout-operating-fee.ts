import { Prisma } from '@prisma/client';

export function calculatePayoutOperatingFee(amount: Prisma.Decimal): Prisma.Decimal {
  return amount.mul('0.10').toDecimalPlaces(amount.isInteger() ? 0 : 2, Prisma.Decimal.ROUND_HALF_UP);
}

export type PayoutAmounts = {
  amount: Prisma.Decimal;
  taxAmount: Prisma.Decimal;
  operatingFeeAmount?: Prisma.Decimal | null;
  netAmount: Prisma.Decimal;
};

export function payoutAmountsBalance({ amount, taxAmount, operatingFeeAmount, netAmount }: PayoutAmounts): boolean {
  const fee = operatingFeeAmount ?? new Prisma.Decimal(0);
  return amount.gt(0) && netAmount.gt(0) && taxAmount.gte(0) && fee.gte(0)
    && netAmount.plus(taxAmount).plus(fee).eq(amount)
    && (fee.isZero() || (taxAmount.isZero() && fee.eq(calculatePayoutOperatingFee(amount))));
}

export function payoutDeductionText({ taxAmount, operatingFeeAmount }: Pick<PayoutAmounts, 'taxAmount' | 'operatingFeeAmount'>): string {
  return operatingFeeAmount?.gt(0)
    ? `Phí vận hành ${operatingFeeAmount.toFixed(2)} VND.`
    : `Thuế khấu trừ ${taxAmount.toFixed(2)} VND.`;
}
