import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { DashboardMetric } from './DashboardMetric';
import { CircleCheck, CirclePause, CircleX, Clock3, Coins, Link2, MousePointerClick, Package, ShoppingBag, ShoppingCart, Target, Users, BarChart3, ChevronDown, ChevronLeft, ChevronRight, Copy, Search } from 'lucide-react';
import { analyticsService } from '@/services/analytics.service';
import { linkShareWarning, referralLinksService, type ReferralLinkItem } from '@/services/referral-links.service';
import { createPortal } from 'react-dom';
import { useClickRefresh } from './useClickRefresh';
import { toast } from '@/utils/toast';
import { getSafeProductImageUrl, handleProductImageError } from '@/utils/marketplace.utils';
import { ReferralAnalyticsDialog, getChannelLabel } from './ReferralAnalyticsDialog';
import './kol-ranking.css';


const productSorts = {
  commissionEarned: 'Thù lao cao nhất', unitsSold: 'Bán nhiều nhất', ordersCount: 'Nhiều đơn nhất',
};
const linkSorts = {
  createdAt: 'Mới nhất', totalClicks: 'Nhiều lượt nhấp', uniqueClicks: 'Nhiều nhấp duy nhất', totalOrders: 'Nhiều đơn nhất',
};
const format = (value: number) => Number(value).toLocaleString('vi-VN', {maximumFractionDigits: 2});

function LinkStatus({link}: {link: ReferralLinkItem}) {
  const warning = linkShareWarning(link);
  const label = link.destinationLabel || (link.destinationWarning ? 'Không thể chia sẻ'
    : !warning ? 'Hoạt động'
    : link.status === 'BLOCKED' ? 'Bị khóa'
    : link.status === 'PAUSED' ? 'Tạm ngừng'
    : link.status === 'EXPIRED' || (link.expiresAt && Date.parse(link.expiresAt) <= Date.now()) ? 'Hết hạn'
    : 'Chưa xác định');
  const danger = label.startsWith('Đã xóa') || label === 'Bị khóa';
  const Icon = !warning ? CircleCheck : danger ? CircleX : label === 'Hết hạn' ? Clock3 : CirclePause;
  return <span className="kr-link-status" data-tone={!warning ? 'active' : danger ? 'danger' : 'warning'} title={warning || undefined}>
    <Icon size={16} aria-hidden/>{label}
  </span>;
}

async function copy(link: ReferralLinkItem) {
  const warning = linkShareWarning(link);
  if (warning) return toast.warning(warning);
  try {
    await navigator.clipboard.writeText(link.shortUrl);
    toast.success('Đã sao chép liên kết tiếp thị.');
  } catch {
    toast.error('Không thể sao chép. Hãy kiểm tra quyền truy cập bộ nhớ tạm.');
  }
}

function Identity({ title, detail, image }: {title: string; detail: string; image?: string | null}) {
  return <div className="kr-id">
    <img alt="" src={getSafeProductImageUrl(image, title)} onError={handleProductImageError}/>
    <div><strong title={title}>{title}</strong><small>{detail}</small></div>
  </div>;
}

export function Ranking({ tab, days }: {days:number | undefined; tab: 'links' | 'products'}) {
  const products = tab === 'products';
  const size = 10;
  const origin = useRef<string | null>(null);
  const [page, setPage] = useState(1);
  // One API batch covers ten visible pages, including the last partial page.
  const batchSize = 100;
  const batch = Math.floor((page - 1) * size / batchSize) + 1;
  const offset = ((page - 1) * size) % batchSize;
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState(products ? 'commissionEarned' : 'createdAt');
  const [selected, setSelected] = useState<ReferralLinkItem | null>(null);
  useEffect(() => {
    if (input.trim() === search) return;
    const timer = setTimeout(() => { setSearch(input.trim()); setPage(1); }, 250);
    return () => clearTimeout(timer);
  }, [input, search]);

  const query = useQuery({
    queryKey: ['kol-ranking', tab, days, batchSize, batch, search, sort],
    refetchOnMount: 'always',
    refetchOnWindowFocus: products ? 'always' : false,
    refetchInterval: selected ? false : products ? 5000 : 10000,
    staleTime: 60_000,
    retry: (attempt, error) => attempt < 1 && (error as {status?:number}).status !== 400,
    queryFn: async () => {
      if (products) {
        const result = await analyticsService.getCollaboratorTopProducts(batchSize, true, batch, sort as keyof typeof productSorts, days);
        return { total: result.totalProducts, productStats:result.summary, products: result.items, max: result.maxCommission };
      }
      const result = await referralLinksService.getMyLinks({days, limit: batchSize, page: batch, search: search || undefined, sortBy: sort, sortOrder: 'desc'});
      return { total: Number(result.meta.total), linkStats:result.summary, links: result.data };
    },
  });
  // Older servers omit availability. Never hold back click totals for this lookup.
  const catalog = useQuery({
    queryKey: ['kol-link-availability', batch, search],
    enabled: !products && !!query.data?.links?.some(link => !link.status),
    staleTime: 15000,
    refetchInterval: 15000,
    queryFn: async () => (await referralLinksService.getMyLinks({
      limit: batchSize, page: batch, search: search || undefined, sortBy: 'createdAt', sortOrder: 'desc',
    })).data,
  });
  useClickRefresh(!products, query.refetch);
  const data = query.data;
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / size));
  useEffect(() => {
    if (data && page > pages) setPage(pages);
  }, [data, page, pages]);
  useLayoutEffect(() => {
    if (!selected && origin.current) {
      document.getElementById(origin.current)?.focus({preventScroll:true});
      origin.current = null;
    }
  }, [selected]);
  const first = Math.max(1, Math.min(page - 2, pages - 4));
  const headers = products ? ['Hạng','Sản phẩm','Đã bán','Đơn hàng','Thù lao']
    : ['Liên kết','Trạng thái','Lượt nhấp','Lượt nhấp duy nhất','Đơn hàng','Chuyển đổi','Thao tác'];
  const title = products ? ({commissionEarned:'Xếp hạng theo thù lao',unitsSold:'Xếp hạng theo số lượng bán',ordersCount:'Xếp hạng theo đơn hàng'}[sort])
    : sort === 'createdAt' ? 'Liên kết gần đây' : 'Hiệu quả liên kết';

  const stats = data?.linkStats;
  const product = data?.productStats;
  const count = (value?:number) => value == null ? '—' : format(value);
  const conversion = stats?.validClicks ? format(stats.totalOrders * 100 / stats.validClicks) + '%' : '—';
  return <>
    <div className="ko-cards" aria-label={products ? 'Thống kê sản phẩm' : 'Thống kê liên kết'}>
      {products ? <>
        <DashboardMetric label="Sản phẩm" icon={Package} value={count(data?.total)} note="Có phát sinh đơn"/>
        <DashboardMetric label="Đã bán" icon={ShoppingCart} value={count(product?.unitsSold)} note="Tổng số lượng"/>
        <DashboardMetric label="Đơn hàng" icon={ShoppingBag} value={count(product?.ordersCount)} note="Đơn tiếp thị"/>
        <DashboardMetric label="Tổng thù lao" icon={Coins} value={product ? count(product.commissionEarned)+' ₫' : '—'} note="Thù lao ghi nhận"/>
      </> : <>
        <DashboardMetric label="Tổng liên kết" icon={Link2} value={count(data?.total)} note={search?'Khớp tìm kiếm':'Liên kết tiếp thị'}/>
        <DashboardMetric label="Tổng lượt nhấp" icon={MousePointerClick} value={count(stats?.totalClicks)} note={count(stats?.validClicks)+' lượt hợp lệ'}/>
        <DashboardMetric label="Nhấp duy nhất" icon={Users} value={count(stats?.uniqueClicks)} note="Tính theo từng liên kết"/>
        <DashboardMetric label="Tỷ lệ chuyển đổi" icon={Target} value={conversion} note={stats?.validClicks === 0 ? 'Chưa có lượt nhấp hợp lệ' : count(stats?.totalOrders)+' đơn phát sinh'}/>
      </>}
    </div>
    <section className="ko-panel kr"  aria-busy={query.isFetching}>
    <header>
      <div><h2>{title}</h2><span>{days === undefined ? 'Tất cả thời gian' : `${days} ngày gần nhất`}</span></div>
      {!products && <label><Search size={16}/><input type="search" value={input} onChange={e => setInput(e.target.value)}
        aria-label="Tìm tên hoặc mã liên kết" placeholder="Tìm tên hoặc mã liên kết"/></label>}
      <label><select value={sort} aria-label="Sắp xếp" onChange={e => { setPage(1); setSort(e.target.value); }}>
        {Object.entries(products ? productSorts : linkSorts).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
      </select><ChevronDown size={16}/></label>
    </header>
    <div className="kr-scroll">
      <table className={'kr-' + tab}>
        <thead><tr>{headers.map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
        <tbody>
          {data?.products?.slice(offset,offset+size).map((item,index) => {
            const rank = (page - 1) * size + index + 1;
            return <tr key={item.productId}>
              <td><span className="kr-rank" data-rank={rank}>{rank}</span></td>
              <td><Identity title={item.productTitle} detail={item.storeName} image={item.productImage}/></td>
              <td>{format(item.unitsSold)}</td><td>{format(item.ordersCount)}</td>
              <td><strong>{format(item.commissionEarned)} ₫</strong>
                <div className="kr-bar"><div style={{width: (data.max ? item.commissionEarned * 100 / data.max : 0) + '%'}}/></div>
              </td>
            </tr>;
          })}
          {data?.links?.slice(offset,offset+size).map(row => {
            const current = catalog.data?.find(item => item.id === row.id);
            const link = current && !row.status ? {...current, ...row, status: current.status} : row;
            const warning = linkShareWarning(link);
            return <tr key={link.id}>
            <td><Identity title={link.label?.replaceAll('_',' ') || link.product?.title || link.shortCode} image={link.product?.imageUrl} detail={link.shortCode}/></td>
            <td><LinkStatus link={link}/></td>
            <td>{format(link.totalClicks)}</td><td>{format(link.uniqueClicks)}</td><td>{format(link.totalOrders)}</td>
            <td title="Đơn hàng / lượt nhấp hợp lệ">{link.validClicks ? format(link.totalOrders * 100 / link.validClicks) + '%' : '—'}</td>
            <td><div className="kr-actions">
              <button title={warning || 'Sao chép liên kết'} aria-label={'Sao chép ' + link.shortCode} disabled={!!warning} onClick={() => void copy(link)}><Copy size={17}/></button>
              <button title="Xem phân tích" aria-label={'Phân tích ' + link.shortCode} id={'kr-link-' + link.id} onClick={e => { origin.current = e.currentTarget.id; setSelected(link); }}><BarChart3 size={18}/></button>
            </div></td>
          </tr>;})}
        </tbody>
      </table>
    </div>
    {!data?.total && <div className="kr-message" role="status">{query.isPending ? 'Đang tải…' : query.isError
      ? <button onClick={() => void query.refetch()}>Chưa tải được dữ liệu. Thử lại</button>
      : products ? 'Chưa có sản phẩm phát sinh đơn hàng trong thời gian này.'
      : search ? 'Không tìm thấy liên kết phù hợp.' : 'Chưa có dữ liệu.'}</div>}
    {pages > 1 && <footer aria-label="Phân trang">
      <button disabled={page === 1} onClick={() => setPage(page - 1)}><ChevronLeft size={15}/>Trước</button>
      {Array.from({length: Math.min(5,pages)}, (_,i) => first + i).map(n =>
        <button key={n} aria-current={page === n ? 'page' : undefined} onClick={() => setPage(n)}>{n}</button>)}
      <button disabled={page === pages} onClick={() => setPage(page + 1)}>Sau<ChevronRight size={15}/></button>
    </footer>}

  </section>
  {selected && createPortal(
    <ReferralAnalyticsDialog link={selected} channelLabel={getChannelLabel(selected.channel)}
      onClose={() => setSelected(null)} />,
    document.body
  )}
  </>;
}
