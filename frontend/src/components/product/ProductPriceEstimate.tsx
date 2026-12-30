import { useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Calculator, Check } from 'lucide-react';
import { ProductHelp } from './ProductHelp';
import { Modal } from '../ui/Modal';
import { calculateMinSafePrice } from '../../utils/pricing-math';

export interface ProductPricingPolicy { voucherPercent: number; commissionPercent: number; monthlyBonusPercent?: number }
const money = (value: number) => `${value.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} ₫`;

export function ProductPriceEstimate({ price, floor, policy, name, onUse }: {
  price: number; floor: number; policy: ProductPricingPolicy | null; name: string; onUse: (price: number) => void;
}) {
  const [open, setOpen] = useState(false);
  if (!policy || !Number.isFinite(price) || !Number.isFinite(floor) || price <= 0 || floor <= 0) return null;
  const voucher = Math.round(price * policy.voucherPercent) / 100;
  const commission = Math.round(price * policy.commissionPercent) / 100;
  const monthlyBonus = Math.round(price * (policy.monthlyBonusPercent || 0)) / 100;
  const retained = Math.round((price - voucher - commission - monthlyBonus) * 100) / 100;
  const shortage = Math.max(0, Math.round((floor - retained) * 100) / 100);
  const surplus = Math.max(0, Math.round((retained - floor) * 100) / 100);
  const hardError = price < floor;
  const suggested = calculateMinSafePrice(floor, policy.voucherPercent / 100, (policy.commissionPercent + (policy.monthlyBonusPercent || 0)) / 100);
  return <>
    <button type="button" className="product-retained-trigger" data-warning={shortage > 0} data-error={hardError}
      onClick={() => setOpen(true)} aria-label={`Còn ${money(retained)} · Xem cách tính dự kiến`} title={`Còn ${money(retained)} · Xem cách tính dự kiến`}>
      {shortage > 0 ? <AlertTriangle size={12}/> : <Calculator size={12}/>}
      Còn {money(retained)}
    </button>
    {open && createPortal(<Modal isOpen onClose={() => setOpen(false)} stickyHeader maxWidth="xl"
      overlayClassName="!z-[80]" className="product-pricing-explanation product-dialog-v2" title="Kiểm tra giá bán" subtitle={`${name} · Dự phòng ${Number((policy.voucherPercent+policy.commissionPercent+(policy.monthlyBonusPercent??0)).toFixed(2)).toLocaleString('vi-VN')}% giá bán`} icon={<Calculator size={19}/>}
      footer={<div className="product-dialog-buttons"><button type="button" onClick={() => setOpen(false)}>Đóng</button>
        <button type="button" className="product-primary" onClick={() => { onUse(suggested); setOpen(false); }}>Dùng giá gợi ý</button></div>}>
      <section className="price-estimate-outcome" data-warning={shortage > 0} data-error={hardError} aria-label="Kết quả dự toán">
        <div className="price-estimate-result-heading"><span>Doanh nghiệp còn lại dự kiến</span><span className="price-estimate-status">{shortage > 0 ? <AlertTriangle size={13}/> : <Check size={13}/>} {shortage > 0 ? 'Chưa đủ giữ sàn' : 'Đủ giữ giá sàn'}</span></div>
        <strong className="price-estimate-retained">{money(retained)}</strong>
        <div className="price-estimate-comparison"><span>Giá sàn cần giữ <b>{money(floor)}</b></span><span className="price-estimate-difference">{shortage > 0 ? <>Thiếu <b>{money(shortage)}</b></> : surplus > 0 ? <>Cao hơn sàn <b>{money(surplus)}</b></> : 'Vừa đủ giữ sàn'}</span></div>
      </section>
      <section className="price-estimate-detail" aria-label="Chi tiết dự toán">
        <h4>
          <ProductHelp label="Chi tiết dự toán" title="Cách tính dự toán">
            <div className="price-estimate-formula">
              <span>Giá bán</span>
              <span>− Hoa hồng tối đa</span>
              <span>− Mã ưu đãi tối đa</span>
              <span>− Ngân sách thưởng tháng</span>
              <strong>= Còn lại dự kiến</strong>
            </div>
            <strong>Lưu ý</strong>
            <ul>
              <li>Các tỷ lệ tính trên giá bán trước mã ưu đãi.</li>
              <li>Thưởng tháng chỉ là dự phòng, không tự trừ hoặc trả trên đơn.</li>
              <li>Đơn thực tế dùng mã ưu đãi và thù lao áp dụng.</li>
              <li>Chưa trừ giá vốn, thuế và chi phí khác. Giá sàn khác giá vốn.</li>
            </ul>
          </ProductHelp>
          <span>Trên giá bán trước mã ưu đãi</span>
        </h4>
        <dl className="product-pricing-breakdown">
          <div><dt>Giá bán</dt><dd>{money(price)}</dd></div>
          <div><dt>Hoa hồng tối đa <span className="price-estimate-rate">{policy.commissionPercent}%</span></dt><dd>−{money(commission)}</dd></div>
          <div><dt>Mã ưu đãi tối đa <span className="price-estimate-rate">{policy.voucherPercent}%</span></dt><dd>−{money(voucher)}</dd></div>
          <div><dt>Ngân sách thưởng tháng <span className="price-estimate-rate">{policy.monthlyBonusPercent ?? 0}%</span></dt><dd>{monthlyBonus > 0 && '−'}{money(monthlyBonus)}</dd></div>
        </dl>
      </section>
      {hardError && <p role="alert" className="price-estimate-notice" data-error="true"><AlertTriangle size={14}/>Giá bán thấp hơn giá sàn. Cần điều chỉnh trước khi tiếp tục.</p>}
      <div className="price-estimate-suggested"><div><span>Giá bán gợi ý từ</span><strong>{money(suggested)}</strong></div><p>Đủ giữ giá sàn sau mã ưu đãi<br/>và các khoản dự phòng.</p></div>
    </Modal>, document.body)}
  </>;
}
