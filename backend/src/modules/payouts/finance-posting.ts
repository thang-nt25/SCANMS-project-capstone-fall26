import { Prisma } from '@prisma/client';

// Read legacy account identifiers without rewriting historical journal entries.
export function payoutFeeAccount(account: string): string {
  return ({ PIT_TAX_PAYABLE: 'OPERATING_FEE_REVENUE', SANDBOX_PIT_PAYABLE: 'SANDBOX_OPERATING_FEE' } as Record<string, string>)[account] || account;
}
export function payoutFeeAccountAliases(account: string): string[] {
  const current = payoutFeeAccount(account);
  return current === 'OPERATING_FEE_REVENUE' ? [current, 'PIT_TAX_PAYABLE'] : current === 'SANDBOX_OPERATING_FEE' ? [current, 'SANDBOX_PIT_PAYABLE'] : [current];
}

export async function postFinance(
  tx: Prisma.TransactionClient,
  referenceId: string,
  event: string,
  debit: string,
  credit: string,
  amount: Prisma.Decimal,
  referenceType?: string,
) {
  if (
    !amount.isFinite() ||
    amount.lt(0) ||
    amount.decimalPlaces() > 2 ||
    debit === credit
  )
    throw new Error('Invalid accounting posting');
  if (amount.isZero()) return;
  await tx.financePosting.create({
    data: {
      eventKey: `${referenceId}:${event}`,
      referenceId,
      referenceType: referenceType ?? (event.startsWith('MONTHLY')
        ? 'MONTHLY_BONUS'
        : 'PAYOUT_REQUEST'),
      debitAccount: debit,
      creditAccount: credit,
      amount,
    },
  });
}

export async function postPayoutCompletion(
  tx: Prisma.TransactionClient,
  payout: { id: string; netAmount: Prisma.Decimal; taxAmount: Prisma.Decimal },
  sandbox = false,
) {
  await postFinance(
    tx,
    payout.id,
    'PAYOUT_BANK',
    'PAYOUT_RESERVED',
    sandbox ? 'BIDV_SANDBOX_BANK' : 'CORPORATE_BANK',
    payout.netAmount,
    sandbox ? 'PAYOUT_SANDBOX' : undefined,
  );
  await postFinance(
    tx,
    payout.id,
    'PAYOUT_TAX', // Stable legacy idempotency key; this posting now represents the operating fee.
    'PAYOUT_RESERVED',
    sandbox ? 'SANDBOX_OPERATING_FEE' : 'OPERATING_FEE_REVENUE',
    payout.taxAmount,
    sandbox ? 'PAYOUT_SANDBOX' : undefined,
  );
}
