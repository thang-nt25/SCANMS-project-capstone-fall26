import { MonthlyRewardsPanel } from "./MonthlyRewardsPanel";
export function ShopMonthlyBonusPanel({ storeId, onChanged }: { storeId: string; onChanged?: () => void }) {
  return <MonthlyRewardsPanel storeId={storeId} mode="shop" onChanged={onChanged} />;
}
