import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, ShoppingBag } from 'lucide-react';
import { analyticsService, type ReferralOrderItem } from '../../services/analytics.service';
import { formatMoney, getSafeProductImageUrl, handleProductImageError } from '../../utils/marketplace.utils';
import { kolOrderCommissionStatus, kolOrderCommissionAmountLabel } from '../../utils/kol-order-status';
import { KolReferralOrderDialog } from './KolReferralOrderDialog';

export function KolRecentReferralOrders() {
  const [selected, setSelected] = useState<ReferralOrderItem | null>(null);
  const { data, isPending, refetch } = useQuery({ queryKey: ['kol-recent-referral-orders'], queryFn: () => analyticsService.getCollaboratorReferralOrders({ limit: 3 }, true), staleTime: 120000 });
  return <section className="ko-panel ko-recent" aria-label="Đơn tiếp thị gần đây"><header className="ko-row"><h2><ShoppingBag size={20}/>Đơn tiếp thị gần đây</h2><Link to="/collaborator/reports?tab=orders">Xem tất cả <ArrowUpRight size={14}/></Link></header>
    {isPending ? <p className="kol-report-empty" role="status">Đang tải đơn tiếp thị…</p> : !data ? <p className="kol-report-empty">Chưa tải được đơn tiếp thị.<button type="button" onClick={() => void refetch()}>Thử lại</button></p> : !data.items?.length ? <p className="kol-report-empty">Chưa có đơn tiếp thị được ghi nhận.</p> : <div>{data.items.slice(0, 3).map(order => {
      const product = order.products[0];
      const title = product?.title || order.storeName;
      return <article key={order.id}>
        <img src={getSafeProductImageUrl(product?.imageUrl, product?.title)} alt="" onError={handleProductImageError}/>
        <button type="button" title={title} onClick={() => setSelected(order)}>
          <span>{title}</span>
          <small>{order.orderCode} · <time dateTime={order.createdAt} title={new Date(order.createdAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}>
            {new Date(order.createdAt).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: '2-digit' })}
          </time></small>
        </button>
        <strong title={kolOrderCommissionAmountLabel(order)}>{formatMoney(order.commissionAmount)}</strong>
        <span className="kol-commission-status" data-status={order.commissionStatus}>{kolOrderCommissionStatus(order)}</span>
      </article>;
    })}</div>}
    {selected && <KolReferralOrderDialog order={selected} onClose={() => setSelected(null)}/>}
  </section>;
}
