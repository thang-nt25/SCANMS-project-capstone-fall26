import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Clock3, MessageSquareText } from 'lucide-react';
import type { RewardPolicy } from '../../services/monthly-rewards.service';
import { Modal } from '../ui/Modal';

export function RewardReviewNoteButton({ policy }: { policy: Pick<RewardPolicy, 'reviewNote' | 'reviewedAt' | 'status' | 'isDemo' | 'yearMonth' | 'storeName'> }) {
  const [open, setOpen] = useState(false);
  if (!policy.reviewNote?.trim() || policy.isDemo) return null;
  const title = policy.status === 'REJECTED' ? 'Lý do từ chối' : 'Ghi chú xét duyệt';
  const date = policy.reviewedAt && Number.isFinite(Date.parse(policy.reviewedAt))
    ? new Date(policy.reviewedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : null;
  return <>
    <button type="button" aria-label={title} title={title} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#EEDFC6] bg-white text-[#B88E4F] transition-colors hover:bg-[#FBF5EB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C59B58]">
      <MessageSquareText size={15} aria-hidden="true" />
    </button>
    {open && createPortal(<Modal isOpen title={title} subtitle="Thông tin thẩm định chính sách thưởng" icon={<MessageSquareText size={21} />} onClose={() => setOpen(false)} maxWidth="4xl" stickyHeader className="reward-note-dialog" bodyClassName="p-4 sm:p-7" footer={<div className="reward-dialog-footer"><span>Thời gian theo giờ Việt Nam</span><button type="button" onClick={() => setOpen(false)}>Đóng</button></div>}>
      <dl className="reward-note-context"><div><dt>Cửa hàng</dt><dd>{policy.storeName}</dd></div><div><dt>Kỳ thưởng</dt><dd>Tháng {policy.yearMonth.split('-').reverse().join('/')}</dd></div></dl>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium ${policy.status === 'REJECTED' ? 'border-[#EAE4D7] bg-[#FAF8F5] text-[#DC2626]' : 'border-[#EEDFC6] bg-[#FBF5EB] text-[#8C6226]'}`}><span aria-hidden="true" className="size-1.5 rounded-full bg-current"/>{policy.status === 'REJECTED' ? 'Đã từ chối' : policy.status === 'APPROVED' ? 'Đã duyệt' : 'Ghi nhận xét duyệt'}</span>
        {date && <time dateTime={policy.reviewedAt!} className="inline-flex items-center gap-1.5 text-xs tabular-nums text-[#7D715E]"><Clock3 size={14} aria-hidden="true"/>{date}</time>}
      </div>
      <div className="min-h-[116px] rounded-2xl border border-[#EAE4D7] bg-[#FAF8F5] px-4 py-4 sm:px-5">
        <span className="mb-2 block text-[11px] font-medium uppercase tracking-[0.08em] text-[#7D715E]">Nội dung xét duyệt</span>
        <p className="m-0 whitespace-pre-wrap break-words text-[15px] leading-7 text-[#1A1612]">{policy.reviewNote}</p>
      </div>
    </Modal>, document.body)}
  </>;
}
