import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Clock3, History, XCircle } from 'lucide-react';
import type { RewardPolicy } from '../../services/monthly-rewards.service';
import { Modal } from '../ui/Modal';

import './reward-review.css';
function formatDate(value: string | null | undefined) {
  return value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric',
  }) : null;
}
const money = (value: string | null) => value !== null && Number.isFinite(Number(value)) ? `${Number(value).toLocaleString('vi-VN')} ₫` : 'Chưa ghi nhận';

export function RewardReviewHistoryButton({ policy }: { policy: RewardPolicy }) {
  const [open, setOpen] = useState(false);
  const entries = policy.reviewHistory;
  if (!entries?.length) return null;
  const ordered = [...entries].sort((a,b) => Date.parse(b.resubmittedAt) - Date.parse(a.resubmittedAt));
  const month = policy.yearMonth.split('-').reverse().join('/');
  return <>
    <button type="button" className="reward-log-trigger" aria-haspopup="dialog" aria-expanded={open}
      onClick={() => setOpen(true)}><History size={16}/>Lịch sử ({ordered.length})</button>
    {open && createPortal(<Modal isOpen stickyHeader title="Lịch sử xét duyệt" icon={<History size={21}/>}
      subtitle={[policy.storeName, 'Tháng ' + month, ordered.length + ' lần gửi lại'].filter(Boolean).join(' · ')}
      className="reward-log" bodyClassName="!p-4 sm:!p-5" onClose={() => setOpen(false)}
      footer={<div className="flex items-center justify-between text-xs text-[#7D715E]">
        <span className="flex items-center gap-2"><Clock3 size={15}/>Giờ Việt Nam</span>
        <button type="button" className="reward-log-trigger" onClick={() => setOpen(false)}>Đóng</button>
      </div>}>
      {ordered.map((entry,i) => {
        // Older API responses only include the previous version of each submission.
        const after = entry.submitted ?? (i ? ordered[i-1] : policy);
        const reviewed = formatDate(entry.reviewedAt);
        const sent = formatDate(entry.resubmittedAt);
        return <details key={entry.id} open={i === 0} className="reward-event">
          <summary><strong>Gửi lại lần {ordered.length-i}</strong>{!i && <em>Mới nhất</em>}
            <time dateTime={entry.resubmittedAt}>{sent}</time><ChevronDown size={16}/></summary>
          <div className="reward-reason"><XCircle size={17}/><div><b>Lý do từ chối trước đó</b>
            {reviewed && reviewed !== sent && <small> · {reviewed}</small>}
            <p>{entry.reviewNote || 'Chưa lưu ghi chú chi tiết.'}</p></div></div>
          <table><thead><tr><th>Nội dung</th><th>Trước chỉnh sửa</th><th>Sau chỉnh sửa</th></tr></thead>
            <tbody>{entry.name && entry.name !== after.name && <tr><td>Tên mốc</td><td>{entry.name}</td><td>{after.name || '—'}</td></tr>}
              <tr><td>Mốc doanh số</td><td>{money(entry.targetRevenue)}</td><td>{money(after.targetRevenue)}</td></tr>
              <tr><td>Tiền thưởng</td><td>{money(entry.rewardAmount)}</td><td>{money(after.rewardAmount)}</td></tr>
            </tbody></table>
        </details>;
      })}
    </Modal>, document.body)}
  </>;
}
