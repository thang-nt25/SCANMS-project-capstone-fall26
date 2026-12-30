const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const signed = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2, signDisplay: 'exceptZero' });

type ProductRate = { baseRate: number; standardRate?: number; tierName?: string | null };

export function DealProductRate({ product, offer }: { product: ProductRate; offer?: number | '' }) {
  const { baseRate, standardRate, tierName } = product;
  if (standardRate == null) return null;
  const tierDelta = baseRate != null ? Math.round((standardRate - baseRate) * 100) / 100 : 0;
  return (
    <span className="block text-[12px] leading-5 text-[#705637] tabular-nums">
      Mức tiêu chuẩn <b>{number.format(standardRate)}%</b>
      {tierName && <> · Bậc {tierName}</>}
      {baseRate != null && (
        tierDelta === 0
          ? <> (mức gốc ngành)</>
          : <> (gốc ngành {number.format(baseRate)}% {signed.format(tierDelta)} điểm %)</>
      )}
      {typeof offer === 'number' && Number.isFinite(offer) && (
        <span className="block font-semibold text-[#86591F]">
          Chênh lệch chờ KPI {signed.format(offer - standardRate)} điểm % (tổng {number.format(offer)}% khi đạt KPI)
        </span>
      )}
    </span>
  );
}

export function DealApprovalInfo({ offer, threshold, ceiling }: {
  offer: number | ''; threshold: number; ceiling: number;
}) {
  if (!(threshold > 0 && ceiling >= threshold)) return null;
  return (
    <p aria-live="polite" className="mt-2 text-xs leading-5 text-[#795522]">
      {offer !== '' && offer > ceiling ? <b>Vượt trần Admin {number.format(ceiling)}%. </b>
        : offer !== '' && offer > threshold ? <b>Vượt ngưỡng {number.format(threshold)}% — Cần Admin duyệt. </b> : null}
      Shop & Vận hành tự duyệt đến {number.format(threshold)}% · Trên {number.format(threshold)}% đến {number.format(ceiling)}% cần Admin duyệt.
    </p>
  );
}
