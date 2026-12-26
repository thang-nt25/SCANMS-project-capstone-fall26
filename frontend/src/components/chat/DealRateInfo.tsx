const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const signed = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2, signDisplay: 'exceptZero' });

type ProductRate = { baseRate: number; standardRate?: number; tierName?: string | null };

export function DealProductRate({ product, offer }: { product: ProductRate; offer?: number | '' }) {
  const { baseRate, standardRate, tierName } = product;
  if (standardRate == null) return null;
  return (
    <span className="block text-[12px] leading-5 text-[#705637] tabular-nums">
      Tiêu chuẩn <b>{number.format(standardRate)}%</b>
      {tierName && <> · Bậc {tierName}</>}
      {baseRate != null && <> ({signed.format(standardRate - baseRate)} điểm % so với mức gốc)</>}
      {typeof offer === 'number' && Number.isFinite(offer) && (
        <span className="block font-semibold text-[#86591F]">
          Chênh lệch Deal {signed.format(offer - standardRate)} điểm %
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
      {offer !== '' && offer > ceiling ? <b>Vượt trần {number.format(ceiling)}%. </b>
        : offer !== '' && offer > threshold ? <b>Cần Admin phê duyệt. </b> : null}
      Shop tự duyệt đến {number.format(threshold)}%.
    </p>
  );
}
