import { History, Tag, CheckCircle2, XCircle, Clock3 } from 'lucide-react';
import './coupon-history.css';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { auditService } from '@/services/audit.service';
import { authService } from '@/services/auth.service';
import { Modal } from '@/components/ui/Modal';
import { PlacementRecords, recordsPerPage } from './PlacementRecords';
import { OversightPager } from './OversightLayout';

const decisions: Record<string, string> = {
  COUPON_APPROVED: 'Duyệt mã', COUPON_APPROVED_BY_MANAGER: 'Duyệt mã',
  COUPON_REJECTED: 'Từ chối mã', COUPON_BLOCK_APPROVED: 'Duyệt ngừng mã',
  COUPON_BLOCK_REJECTED: 'Từ chối ngừng mã', COUPON_POLICY_UPDATED: 'Cập nhật điều kiện',
  COUPON_POLICY_REJECTED: 'Từ chối chỉnh sửa', ADMIN_COUPON_BLOCKED: 'Khóa mã',
  ADMIN_COUPON_UNBLOCKED: 'Mở khóa mã', SPONSORSHIP_CANCELLED: 'Hủy gói',
};

export function MarketingHistory({scope, onClose}: {scope: 'coupons' | 'sponsorship'; onClose: () => void}) {
  const [page,setPage] = useState(1);
  const ads = scope === 'sponsorship';
  const limit = ads ? recordsPerPage : 10;
  const log = useQuery({
    queryKey: ['marketing-history', authService.getCurrentUser()?.id, scope, page, limit],
    queryFn: () => auditService.getAuditLogs({reviewScope: scope, page, limit}),
  });
  const total = log.data?.pagination.total ?? 0;
  if (ads) return <PlacementRecords page={page} total={total} onPage={setPage} onClose={onClose}
    loading={log.isLoading} failed={log.isError} retry={() => void log.refetch()}
    rows={(log.data?.items ?? []).map(row => {
      const decision = row.details?.decision;
      return {
        id: row.id, title: row.details?.headline, store: row.details?.storeName,
        actor: row.actor?.name || 'Hệ thống', start: row.createdAt,
        rejected: decision === 'REJECT' || row.action === 'SPONSORSHIP_CANCELLED',
        status: decisions[row.action] ?? (decision === 'APPROVE' ? 'Duyệt quảng bá' :
          decision === 'REJECT' ? 'Từ chối quảng bá' : row.actionNameVi),
      };
    })}/>;
  const title = 'Lịch sử duyệt mã ưu đãi';
  return <Modal isOpen stickyHeader onClose={onClose} icon={<History size={20}/>}
    title={title} subtitle="Giờ Việt Nam (GMT+7)" maxWidth="4xl"
    className="coupon-history" bodyClassName="p-0 sm:p-0"
    footer={total > 10 && <OversightPager showRange={false} page={page} total={total} onChange={setPage}/>}>
    {log.isLoading ? <p role="status">Đang tải lịch sử…</p> :
      log.isError ? <p role="alert">Không tải được lịch sử. <button onClick={() => void log.refetch()}>Thử lại</button></p> :
      !log.data?.items.length ? <p>Chưa có quyết định.</p> :
      <table aria-label={title}>
        <thead><tr><th>Mã ưu đãi</th><th>Quyết định</th><th>Người thực hiện</th><th>Thời gian</th></tr></thead>
        <tbody>{log.data.items.map(row => {
          const date = new Date(row.createdAt);
          const zone = {timeZone:'Asia/Ho_Chi_Minh'};
          const code = row.details?.displayCode || row.details?.code;
          const decision = row.details?.decision;
          const outcome = decision === 'APPROVE' ? 'Duyệt quảng bá' : decision === 'REJECT' ? 'Từ chối quảng bá' : row.actionNameVi;
          const rejected = decision === 'REJECT' || row.action.includes('REJECTED') || row.action === 'SPONSORSHIP_CANCELLED';
          const Icon = rejected ? XCircle : decision === 'APPROVE' || row.action.includes('APPROVED') ? CheckCircle2 : Clock3;
          return <tr key={row.id}>
            <th scope="row"><span><Tag size={16}/>{typeof code === 'string' && code.length <= 20 ? code : 'Chưa rõ mã'}</span></th>
            <td><span className={rejected ? 'rejected' : ''}><Icon size={15}/>{decisions[row.action] ?? outcome}</span></td>
            <td>{row.actor?.name || 'Hệ thống'}</td>
            <td><time dateTime={row.createdAt}>{date.toLocaleDateString('vi-VN',zone)}<small>{date.toLocaleTimeString('vi-VN',zone)}</small></time></td>
          </tr>;
        })}</tbody>
      </table>}
  </Modal>;
}
