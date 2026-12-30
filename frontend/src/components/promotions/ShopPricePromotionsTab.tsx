import { useState, useEffect } from 'react';
import {
  Tag,
  Layers,
  Wallet,
  ChevronLeft,
  ChevronRight,
  Clock3,
  CheckCircle2,
  ShieldCheck,
  Ban,
  Calendar,
  Search,
  Eye,
} from 'lucide-react';
import { pricingApi, requestError } from '../../services/enterprise-pricing.service';
import { ProposePromotionModal } from './ProposePromotionModal';
import { getSafeProductImageUrl, handleProductImageError } from '@/utils/marketplace.utils';
import { toast } from '../../utils/toast';
import { Modal } from '../ui/Modal';
import { Select } from '../ui/Select';

const money = (val: unknown) => (val == null ? '0 đ' : `${Number(val).toLocaleString('vi-VN')} đ`);

const pageSize = 10;
const dateLabel = (value: string) =>
  value
    ? new Date(value).toLocaleDateString('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : '—';

export function ShopPricePromotionsTab({
  promotions,
  loading,
  listError,
  isCreateOpen,
  onClose,
  onChanged,
}: {
  promotions: any[];
  loading: boolean;
  listError: unknown;
  isCreateOpen: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [page, setPage] = useState(1);
  const [catalog, setCatalog] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'ACTIVE' | 'FINISHED'>('ALL');
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<any | null>(null);
  const [search, setSearch] = useState('');
  const [viewingId, setViewingId] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    pricingApi
      .catalog()
      .then((rows) => {
        if (current) setCatalog(Array.isArray(rows) ? rows : []);
      })
      .catch((err) => {
        if (current) setError(requestError(err));
      });
    return () => {
      current = false;
    };
  }, []);

  const handleCancelPromotion = async (id: string) => {
    if (cancellingId) return;
    setCancellingId(id);
    try {
      await pricingApi.cancel(id);
      setCancelTarget(null);
      toast.success('Đã hủy chương trình giảm giá.');
      onChanged?.();
    } catch (err) {
      toast.error(requestError(err));
    } finally {
      setCancellingId(null);
    }
  };

  // Filtered promotions
  const filteredPromotions = promotions.filter((p) => {
    const keyword = search.trim().toLocaleLowerCase('vi-VN');
    if (
      keyword &&
      ![p.product?.title, p.product?.sku, p.variant?.name, p.variant?.sku, p.reason].some((value) =>
        String(value || '')
          .toLocaleLowerCase('vi-VN')
          .includes(keyword),
      )
    )
      return false;
    if (activeFilter === 'ALL') return true;
    if (activeFilter === 'PENDING') return p.status === 'PENDING';
    if (activeFilter === 'APPROVED') return p.status === 'APPROVED';
    if (activeFilter === 'ACTIVE') return p.status === 'ACTIVE';
    if (activeFilter === 'FINISHED') return ['REJECTED', 'EXPIRED', 'CANCELLED'].includes(p.status);
    return true;
  });

  // KPI Metrics
  const pendingCount = promotions.filter((p) => p.status === 'PENDING').length;
  const activeCount = promotions.filter((p) => p.status === 'ACTIVE').length;
  const totalBudgetUsed = promotions.reduce((sum, p) => sum + Number(p.budgetUsed || 0), 0);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PENDING':
        return (
          <span className="inline-flex items-center gap-1 rounded-[5px] border border-[#FDE68A] bg-[#FEF3C7] px-2 py-0.5 text-xs font-semibold text-[#B45309]">
            <Clock3 className="h-3 w-3" />
            Chờ duyệt
          </span>
        );
      case 'APPROVED':
        return (
          <span className="inline-flex items-center gap-1 rounded-[5px] border border-[#EEDFC6] bg-[#F3EFE6] px-2 py-0.5 text-xs font-semibold text-[#8C6226]">
            <ShieldCheck className="h-3 w-3" />
            Đã duyệt
          </span>
        );
      case 'ACTIVE':
        return (
          <span className="inline-flex items-center gap-1 rounded-[5px] border border-[#EEDFC6] bg-[#FBF5EB] px-2 py-0.5 text-xs font-semibold text-[#805B27]">
            <CheckCircle2 className="h-3 w-3" />
            Đang áp dụng
          </span>
        );
      case 'REJECTED':
        return (
          <span className="inline-flex items-center gap-1 rounded-[5px] border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 text-xs font-semibold text-[#DC2626]">
            <Ban className="h-3 w-3" />
            Bị từ chối
          </span>
        );
      case 'CANCELLED':
        return (
          <span className="inline-flex items-center gap-1 rounded-[5px] border border-[#E2E8F0] bg-[#F1F5F9] px-2 py-0.5 text-xs font-semibold text-[#64748B]">
            Đã hủy
          </span>
        );
      case 'EXPIRED':
      default:
        return (
          <span className="inline-flex items-center gap-1 rounded-[5px] border border-[#E2E8F0] bg-[#F1F5F9] px-2 py-0.5 text-xs font-semibold text-[#64748B]">
            Đã kết thúc
          </span>
        );
    }
  };

  const pageCount = Math.max(1, Math.ceil(filteredPromotions.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const offset = (currentPage - 1) * pageSize;
  const stats = [
    { label: 'Tổng đề xuất', value: promotions.length, icon: Layers, filter: 'ALL' },
    { label: 'Chờ duyệt', value: pendingCount, icon: Clock3, filter: 'PENDING' },
    { label: 'Đang áp dụng', value: activeCount, icon: CheckCircle2, filter: 'ACTIVE' },
    { label: 'Chi phí giảm giá', value: money(totalBudgetUsed), icon: Wallet, filter: null },
  ] as const;

  return (
    <div className="shop-price-list space-y-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(({ label, value, icon: Icon, filter }) => {
          const content = (
            <>
              <span className="flex items-center justify-between gap-1 text-sm font-semibold">
                {label}
                <span className="rounded-md bg-[#FBF5EB] p-2 text-[#B88E4F]">
                  <Icon size={18} />
                </span>
              </span>
              <strong className="break-words text-xl font-semibold tabular-nums sm:text-2xl">
                {loading || listError ? '—' : value}
              </strong>
            </>
          );
          const style =
            'flex min-w-0 min-h-[118px] flex-col justify-between gap-3 rounded-lg border border-[#EAE4D7] bg-white p-3 text-left sm:p-4';
          return filter ? (
            <button
              type="button"
              key={label}
              aria-pressed={activeFilter === filter}
              onClick={() => {
                setActiveFilter(filter);
                setPage(1);
              }}
              className={style + ' hover:border-[#C59B58] aria-pressed:border-[#C59B58] aria-pressed:bg-[#FBF5EB]'}
            >
              {content}
            </button>
          ) : (
            <div key={label} className={style}>
              {content}
            </div>
          );
        })}
      </div>
      <section className="min-w-0 rounded-lg border border-[#EAE4D7] bg-white">
        <div className="flex flex-wrap items-center gap-3 p-3 sm:px-4">
          <h2 className="mr-auto text-lg font-bold">Danh sách đề xuất</h2>
          <div className="shop-price-filter-search w-full lg:max-w-[36%] rounded-md!">
            <Search size={16} />
            <input
              type="search"
              aria-label="Tìm đề xuất"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Tìm sản phẩm, mã hàng hoặc lý do đề xuất..."
            />
          </div>
          <div className="w-full lg:w-[190px]">
            <Select
              aria-label="Lọc trạng thái đề xuất giảm giá"
              value={activeFilter}
              onChange={(event) => {
                setActiveFilter(event.target.value as typeof activeFilter);
                setPage(1);
              }}
              searchable={false}
              portal
              className="h-11 w-full rounded-md!"
              options={[
                { value: 'ALL', label: 'Tất cả trạng thái' },
                { value: 'PENDING', label: `Chờ duyệt (${pendingCount})` },
                { value: 'ACTIVE', label: `Đang áp dụng (${activeCount})` },
                {
                  value: 'APPROVED',
                  label: `Đã duyệt (${promotions.filter((item) => item.status === 'APPROVED').length})`,
                },
                {
                  value: 'FINISHED',
                  label: `Lịch sử (${promotions.filter((item) => ['REJECTED', 'EXPIRED', 'CANCELLED'].includes(item.status)).length})`,
                },
              ]}
            />
          </div>
        </div>
        {error && (
          <p role="alert" className="px-4 text-sm text-[#DC2626]">
            {error}
          </p>
        )}
        {listError ? (
          <div role="alert" className="p-6 text-center">
            {requestError(listError)}
            <button type="button" className="ml-3 underline" onClick={onChanged}>
              Thử lại
            </button>
          </div>
        ) : loading ? (
          <p className="p-8 text-center">Đang tải đề xuất…</p>
        ) : filteredPromotions.length === 0 ? (
          <div className="border-t border-[#EAE4D7] py-12 text-center">
            <Tag className="mx-auto mb-3 text-[#B88E4F]" size={28} />
            <h3 className="font-semibold">
              {promotions.length ? 'Không tìm thấy đề xuất phù hợp' : 'Chưa có đề xuất giảm giá'}
            </h3>
            {promotions.length > 0 && (
              <button
                className="mt-2 text-sm underline"
                onClick={() => {
                  setSearch('');
                  setActiveFilter('ALL');
                  setPage(1);
                }}
              >
                Xóa bộ lọc
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] table-fixed text-center text-[13px] tabular-nums">
                <thead className="bg-[#F3EFE6] text-[#231D15]">
                  <tr className="h-[42px] [&>th]:font-semibold">
                    <th className="w-[25%] pl-4 text-left">Sản phẩm</th>
                    <th className="w-[11%] text-right">Giá gốc</th>
                    <th className="w-[10%]">Mức giảm</th>
                    <th className="w-[11%] text-right">Giá sau giảm</th>
                    <th className="w-[19%]">Thời gian áp dụng</th>
                    <th className="w-[14%]">Trạng thái</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPromotions.slice(offset, offset + pageSize).map((item) => {
                    const product = item.product;
                    const variant = item.variant;
                    const listPrice = Number(
                      variant?.listPrice ?? variant?.price ?? product?.listPrice ?? product?.price ?? 0,
                    );
                    const proposedPrice = Number(item.proposedPrice);
                    const discountPct =
                      listPrice > 0 ? Math.round(((listPrice - proposedPrice) / listPrice) * 100) : 0;
                    const floorPrice = Number(variant?.floorPrice ?? product?.floorPrice ?? 0);
                    const budgetUsed = Number(item.budgetUsed || 0);
                    const budgetTotal = Number(item.budgetTotal || 1);
                    const budgetPct = Math.min(100, Math.round((budgetUsed / budgetTotal) * 100));

                    const imgUrl = getSafeProductImageUrl(variant?.imageUrl || product?.imageUrl, product?.title);

                    return (
                      <tr key={item.id} className="h-[74px] border-b border-[#EAE4D7] hover:bg-[#FAF8F5]">
                        <td className="pl-4 text-left">
                          <div className="flex items-center gap-3">
                            <img
                              className="size-11 shrink-0 rounded-md border border-[#EAE4D7] object-cover"
                              src={imgUrl}
                              alt=""
                              onError={handleProductImageError}
                            />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold" title={product?.title}>
                                {product?.title || 'Sản phẩm'}
                              </p>
                              <p className="truncate text-xs text-[#7D715E]" title={variant?.name}>
                                SKU: {variant?.sku || product?.sku || '—'} {variant?.name && ' · ' + variant.name}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="text-right">{money(listPrice)}</td>
                        <td className="font-semibold text-[#905D19]">
                          {discountPct > 0 ? '−' + discountPct + '%' : '—'}
                        </td>
                        <td className="text-right font-semibold">{money(proposedPrice)}</td>
                        <td className="text-xs">
                          {dateLabel(item.startsAt)} – {dateLabel(item.endsAt)}
                        </td>
                        <td>{getStatusBadge(item.status)}</td>
                        <td>
                          <div className="flex justify-center gap-2 [&>button]:grid [&>button]:size-8 [&>button]:place-items-center [&>button]:rounded-md [&>button]:border [&>button]:border-[#EAE4D7] [&>button]:text-[#805B27] [&>button:hover]:bg-[#FBF5EB]">
                            <button
                              type="button"
                              title="Xem hồ sơ"
                              aria-label="Xem hồ sơ"
                              onClick={() => setViewingId(item.id)}
                            >
                              <Eye size={16} />
                            </button>
                            {['PENDING', 'APPROVED', 'ACTIVE'].includes(item.status) && (
                              <button
                                type="button"
                                title={item.status === 'ACTIVE' ? 'Dừng giảm giá' : 'Hủy đề xuất'}
                                aria-label={item.status === 'ACTIVE' ? 'Dừng giảm giá' : 'Hủy đề xuất'}
                                onClick={() => setCancelTarget(item)}
                                disabled={!!cancellingId}
                              >
                                <Ban size={16} />
                              </button>
                            )}
                          </div>
                          <Modal
                            isOpen={viewingId === item.id}
                            onClose={() => setViewingId(null)}
                            title="Hồ sơ đề xuất giảm giá"
                            subtitle={product?.title}
                            icon={<Tag size={22} />}
                            maxWidth="3xl"
                            stickyHeader
                            className="price-details-dialog shop-price-details"
                            bodyClassName="price-details-body"
                            footer={
                              <div className="price-details-footer">
                                <span>Giờ Việt Nam · GMT+7</span>
                                <div>
                                  <button
                                    type="button"
                                    className="price-details-close"
                                    onClick={() => setViewingId(null)}
                                  >
                                    Đóng
                                  </button>
                                  {['PENDING', 'APPROVED', 'ACTIVE'].includes(item.status) && (
                                    <button
                                      type="button"
                                      className="price-details-cancel"
                                      onClick={() => {
                                        setViewingId(null);
                                        setCancelTarget(item);
                                      }}
                                    >
                                      {item.status === 'ACTIVE' ? 'Dừng giảm giá' : 'Hủy đề xuất'}
                                    </button>
                                  )}
                                </div>
                              </div>
                            }
                          >
                            <div className="price-details-product">
                              <img
                                src={imgUrl}
                                onError={handleProductImageError}
                                alt={product?.title || 'Sản phẩm'}
                              />
                              <div>
                                <h4>{product?.title || 'Sản phẩm'}</h4>
                                <p>{variant?.name || 'Toàn bộ phân loại'}</p>
                                <span>SKU: {variant?.sku || product?.sku || 'Chưa ghi nhận'}</span>
                              </div>
                              {getStatusBadge(item.status)}
                            </div>
                            <div className="shop-price-request-body">
                              <section className="shop-price-request-price">
                                <span>Giá đề xuất</span>
                                <div>
                                  <strong>{money(proposedPrice)}</strong>
                                  {discountPct > 0 && <b>−{discountPct}%</b>}
                                </div>
                                <dl>
                                  <div>
                                    <dt>Giá niêm yết</dt>
                                    <dd>{money(listPrice)}</dd>
                                  </div>
                                  <div>
                                    <dt>Giá sàn tối thiểu</dt>
                                    <dd>{floorPrice > 0 ? money(floorPrice) : 'Chưa thiết lập'}</dd>
                                  </div>
                                </dl>
                              </section>
                              <section className="shop-price-request-period">
                                <h4>
                                  <Calendar size={15} aria-hidden="true" /> Thời gian áp dụng
                                </h4>
                                <dl>
                                  {[
                                    ['Bắt đầu', item.startsAt],
                                    ['Kết thúc', item.endsAt],
                                  ].map(([label, value]) => (
                                    <div key={label}>
                                      <dt>{label}</dt>
                                      <dd>
                                        {new Date(value).toLocaleString('vi-VN', {
                                          timeZone: 'Asia/Ho_Chi_Minh',
                                          hour: '2-digit',
                                          minute: '2-digit',
                                          day: '2-digit',
                                          month: '2-digit',
                                          year: 'numeric',
                                        })}
                                      </dd>
                                    </div>
                                  ))}
                                </dl>
                                <small>Giờ Việt Nam</small>
                              </section>
                              <section className="shop-price-request-reason">
                                <h4>Lý do đề xuất</h4>
                                <p>{item.reason || 'Chưa có nội dung'}</p>
                              </section>
                            </div>
                            <footer className="shop-price-request-footer">
                              <div>
                                <span>Chi phí giảm đã ghi nhận</span>
                                <strong>{money(budgetUsed)}</strong>
                                {budgetTotal < 1000000000000 && (
                                  <small>
                                    / {money(budgetTotal)} · {budgetPct}% ngân sách
                                  </small>
                                )}
                              </div>
                            </footer>
                            {item.reviewNote && (
                              <div className="shop-price-request-review">
                                <ShieldCheck size={15} aria-hidden="true" />
                                <div>
                                  <strong>Phản hồi xét duyệt</strong>
                                  <p>{item.reviewNote}</p>
                                </div>
                              </div>
                            )}
                            {item.createdAt && (
                              <p className="shop-price-details-created">
                                Gửi lúc{' '}
                                {new Date(item.createdAt).toLocaleString('vi-VN', {
                                  timeZone: 'Asia/Ho_Chi_Minh',
                                })}
                              </p>
                            )}
                          </Modal>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {pageCount > 1 && (
              <nav
                aria-label="Phân trang đề xuất"
                className="flex items-center justify-end gap-2 p-3 text-sm [&>button]:grid [&>button]:size-8 [&>button]:place-items-center [&>button]:rounded-md [&>button]:border [&>button]:border-[#EAE4D7] [&>button:disabled]:opacity-40"
              >
                <button
                  aria-label="Trang trước"
                  disabled={currentPage === 1}
                  onClick={() => setPage(currentPage - 1)}
                >
                  <ChevronLeft size={16} />
                </button>
                {Array.from(
                  { length: Math.min(3, pageCount) },
                  (_, i) => Math.max(1, Math.min(currentPage - 1, pageCount - 2)) + i,
                ).map((n) => (
                  <button
                    key={n}
                    aria-current={n === currentPage ? 'page' : undefined}
                    className="aria-[current=page]:bg-[#FBF5EB] aria-[current=page]:border-[#C59B58]!"
                    onClick={() => setPage(n)}
                  >
                    {n}
                  </button>
                ))}
                <button
                  aria-label="Trang sau"
                  disabled={currentPage === pageCount}
                  onClick={() => setPage(currentPage + 1)}
                >
                  <ChevronRight size={16} />
                </button>
              </nav>
            )}
          </>
        )}
      </section>

      {/* Propose Promotion Modal */}
      <Modal
        isOpen={Boolean(cancelTarget)}
        onClose={() => {
          if (!cancellingId) setCancelTarget(null);
        }}
        title={cancelTarget?.status === 'ACTIVE' ? 'Dừng giảm giá sản phẩm?' : 'Hủy đề xuất giảm giá?'}
        icon={<Ban size={21} />}
        maxWidth="xl"
        className="shop-price-cancel-dialog"
        footer={
          <div className="shop-price-cancel-actions">
            <button type="button" disabled={Boolean(cancellingId)} onClick={() => setCancelTarget(null)}>
              Giữ lại
            </button>
            <button
              type="button"
              disabled={Boolean(cancellingId)}
              onClick={() => void handleCancelPromotion(cancelTarget.id)}
            >
              {cancellingId ? 'Đang xử lý…' : cancelTarget?.status === 'ACTIVE' ? 'Xác nhận dừng' : 'Xác nhận hủy'}
            </button>
          </div>
        }
      >
        {cancelTarget && (
          <>
            <div className="shop-price-cancel-product">
              <img
                src={getSafeProductImageUrl(cancelTarget.variant?.imageUrl || cancelTarget.product?.imageUrl)}
                onError={handleProductImageError}
                alt=""
              />
              <div>
                <strong>{cancelTarget.product?.title || 'Sản phẩm'}</strong>
                <span>{cancelTarget.variant?.name || 'Toàn bộ phân loại'}</span>
                <b>{money(cancelTarget.proposedPrice)}</b>
              </div>
            </div>
            <p className="shop-price-cancel-message">
              {cancelTarget.status === 'PENDING'
                ? 'Đề xuất sẽ được rút khỏi danh sách chờ duyệt.'
                : 'Ưu đãi sẽ ngừng áp dụng cho đơn hàng mới. Đơn đã đặt giữ nguyên giá.'}
            </p>
          </>
        )}
      </Modal>
      {isCreateOpen && (
        <ProposePromotionModal
          isOpen={isCreateOpen}
          onClose={() => onClose()}
          catalog={catalog}
          onSuccess={() => {
            setPage(1);
            onChanged();
          }}
        />
      )}
    </div>
  );
}
