import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { History } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import api from '../../services/api';
import { unwrap } from '../../services/enterprise-pricing.service';
import { authService } from '../../services/auth.service';

const labels = { pricing: 'Lịch sử điều chỉnh', promotions: 'Lịch sử xét duyệt', reports: 'Lịch sử xử lý' };
const actions: Record<string, string> = {
  PRODUCT_MAP_CONFIGURED: 'Điều chỉnh giá sàn',
  PRICE_PROMOTION_APPROVED: 'Đã duyệt',
  PRICE_PROMOTION_REJECTED: 'Đã từ chối',
  ESCALATED: 'Chuyển quản trị viên',
  DISMISSED: 'Không phát hiện vi phạm',
  CORRECTION_REQUESTED: 'Yêu cầu chỉnh sửa',
  HIDDEN: 'Đã ẩn sản phẩm',
};
type Entry = {
  id: string;
  createdAt: string;
  actor?: string;
  action: string;
  product?: { title: string; sku: string };
  reference?: string;
  note?: string;
  previousFloor?: string;
  floorPrice?: number;
  variants?: { variantId: string; floorPrice: number }[];
};
const money = (n?: string | number) =>
  n == null ? 'Chưa thiết lập' : Number(n).toLocaleString('vi-VN') + ' ₫';
export function PricingHistory({ scope }: { scope: keyof typeof labels }) {
  const [page, setPage] = useState(0);
  const { data, isPending, isError, refetch } = useQuery<{ items: Entry[]; hasMore: boolean }>({
    queryKey: ['pricing-history', authService.getCurrentUser()?.id, scope, page],
    queryFn: () =>
      api
        .get('/pricing/history/' + scope, { params: { page }, headers: { 'x-skip-cache': '1' } })
        .then(unwrap),
    enabled: page > 0,
    retry: false,
    staleTime: 0,
  });
  return (
    <>
      <button className={scope === 'pricing' ? 'pm-secondary' : 'pm-primary'} onClick={() => setPage(1)}>
        <History size={16} />
        {labels[scope]}
      </button>
      {page > 0 && (
        <Modal
          isOpen
          title={labels[scope]}
          subtitle="Tất cả thời gian · Mới nhất trước"
          onClose={() => setPage(0)}
          maxWidth="2xl"
          icon={<History />}
        >
          <div className="pm-alerts">
            {isPending ? (
              <p>Đang tải lịch sử…</p>
            ) : isError ? (
              <button onClick={() => void refetch()}>Không tải được lịch sử · Thử lại</button>
            ) : !data.items.length ? (
              <p>Chưa có lịch sử.</p>
            ) : (
              data.items.map((e) => (
                <article key={e.id}>
                  <strong>
                    {e.product?.title || e.reference || 'Sản phẩm'} · {actions[e.action] || e.action}
                  </strong>
                  <small>
                    {e.product?.sku} · {e.actor || 'Hệ thống'} ·{' '}
                    {new Date(e.createdAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
                  </small>
                  {e.floorPrice != null && (
                    <p>
                      {money(e.previousFloor)} → {money(e.floorPrice)}
                    </p>
                  )}
                  {!!e.variants?.length && (
                    <details>
                      <summary>{e.variants.length} phân loại</summary>
                      {e.variants.map((v) => (
                        <p key={v.variantId}>
                          {v.variantId} · {money(v.floorPrice)}
                        </p>
                      ))}
                    </details>
                  )}
                  {e.note && <p>{e.note}</p>}
                </article>
              ))
            )}
            {(page > 1 || data?.hasMore) && (
              <div className="flex items-center justify-end gap-2">
                <button disabled={page === 1} onClick={() => setPage(page - 1)}>
                  Trước
                </button>
                {page}
                <button disabled={!data?.hasMore} onClick={() => setPage(page + 1)}>
                  Sau
                </button>
              </div>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
