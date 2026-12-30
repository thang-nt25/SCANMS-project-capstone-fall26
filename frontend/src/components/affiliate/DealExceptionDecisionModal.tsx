import type { FormEvent } from 'react';
import { Check, FileCheck2, LoaderCircle, ShieldCheck, Store, UserRound, X } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { calculateMinSafePrice } from '../../utils/pricing-math';

interface Props {
  proposal: {
    store?: { name?: string };
    collaborator?: { fullName?: string; collaboratorProfile?: { tier?: { name?: string; extraBonusPercentage?: number | string } } };
    product?: { title?: string; price?: number | string; floorPrice?: number | string } | null;
    scopeProducts?: Array<{ product?: { title?: string; price?: number | string; floorPrice?: number | string } }>;
    proposedCommissionRate?: number | string;
    targetOrders?: number | string;
    targetRevenue?: number | string;
  };
  approve: boolean;
  busy: boolean;
  note: string;
  error?: string | null;
  onNoteChange: (value: string) => void;
  onClose: () => void;
  onSubmit: (event: FormEvent) => void;
}

export function DealExceptionDecisionModal({ proposal, approve, busy, note, error, onNoteChange, onClose, onSubmit }: Props) {
  const close = () => { if (!busy) onClose(); };
  const length = note.trim().length;
  return <Modal isOpen stickyHeader maxWidth="2xl" onClose={close}
    className="rounded-[10px]! sm:max-w-[660px]! [&_.modal-header]:px-5! [&_.modal-header]:py-4! sm:[&_.modal-header]:px-6! [&_.modal-header_h3]:text-xl! [&_.modal-footer]:px-5! sm:[&_.modal-footer]:px-6! [&_.modal-header_button]:rounded-[6px]!"
    bodyClassName="p-5! sm:p-6!"
    title={approve ? 'Phê duyệt thỏa thuận' : 'Từ chối thỏa thuận'}
    subtitle="Thẩm định mức thù lao vượt ngưỡng Cửa hàng tự duyệt"
    icon={<ShieldCheck size={19} aria-hidden="true" />}
    footer={<div className="flex items-center justify-between gap-3 py-3.5">
      <span className="hidden items-center gap-1.5 text-xs text-[#7D715E] sm:inline-flex"><FileCheck2 size={15} aria-hidden="true" />Lưu lịch sử xét duyệt</span>
      <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
        <button type="button" disabled={busy} onClick={close} className="h-10 cursor-pointer rounded-[6px]! border border-[#EAE4D7] bg-white px-5 text-sm font-medium text-[#7D715E] hover:bg-[#FAF8F5] disabled:opacity-50">Quay lại</button>
        <button type="submit" form="deal-exception-decision" disabled={busy || length < 10}
          className={`inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-[6px]! border px-5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:border-[#EAE4D7] disabled:bg-[#F3EFE6] disabled:text-[#9C9181] ${approve ? 'border-[#B88E4F] enabled:bg-[#C59B58]! enabled:text-[#231D15]! hover:enabled:bg-[#B88E4F]!' : 'border-[#DC2626] bg-[#DC2626] text-white hover:enabled:bg-[#B91C1C]'}`}>
          {busy ? <LoaderCircle size={16} className="animate-spin" /> : approve ? <Check size={16} /> : <X size={16} />}
          {busy ? 'Đang xử lý…' : approve ? 'Phê duyệt thỏa thuận' : 'Xác nhận từ chối'}
        </button>
      </div>
    </div>}>
    <form id="deal-exception-decision" onSubmit={onSubmit} aria-busy={busy} className="space-y-5">
      <div className="overflow-hidden rounded-[6px] border border-[#EAE4D7] bg-white">
        <dl className="m-0 grid gap-4 p-4 sm:grid-cols-2">
          <div className="min-w-0"><dt className="mb-1.5 flex items-center gap-1.5 text-xs text-[#7D715E]"><Store size={14} />Cửa hàng</dt><dd className="m-0 break-words text-sm font-semibold text-[#1A1612]">{proposal.store?.name || 'Chưa có thông tin'}</dd></div>
          <div className="min-w-0 sm:border-l sm:border-[#EAE4D7] sm:pl-4"><dt className="mb-1.5 flex items-center gap-1.5 text-xs text-[#7D715E]"><UserRound size={14} />Đối tác CTV</dt><dd className="m-0 break-words text-sm font-semibold text-[#1A1612]">{proposal.collaborator?.fullName || 'Chưa có thông tin'}</dd></div>
        </dl>
        <dl className="m-0 grid grid-cols-2 border-t border-[#EEDFC6] bg-[#FBF5EB]">
          <div className="p-4"><dt className="text-xs text-[#7D715E]">Thù lao thỏa thuận</dt><dd className="m-0 mt-1 text-[28px] font-bold leading-tight tabular-nums text-[#95692D]">{Number(proposal.proposedCommissionRate || 0)}<span className="ml-0.5 text-lg">%</span></dd></div>
          <div className="my-4 border-l border-[#EEDFC6] px-4"><dt className="text-xs text-[#7D715E]">Cam kết chỉ tiêu</dt><dd className="m-0 mt-1 text-xl font-semibold leading-tight tabular-nums text-[#1A1612]">{Number(proposal.targetOrders || 0) > 0 ? <>{Number(proposal.targetOrders).toLocaleString('vi-VN')} <span className="text-sm font-medium">đơn</span></> : <>{Number(proposal.targetRevenue || 0).toLocaleString('vi-VN')} <span className="text-sm">đ</span></>}</dd></div>
        </dl>
      </div>
      {(() => {
        const scoped = (proposal.scopeProducts?.map((sp) => sp.product).filter(Boolean) || []) as Array<{ title?: string; price?: number | string; floorPrice?: number | string }>;
        const products = scoped.length > 0 ? scoped : proposal.product ? [proposal.product] : [];
        if (!products.length) return null;
        const rate = Number(proposal.proposedCommissionRate || 0);
        const avgPrice = products.reduce((s, p) => s + Number(p.price || 0), 0) / products.length;
        const avgFloor = products.reduce((s, p) => s + Number(p.floorPrice || 0), 0) / products.length;
        const netNoVoucher = Math.round(avgPrice * (1 - rate / 100));
        const netWith10Voucher = Math.round(avgPrice * (1 - rate / 100 - 0.1));
        const minSafePrice = avgFloor > 0 ? calculateMinSafePrice(avgFloor, 0.1, rate / 100) : 0;
        const belowFloor = avgFloor > 0 && netWith10Voucher < avgFloor;
        const tierName = proposal.collaborator?.collaboratorProfile?.tier?.name || 'Đồng';
        const ctvPerOrder = Math.round(avgPrice * rate / 100);
        const ordersGoal = Number(proposal.targetOrders || 0);
        return (
          <div className={`rounded-[6px] border p-3.5 text-xs leading-relaxed ${belowFloor ? 'border-[#DC2626]/30 bg-[#FEF2F2] text-[#991B1B]' : 'border-[#EAE4D7] bg-[#FAF8F5] text-[#514737]'}`}>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 font-semibold text-[#1A1612]">
              <span>Đối chiếu giá sàn &amp; tác động biên ròng ({products.length} SP · Hạng {tierName})</span>
              {avgFloor > 0 && (
                <span className="tabular-nums">
                  Giá sàn{products.length > 1 ? ' TB' : ''}: {avgFloor.toLocaleString('vi-VN')} ₫
                  {minSafePrice > 0 ? ` · An toàn (theo Deal ${rate}% + mã 10%): ${minSafePrice.toLocaleString('vi-VN')} ₫` : ''}
                </span>
              )}
            </div>
            <dl className="m-0 grid grid-cols-1 gap-1.5 sm:grid-cols-3 tabular-nums">
              <div><dt className="text-[#7D715E]">Giá bán{products.length > 1 ? ' TB' : ''}</dt><dd className="m-0 font-semibold text-[#1A1612]">{avgPrice.toLocaleString('vi-VN')} ₫</dd></div>
              <div><dt className="text-[#7D715E]">Thu ròng (trừ {rate}%)</dt><dd className="m-0 font-semibold text-[#1A1612]">{netNoVoucher.toLocaleString('vi-VN')} ₫</dd></div>
              <div><dt className="text-[#7D715E]">Nếu kèm mã 10%</dt><dd className={`m-0 font-semibold ${belowFloor ? 'text-[#DC2626]' : 'text-[#059669]'}`}>{netWith10Voucher.toLocaleString('vi-VN')} ₫</dd></div>
            </dl>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#EAE4D7] pt-2 text-[#1A1612] tabular-nums">
              <span><strong>Thù lao CTV dự kiến:</strong> {ctvPerOrder.toLocaleString('vi-VN')} ₫/đơn ({rate}% · không cộng dồn bậc)</span>
              {ordersGoal > 0 && <span>Tổng chi nếu đạt {ordersGoal.toLocaleString('vi-VN')} đơn: <strong className="text-[#895514]">{(ctvPerOrder * ordersGoal).toLocaleString('vi-VN')} ₫</strong></span>}
            </div>
            {belowFloor && <p className="m-0 mt-2 font-semibold">Cảnh báo: Thấp hơn giá sàn {Math.round(avgFloor - netWith10Voucher).toLocaleString('vi-VN')} ₫/đơn nếu khách dùng kèm mã giảm 10%.</p>}
          </div>
        );
      })()}
      <div>
        <div className="mb-2 flex items-baseline justify-between gap-2"><label htmlFor="decision-note" className="text-sm font-semibold text-[#1A1612]">{approve ? 'Căn cứ phê duyệt' : 'Lý do từ chối'} <span className="text-[#DC2626]">*</span></label><span className="text-[11px] text-[#7D715E]">Bắt buộc</span></div>
        <textarea id="decision-note" required minLength={10} maxLength={1000} disabled={busy} rows={3} value={note} onChange={e => onNoteChange(e.target.value)}
          aria-describedby="decision-note-help" placeholder={approve ? 'Nêu căn cứ đánh giá năng lực CTV và tính khả thi của chỉ tiêu…' : 'Nêu lý do và nội dung cần điều chỉnh…'}
          className="block min-h-[104px] w-full resize-y rounded-[6px]! border border-[#EAE4D7] bg-white px-3.5 py-3 text-sm leading-relaxed text-[#1A1612] outline-none placeholder:text-[#A39786] focus:border-[#C59B58] focus:ring-2 focus:ring-[#C59B58]/15 disabled:bg-[#FAF8F5]" />
        <div id="decision-note-help" className="mt-2 flex justify-between gap-3 text-[11px] text-[#7D715E]"><span>Tối thiểu 10 ký tự · Nội dung được lưu cùng quyết định.</span><span className="shrink-0 tabular-nums">{length}/1.000</span></div>
      </div>
      {error && <p role="alert" className="m-0 rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-sm text-[#DC2626]">{error}</p>}
    </form>
  </Modal>;
}
