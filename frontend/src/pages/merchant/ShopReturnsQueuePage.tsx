import { useQuery } from '@tanstack/react-query';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Clock3, Eye, Files, Image as ImageIcon, PackageSearch, Search, X } from 'lucide-react';
import { Select } from '../../components/ui/Select';
import { returnService, type ReturnStatus } from '../../services/return.service';
import { returnReasonLabel, returnStatusLabel } from '../../utils/return-status.utils';
import { caseProducts } from '../../components/returns/ReturnCaseProducts';
import { handleProductImageError } from '../../utils/image-fallback.utils';

const filters: Array<{ label: string; status?: ReturnStatus }> = [
  { label: 'Tất cả' },
  { label: 'Chờ Shop', status: 'REQUESTED' },
  { label: 'Đang kiểm tra', status: 'INSPECTING' },
  { label: 'Khiếu nại', status: 'DISPUTED' },
  { label: 'Chờ hoàn tiền', status: 'REFUND_PENDING' },
  ...(['SHOP_APPROVED','PICKUP_BOOKED','SHOP_REJECTED','EXPIRED','RETURN_SHIPPED','RETURN_RECEIVED','INSPECTION_REJECTED','REFUND_PROCESSING','REFUND_FAILED','EXCHANGE_PENDING','EXCHANGE_SHIPPED','AWAITING_CUSTOMER_CONFIRMATION','COMPLETED','REFUNDED','CLOSED'] as ReturnStatus[]).map(status=>({label:returnStatusLabel(status),status})),
];
const normalizeSearch = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLocaleLowerCase('vi-VN');

export default function ShopReturnsQueuePage() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const query = (params.get('q') || '').trim().slice(0,100);
  const [search, setSearch] = useState(query);
  useEffect(() => { setSearch(query); }, [query]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const value = search.trim().slice(0,100);
      if (value === query) return;
      setParams(previous => { const next = new URLSearchParams(previous); if(value) next.set('q',value); else next.delete('q'); next.delete('page'); return next; },{replace:true});
    },300);
    return () => window.clearTimeout(timer);
  },[search,query,setParams]);
  const status = filters.find(item => item.status === params.get('status'))?.status;
  const requestedPage = Number(params.get('page'));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const detailState = { shopReturnFrom: { pathname: location.pathname, search: location.search } };
  const updateQueue = (nextStatus: ReturnStatus | undefined, nextPage: number) => {
    const next = new URLSearchParams(params);
    if (nextStatus) next.set('status', nextStatus);
    else next.delete('status');
    if (nextPage > 1) next.set('page', String(nextPage));
    else next.delete('page');
    setParams(next, { replace: true });
  };
  const queue = useQuery({
    queryKey: ['shop-returns', 'queue', page, status, query],
    queryFn: async () => {
      if (!query) return returnService.getShopQueue(page,status);
      // Search every page, never just the twenty visible records.
      const first = await returnService.getShopQueue(1,status);
      const items = [...first.items];
      const pageCount = Math.ceil(first.total / 20);
      for(let start=2;start<=pageCount;start+=3) {
        const results = await Promise.all(Array.from({length:Math.min(3,pageCount-start+1)},(_,index)=>returnService.getShopQueue(start+index,status)));
        for(const result of results) items.push(...result.items);
      }
      const needle = normalizeSearch(query);
      const matches = items.filter(item=>normalizeSearch([
        item.id,item.order.externalOrderSn,item.order.customerName,
        ...caseProducts(item).flatMap(product=>[product.title,product.variantName || '']),
      ].filter(Boolean).join(' ')).includes(needle));
      return {...first,total:matches.length,page,items:matches.slice((page-1)*20,page*20)};
    },
    refetchInterval: 30_000,
  });
  const targetId = params.get('returnId');
  const total = queue.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / 20));
  const counts = queue.data?.statusCounts;
  const count = (value: ReturnStatus) => counts?.[value] ?? 0;
  const allCount = counts ? Object.values(counts).reduce((sum, value) => sum + (value ?? 0), 0) : undefined;
  const completed = count('COMPLETED') + count('REFUNDED');
  const processing = (allCount ?? 0) - count('REQUESTED') - completed
    - count('SHOP_REJECTED') - count('INSPECTION_REJECTED') - count('EXPIRED') - count('CLOSED');
  const statistics = [
    { label: 'Tổng yêu cầu', value: allCount, icon: Files },
    { label: 'Chờ Shop', value: counts ? count('REQUESTED') : undefined, icon: Clock3 },
    { label: 'Đang xử lý', value: counts ? processing : undefined, icon: PackageSearch },
    { label: 'Đã hoàn tất', value: counts ? completed : undefined, icon: CheckCircle2 },
  ];

  return <main className="shop-returns-queue" aria-label="Hồ sơ đổi trả của Shop">
    <div className="shop-returns-content">
      <section className="shop-returns-statistics" aria-label="Thống kê hồ sơ đổi trả">
        {statistics.map(({ label, value, icon: Icon }) => <article key={label}>
          <div><h2>{label}</h2><span><Icon size={18} aria-hidden="true" /></span></div>
          <strong>{value == null ? '—' : value.toLocaleString('vi-VN')}</strong>
        </article>)}
      </section>
      {targetId && <Link to={`/merchant/returns/${encodeURIComponent(targetId)}`} state={detailState}
        className="block rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] p-3 text-sm font-semibold text-[#795A2D]">
        Mở hồ sơ từ thông báo →
      </Link>}
      <div className="shop-returns-toolbar shop-returns-search-toolbar">
        <label className="shop-returns-search"><Search size={16} aria-hidden="true"/><span className="sr-only">Tìm hồ sơ đổi trả</span><input type="search" maxLength={100} value={search} onChange={event=>setSearch(event.target.value)} placeholder="Tìm mã đơn, sản phẩm hoặc khách hàng…"/>{search && <button type="button" aria-label="Xóa tìm kiếm hồ sơ" onClick={()=>setSearch('')}><X size={14}/></button>}</label>
        <Select value={status || 'ALL'} aria-label="Lọc trạng thái hồ sơ đổi trả" searchable={false} portal onChange={event=>updateQueue(event.target.value==='ALL'?undefined:event.target.value as ReturnStatus,1)} options={filters.map(item=>({value:item.status || 'ALL',label:item.status?item.label:'Tất cả trạng thái'}))}/>
      </div>
      {queue.isLoading && <p role="status" className="rounded-2xl border border-[#EAE4D7] bg-white p-5 text-sm">Đang tải hồ sơ…</p>}
      {queue.error && <div role="alert" className="rounded-2xl border border-[#F4B7B7] bg-white p-5 text-sm text-[#DC2626]">
        Không tải được hồ sơ đổi trả. Kiểm tra kết nối rồi thử lại.
        <button type="button" onClick={() => void queue.refetch()} className="ml-2 min-h-11 font-bold underline">Thử lại</button>
      </div>}
      {!queue.isLoading && !queue.error && queue.data?.items.length === 0 &&
        <p className="rounded-2xl border border-[#EAE4D7] bg-white p-5 text-sm text-[#7D715E]">{query ? 'Không tìm thấy hồ sơ phù hợp với từ khóa và trạng thái đã chọn.' : 'Chưa có hồ sơ ở trạng thái này.'}</p>}
      {!queue.isLoading && !queue.error && Boolean(queue.data?.items.length) && <section className="shop-returns-list" aria-label="Danh sách hồ sơ đổi trả">
        <div className="shop-returns-columns" aria-hidden="true"><span>Đơn hàng / Sản phẩm</span><span>Yêu cầu</span><span>Trạng thái</span><span>Thao tác</span></div>
        {queue.data?.items.map(item => {
          const products = caseProducts(item);
          const first = products[0];
          const quantity = products.reduce((sum, product) => sum + product.quantity, 0);
          const awaiting = item.status === 'REQUESTED';
          return <article key={item.id} className="shop-returns-row" aria-label={`Hồ sơ ${item.order.externalOrderSn}`}>
            <div className="shop-returns-order"><span className="shop-returns-image">{first?.imageUrl ? <img src={first.imageUrl} alt={first.title} onError={handleProductImageError} /> : <ImageIcon size={20} aria-label="Chưa có ảnh sản phẩm" />}</span><div>
              <Link to={`/merchant/returns/${item.id}`} state={detailState} className="shop-returns-order-code">{item.order.externalOrderSn}</Link>
              <p className="shop-returns-product" title={products.map(product => `${product.title} × ${product.quantity}`).join('; ')}>{first?.title || 'Sản phẩm trong hồ sơ'}{products.length > 1 ? ` +${products.length - 1}` : ''}<span>{quantity > 0 ? ` · SL: ${quantity}` : ''}</span></p>
              {first?.variantName && <p className="shop-returns-variant">{first.variantName}</p>}
              <time dateTime={item.submittedAt}>{new Date(item.submittedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })}</time>
            </div></div>
            <div className="shop-returns-request"><p>{returnReasonLabel(item.reason)}</p><span>{item.preferredResolution === 'EXCHANGE' ? 'Đổi sản phẩm' : item.preferredResolution === 'REFUND' ? 'Trả hàng / Hoàn tiền' : 'Chưa ghi nhận phương án'}</span></div>
            <div className="shop-returns-status-cell"><span className="shop-returns-status" data-pending={awaiting}>{returnStatusLabel(item.status)}</span></div>
            <div className="shop-returns-action-cell"><Link to={`/merchant/returns/${item.id}`} state={detailState}
              title={awaiting ? 'Xử lý yêu cầu' : 'Xem hồ sơ'}
              aria-label={`${awaiting ? 'Xử lý yêu cầu' : 'Xem hồ sơ'} · ${item.order.externalOrderSn}`}
              className={`shop-returns-open${awaiting ? ' shop-returns-open-primary' : ''}`}><Eye size={17} aria-hidden="true" /></Link></div>
          </article>;
        })}
      </section>}
      {!queue.error && total > 20 && <nav aria-label="Phân trang hồ sơ đổi trả" className="flex flex-wrap items-center justify-center gap-3">
        <button type="button" disabled={page <= 1} onClick={() => updateQueue(status, page - 1)} className="min-h-11 rounded-xl border border-[#EAE4D7] bg-white px-4 disabled:opacity-50">Trang trước</button>
        <span className="text-sm text-[#7D715E]">Trang {page}/{pages} · {total} hồ sơ</span>
        <button type="button" disabled={page >= pages} onClick={() => updateQueue(status, page + 1)} className="min-h-11 rounded-xl border border-[#EAE4D7] bg-white px-4 disabled:opacity-50">Trang sau</button>
      </nav>}
    </div>
  </main>;
}
import { useEffect, useState } from 'react';
