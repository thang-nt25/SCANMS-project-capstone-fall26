import { CircleCheck, CircleX, Clock3, RefreshCw } from 'lucide-react';
import type { CustomerWithdrawal } from '../../services/customer-withdrawals.service';

type Status = CustomerWithdrawal['status'];

export const customerPayoutLabels: Record<Status, string> = {
  PENDING: 'Chờ duyệt',
  PROCESSING: 'Đang xử lý',
  APPROVED: 'Đã giải ngân',
  REJECTED: 'Đã từ chối',
};

export const kolPayoutLabels: Record<Status, string> = {
  ...customerPayoutLabels,
  PROCESSING: 'Chờ đối soát',
};

export const payoutIcons = { PENDING: Clock3, PROCESSING: RefreshCw, APPROVED: CircleCheck, REJECTED: CircleX };

export function PayoutStatus({status, customer = false}: {status: Status; customer?: boolean}) {
  const Icon = payoutIcons[status];
  const labels = customer ? customerPayoutLabels : kolPayoutLabels;
  return <span className="payout-state" data-status={status}>
    {Icon && <span aria-hidden="true"><Icon size={15}/></span>}
    {labels[status] ?? status}
  </span>;
}
