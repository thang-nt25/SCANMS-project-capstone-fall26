import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Calculator, SlidersHorizontal } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { useVisibleRefresh } from '../../hooks/useVisibleRefresh';
import { getPricingEstimatePolicy, savePricingEstimatePolicy, type PricingEstimatePolicy } from '../../services/pricing-estimate-policy.service';
import './pricing-estimate-settings.css';

export function PricingEstimateSettings() {
  const [policy, setPolicy] = useState<PricingEstimatePolicy | null>(null);
  const [open, setOpen] = useState(false);
  const [voucher, setVoucher] = useState('');
  const [commission, setCommission] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const read = async () => {
    try { const value = await getPricingEstimatePolicy(); setPolicy(value); setError(''); return value; }
    catch (e: any) { setError(e.message || 'Chưa tải được cấu hình dự toán.'); return null; }
  };
  useVisibleRefresh(read, !open, true);
  const edit = async () => {
    setLoading(true); setNotice('');
    const value = await read();
    setLoading(false);
    if (!value) return;
    setVoucher(String(value.voucherPercent)); setCommission(String(value.commissionPercent)); setReason(''); setOpen(true);
  };
  const limits = policy?.limits;
  const numberOk = (value: string, min: number, max: number) => value.trim() !== '' && Number.isFinite(Number(value)) && Number(value) >= min && Number(value) <= max && /^\d+(\.\d{1,2})?$/.test(value);
  const valid = !!limits && numberOk(voucher, limits.voucherMin, limits.voucherMax) && numberOk(commission, limits.commissionMin, limits.commissionMax) && Number(voucher) + Number(commission) < 100 && reason.trim().length >= 10 && reason.trim().length <= 1000;
  const save = async (event: React.FormEvent) => {
    event.preventDefault(); if (!valid || !policy || saving) return;
    setSaving(true); setError('');
    try {
      const saved = await savePricingEstimatePolicy({ voucherPercent: Number(voucher), commissionPercent: Number(commission), expectedVersion: policy.version, reason: reason.trim() });
      setPolicy(saved); setOpen(false); setNotice('Đã lưu tỷ lệ dự toán. Đơn hàng và thỏa thuận đã chốt giữ nguyên.');
    } catch (e: any) { setError(e.message || 'Không lưu được cấu hình dự toán.'); }
    finally { setSaving(false); }
  };
  return <section className="pricing-estimate-settings" aria-label="Cấu hình dự toán giá bán">
    <div className="pricing-estimate-settings-summary"><Calculator size={20}/><div><h3>Dự toán giá bán</h3><p>Tỷ lệ dùng để tính tiền còn lại và gợi ý giá cho cửa hàng.</p></div></div>
    <div className="pricing-estimate-settings-values"><span>Mã ưu đãi <b>{policy ? `${policy.voucherPercent}%` : '—'}</b></span><span>Tổng thù lao CTV <b>{policy ? `${policy.commissionPercent}%` : '—'}</b></span></div>
    <button type="button" onClick={() => void edit()} disabled={loading}><SlidersHorizontal size={15}/>{loading ? 'Đang tải…' : 'Cấu hình dự toán'}</button>
    {!open && error && <p className="pricing-estimate-settings-message" role="alert">{error} <button type="button" onClick={() => void read()}>Thử lại</button></p>}
    {notice && <p className="pricing-estimate-settings-message" role="status">{notice}</p>}
    {open && policy && createPortal(<Modal isOpen onClose={() => { if (!saving) setOpen(false); }} stickyHeader maxWidth="lg" title="Cấu hình dự toán giá bán" subtitle="Áp dụng cho công cụ dự toán của các cửa hàng" className="pricing-estimate-settings-dialog"
      footer={<div className="pricing-estimate-settings-actions"><button type="button" disabled={saving} onClick={() => setOpen(false)}>Hủy</button><button type="submit" form="pricing-estimate-settings-form" disabled={!valid || saving}>{saving ? 'Đang lưu…' : 'Lưu cấu hình'}</button></div>}>
      <form id="pricing-estimate-settings-form" onSubmit={save} noValidate>
        <p className="pricing-estimate-settings-explanation">Chỉ điều chỉnh kịch bản dự toán và giá gợi ý. Mã ưu đãi, thỏa thuận, tiền của đơn hàng và ví CTV không thay đổi theo cấu hình này.</p>
        <div className="pricing-estimate-settings-fields">
          <label>Mã ưu đãi dự toán (%)<input type="number" inputMode="decimal" step="0.01" min={policy.limits.voucherMin} max={policy.limits.voucherMax} value={voucher} onChange={e => setVoucher(e.target.value)}/><small>Từ {policy.limits.voucherMin}% đến {policy.limits.voucherMax}%</small></label>
          <label>Tổng thù lao CTV dự toán (%)<input type="number" inputMode="decimal" step="0.01" min={policy.limits.commissionMin} max={policy.limits.commissionMax} value={commission} onChange={e => setCommission(e.target.value)}/><small>Từ {policy.limits.commissionMin}% đến {policy.limits.commissionMax}%</small></label>
        </div>
        <p className="pricing-estimate-settings-help">Mức tối thiểu {policy.limits.commissionMin}% bao quát thù lao tiêu chuẩn của các bậc CTV. Trần theo chính sách hiện hành: {policy.limits.commissionMax}%.</p>
        {limits && numberOk(voucher, limits.voucherMin, limits.voucherMax) && numberOk(commission, limits.commissionMin, limits.commissionMax) && <div className="pricing-estimate-settings-example"><span>Ví dụ giá bán 200.000 ₫ · Còn lại dự kiến</span><strong>{(Math.round(200000 * (1 - Number(voucher) / 100 - Number(commission) / 100) * 100) / 100).toLocaleString('vi-VN')} ₫</strong></div>}
        <label className="pricing-estimate-settings-reason">Lý do thay đổi <span>*</span><textarea value={reason} onChange={e => setReason(e.target.value)} minLength={10} maxLength={1000} placeholder="Nêu lý do điều chỉnh tỷ lệ dự toán…"/><small>Ít nhất 10 ký tự · Lưu vào lịch sử kiểm toán</small></label>
        {policy.updatedAt && <p className="pricing-estimate-settings-help">Cập nhật gần nhất: {new Date(policy.updatedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</p>}
        {error && <div className="pricing-estimate-settings-error" role="alert">{error}<button type="button" onClick={() => void edit()}>Tải cấu hình mới nhất</button></div>}
      </form>
    </Modal>, document.body)}
  </section>;
}
