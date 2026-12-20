import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

interface CommissionItemInput {
  id: string;
  quantity: number;
  unitPrice: Prisma.Decimal;
  customCommissionRate: Prisma.Decimal | null;
  appliedCommissionRate?: Prisma.Decimal;
  calculatedCommissionAmount?: Prisma.Decimal;
  commissionSnapshotAt?: Date | null;
}

export interface CalculatedCommissionItem {
  orderItemId: string;
  appliedCommissionRate: Prisma.Decimal;
  calculatedCommissionAmount: Prisma.Decimal;
}

export interface CalculatedOrderCommission {
  items: CalculatedCommissionItem[];
  totalCommissionAmount: Prisma.Decimal;
}

@Injectable()
export class CommissionCalculatorService {
  calculateOrderCommission(
    orderItems: CommissionItemInput[],
    _defaultCommissionRate: Prisma.Decimal,
    tierBonusRate: Prisma.Decimal,
    _discountAmount = new Prisma.Decimal(0),
    refundedAmount = new Prisma.Decimal(0),
    policy = { baseRate: 10, maxRate: 25 },
  ): CalculatedOrderCommission {
    const fallbackGrossSubtotal = orderItems.reduce(
      (sum, item) => sum.plus(item.unitPrice.times(item.quantity)),
      new Prisma.Decimal(0),
    );
    const clampedRefund = Prisma.Decimal.min(
      fallbackGrossSubtotal,
      Prisma.Decimal.max(0, refundedAmount),
    );
    const items = orderItems.map((item) => {
      // Existing non-zero snapshots are authoritative; zero placeholders from imports are not.
      if (
        item.commissionSnapshotAt ||
        item.appliedCommissionRate?.greaterThan(0) ||
        item.calculatedCommissionAmount?.greaterThan(0)
      ) {
        return {
          orderItemId: item.id,
          appliedCommissionRate:
            item.appliedCommissionRate ?? new Prisma.Decimal(0),
          calculatedCommissionAmount:
            item.calculatedCommissionAmount ?? new Prisma.Decimal(0),
        };
      }
      // New calculations always use the platform base, even for legacy/imported
      // products. The snapshot branch above preserves already agreed orders.
      const baseRate = new Prisma.Decimal(policy.baseRate);
      const tierBonus = Prisma.Decimal.max(0, tierBonusRate);
      const appliedCommissionRate = Prisma.Decimal.min(policy.maxRate, baseRate.plus(tierBonus));
      const lineGross = item.unitPrice.times(item.quantity);
      // A shop voucher is a shop expense. Only actual refunded goods reduce pay.
      const lineRefund = fallbackGrossSubtotal.greaterThan(0)
        ? clampedRefund.times(lineGross).dividedBy(fallbackGrossSubtotal)
        : new Prisma.Decimal(0);
      const itemSubtotal = Prisma.Decimal.max(0, lineGross.minus(lineRefund));
      const calculatedCommissionAmount = itemSubtotal
        .times(appliedCommissionRate)
        .dividedBy(100)
        .toDecimalPlaces(2);

      return {
        orderItemId: item.id,
        appliedCommissionRate,
        calculatedCommissionAmount,
      };
    });

    return {
      items,
      totalCommissionAmount: items.reduce(
        (total, item) => total.plus(item.calculatedCommissionAmount),
        new Prisma.Decimal(0),
      ),
    };
  }
}
