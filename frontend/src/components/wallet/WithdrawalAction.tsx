import { ClipboardCheck, FileX2, ReceiptText, RefreshCw, Eye } from 'lucide-react';

const actions = {
  PENDING: { label: 'Xét duyệt', icon: ClipboardCheck },
  PROCESSING: { label: 'Đối soát giao dịch', icon: RefreshCw },
  APPROVED: { label: 'Xem giao dịch', icon: ReceiptText },
  REJECTED: { label: 'Xem lý do', icon: FileX2 },
};

export function WithdrawalAction({ status, onClick }: { status: string; onClick: () => void }) {
  const { label, icon: Icon } = Object.prototype.hasOwnProperty.call(actions, status)
    ? actions[status as keyof typeof actions]
    : { label: 'Xem yêu cầu', icon: Eye };
  return <button type="button" className="withdrawal-action" data-status={status} onClick={onClick}>
    <Icon size={15} aria-hidden="true"/>{label}
  </button>;
}
