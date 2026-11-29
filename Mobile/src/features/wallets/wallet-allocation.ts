import type { z } from "zod";
import type { WalletSummarySchema } from "./wallet-contracts";
type Wallet = z.infer<typeof WalletSummarySchema>;
const minor = (value: string | number) => {
  const text = String(value), negative = text.startsWith("-");
  const [whole, fraction = ""] = text.replace(/^-/, "").split(".");
  return (BigInt(whole || "0") * 100n + BigInt(fraction.padEnd(2, "0").slice(0, 2))) * (negative ? -1n : 1n);
};
export function walletStoreRows(wallet: Wallet) {
  return wallet.cooperationStores?.length ? wallet.cooperationStores : wallet.stores;
}
export function walletStoreHasIncome(row: { availableBalance: string | number; pendingBalance: string | number; conditionalDealEscrowBalance?: string | number }) {
  return [row.availableBalance, row.pendingBalance, row.conditionalDealEscrowBalance ?? 0].some(value => minor(value) !== 0n);
}
export function walletAllocation(wallet: Wallet) {
  const rows = walletStoreRows(wallet);
  const available = rows.reduce((sum, row) => sum + minor(row.availableBalance), 0n);
  const pending = rows.reduce((sum, row) => sum + minor(row.pendingBalance), 0n);
  const complete = wallet.conditionalDealEscrowBalance !== undefined && rows.every(row => row.conditionalDealEscrowBalance !== undefined);
  const deal = rows.reduce((sum, row) => sum + minor(row.conditionalDealEscrowBalance ?? 0), 0n);
  return { complete, allocatedDeal: Number(deal) / 100, matches: complete && available === minor(wallet.availableBalance) && pending === minor(wallet.pendingBalance) && deal === minor(wallet.conditionalDealEscrowBalance!) && !wallet.earningsReviewRequired && !wallet.balanceConsistency?.requiresReview && !wallet.dealBalanceConsistency?.requiresReview };
}
