import { Bell, Info, PencilLine, Percent, X, ArrowRight, CircleCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from '../../utils/toast';
import api from '../../services/api';
import { authService } from '../../services/auth.service';
import { Modal } from '../ui/Modal';

export function KolFeeEditor() {
  const [current, setCurrent] = useState<number | null>(null);
  const [input, setInput] = useState('');
  const [showInfo, setShowInfo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const media = window.matchMedia('(min-width: 1352px)');
    const sync = () => setWide(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
  if (authService.getCurrentUser()?.role !== 'SYSTEM_ADMIN') return <span>Từ các khoản đã giải ngân</span>;

  const basisPoints = Math.round(Number(input.replace(',', '.')) * 100);
  const valid = /^\d{1,2}([.,]\d{1,2})?$/.test(input);
  async function open() {
    setShowInfo(false);
    setBusy(true);
    try {
      const res = await api.get('/admin/payouts/kol-fee', { headers: { 'x-skip-cache': 'true' } });
      const rate = (res.data?.data ?? res.data ?? res).basisPoints;
      if (!Number.isInteger(rate)) throw new Error();
      setCurrent(rate);
      setInput(String(rate / 100).replace('.', ','));
    } catch {
      toast.error('Không tải được phí rút tiền KOL.');
    } finally { setBusy(false); }
  }
  async function save() {
    if (busy || !valid || current === null || current === basisPoints) return;
    setBusy(true);
    try {
      await api.patch('/admin/payouts/kol-fee', { basisPoints, expectedBasisPoints: current });
      setCurrent(null);
      toast.success('Đã cập nhật phí và gửi thông báo cho KOL.');
    } catch (err) {
      if ((err as {response?: {status: number}}).response?.status === 409) {
        setCurrent(null);
        toast.error('Phí vừa thay đổi. Mở lại để kiểm tra.');
      } else toast.error('Chưa xác nhận được thay đổi. Vui lòng kiểm tra lại.');
    } finally { setBusy(false); }
  }

  const fee = basisPoints * 100;
  const money = (value: number) => value.toLocaleString('vi-VN') + ' ₫';
  const percent = (value: number) => (value / 100).toLocaleString('vi-VN') + '%';
  const changed = valid && current !== null && basisPoints !== current;
  const help = <div className="fee-help-content">
    <dl aria-live="polite">
      <div><dt>Ví dụ KOL rút</dt><dd>1.000.000 ₫</dd></div>
      <div><dt>Phí {valid && percent(basisPoints)}</dt><dd>{valid ? (fee ? '−' : '') + money(fee) : '—'}</dd></div>
      <div><dt>KOL thực nhận</dt><dd>{valid ? money(1000000 - fee) : '—'}</dd></div>
    </dl>
    <p><Bell size={16} aria-hidden="true" />Khi lưu, hệ thống sẽ thông báo cho các KOL đang hoạt động. Yêu cầu đã gửi vẫn giữ mức phí cũ.</p>
  </div>;
  return <>
    <button type="button" disabled={busy} onClick={open}>
      <PencilLine size={14} aria-hidden="true" /> Chỉnh phí rút tiền
    </button>
    {current !== null && createPortal(<Modal isOpen stickyHeader title={<span className="inline-flex items-center gap-2">
        Phí rút tiền KOL
        <button type="button" aria-label="Cách tính và áp dụng phí" aria-expanded={showInfo}
          onClick={() => setShowInfo(value => !value)}
          className="kol-fee-info-toggle"><Info size={18} /></button>
      </span>}
      icon={<Percent size={18} />} maxWidth="2xl" onClose={() => { if (!busy) setCurrent(null); }}
      className="kol-fee-dialog" bodyClassName="kol-fee-body"
      belowHeader={showInfo && wide && <aside className="fee-side" aria-label="Cách tính phí">
        <header>Cách tính phí<button type="button" aria-label="Đóng hướng dẫn" onClick={() => setShowInfo(false)}><X size={17}/></button></header>
        {help}
      </aside>}
      footer={<div className="flex justify-end gap-2.5">
        <button type="button" disabled={busy} onClick={() => setCurrent(null)}
          className="border border-[#EAE4D7] px-5 hover:bg-[#FAF8F5]">Hủy</button>
        <button type="submit" form="kol-fee-form" disabled={busy || !changed}
          className="inline-flex items-center justify-center gap-2 font-semibold px-4">
          <Bell size={16} aria-hidden="true"/>{busy ? 'Đang lưu…' : 'Lưu và thông báo'}
        </button>
      </div>}>
      <form id="kol-fee-form" onSubmit={e => { e.preventDefault(); void save(); }}>
        <div className="kol-fee-rates">
          <div className="fee-current">
            <span><CircleCheck size={16} aria-hidden="true"/>Đang áp dụng</span>
            <strong>{percent(current)}</strong>
          </div>
          <ArrowRight size={19} aria-hidden="true" />
          <label htmlFor="kol-fee-input">Mức phí mới
            <span className="kol-fee-value">
              <input id="kol-fee-input" onFocus={e => e.target.select()} inputMode="decimal" disabled={busy}
                value={input} onChange={e => setInput(e.target.value.trim())} aria-invalid={!valid} />
              <span>%</span>
            </span>
          </label>
        </div>
        {!valid && <p role="alert" className="mt-3 mb-0 text-sm text-[#DC2626]">Nhập từ 0 đến 99,99%, tối đa 2 chữ số thập phân.</p>}
        <section className="fee-notice-preview" aria-label="Xem trước thông báo">
          <div className="fee-notice-heading">
            <span><Bell size={17} aria-hidden="true"/>Thông báo cho KOL</span>
            <span>Xem trước</span>
          </div>
          <div className="fee-notice-message" aria-live="polite" aria-atomic="true">
            {changed ? <>
              <strong>Thay đổi phí rút tiền KOL</strong>
              <p>Phí rút tiền KOL thay đổi từ <b>{percent(current)}</b> sang <b>{percent(basisPoints)}</b>. Áp dụng ngay cho yêu cầu mới. Yêu cầu đã gửi giữ nguyên mức phí.</p>
            </> : <>
              <strong>{valid ? 'Mức phí chưa thay đổi' : 'Chưa thể xem trước'}</strong>
              <p>{valid ? <>Phí rút tiền hiện là <b>{percent(current)}</b>. Khi bạn lưu mức phí mới, các KOL đang hoạt động sẽ nhận thông báo qua biểu tượng chuông.</> : 'Nhập mức phí hợp lệ để xem nội dung thông báo gửi đến KOL.'}</p>
            </>}
          </div>
        </section>
      </form>
    </Modal>, document.body)}
    {current !== null && showInfo && !wide && createPortal(
      <Modal isOpen stickyHeader title="Cách tính phí" maxWidth="sm" className="fee-help-modal"
        onClose={() => setShowInfo(false)}>{help}</Modal>, document.body)}
  </>;
}
