import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowUpDown,
  CircleCheck, CircleX, RotateCcw, Undo2, Banknote, Calculator,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Copy,
  Download,
  Filter,
  Package,
  Search,
  ShoppingBag,
  ShoppingCart,
  Store,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { ReferralOrderItem as Order } from '../../services/analytics.service';
import { handleProductImageError } from '../../utils/image-fallback.utils';
import { kolOrderCommissionStatus as status } from '../../utils/kol-order-status';
import { toast } from '../../utils/toast';
import { KolReferralOrderDialog } from '../../components/affiliate/KolReferralOrderDialog';
import { authService } from '../../services/auth.service';
import { loadReportStores, mergeReportStores, amount, exportReport, isValidReportOrder, loadOrders, money, summarize, time } from './kol-report-data';
import './kol-overview.css';
import './kol-report.css';
import { walletService } from '../../services/wallet.service';

const tabs = [
  { id: 'orders', label: 'Đơn hàng', title: 'Báo cáo tiếp thị', Icon: ShoppingBag },
  { id: 'products', label: 'Sản phẩm', title: 'Báo cáo sản phẩm', Icon: Package },
  { id: 'stores', label: 'Cửa hàng', title: 'Báo cáo cửa hàng', Icon: Store },
] as const;
const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replaceAll('đ', 'd');
const stateIcons = {
  'Tạm tính': Calculator,
  'Chờ đối soát': Clock,
  'Đã đối soát': CircleCheck,
  'Đã chi trả': Banknote,
  'Đã thu hồi': RotateCcw,
  'Đã hủy': CircleX,
  'Đã hoàn trả': Undo2,
};
const statuses = Object.keys(stateIcons);
function OrderState({ label }: { label: keyof typeof stateIcons }) {
  const Icon = stateIcons[label];
  return <span data-state={label}><Icon size={16} aria-hidden />{label}</span>;
}
const empty: Order[] = [];
function Photo({ src, shop = false }: { src?: string; shop?: boolean }) {
  return src ? <img src={src} alt="" onError={handleProductImageError} /> : shop ? <Store /> : <Package />;
}

export default function KolMarketingReportsPage() {
  const [params, setParams] = useSearchParams();
  const tab = tabs.find((t) => t.id === params.get('tab')) ?? tabs[0];
  const products = tab.id === 'products';
  const orders = tab.id === 'orders',
    stores = tab.id === 'stores';
  const [days, setDays] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [sort, setSort] = useState<'fee' | 'orders' | 'count'>('fee');
  const [selected, setSelected] = useState<Order | null>(null);
  const [saving, setSaving] = useState(false);
  const viewerId = authService.getCurrentUser()?.id;
  const partners = useQuery({
    queryKey: ['kol-report-stores', viewerId],
    queryFn: loadReportStores,
    enabled: !!viewerId,
    refetchInterval: stores ? 5000 : 30000,
    refetchOnWindowFocus: 'always',
    retry: 1,
  });
  const refreshPartners = partners.refetch;
  useEffect(() => {
    if (!viewerId) return;
    const refresh = () => { void refreshPartners(); };
    window.addEventListener('scanms_cooperation_changed', refresh);
    if (stores) refresh();
    return () => window.removeEventListener('scanms_cooperation_changed', refresh);
  }, [viewerId, stores, refreshPartners]);
  const query = useQuery({
    queryKey: ['kol-marketing-report', viewerId, 'all'],
    queryFn: loadOrders,
    staleTime: 10000,
  });
  const wallet = useQuery({
    queryKey: ['kol-wallet', viewerId],
    queryFn: () => walletService.getMyWallet(true),
    enabled: orders && days === 0,
    staleTime: 10000,
  });
  const data = useMemo(() => summarize(query.data ?? empty, days), [query.data, days]);
  const pendingOrders = useMemo(() => data.orders.filter(o => status(o) === 'Chờ đối soát'), [data.orders]);
  const pending = days === 0 && wallet.data?.pendingBalance != null
    ? Number(wallet.data.pendingBalance)
    : pendingOrders.some(o => o.commissionStatus === 'PENDING' && o.settlementAmount == null)
      ? null : data.pending;
  const shop = params.get('store');
  const term = normalize(search.trim());
  const list = useMemo(() => data.orders.filter(
    (o) =>
      (!shop || (o.storeId || o.storeName) === shop) &&
      (filter === 'valid' ? isValidReportOrder(o) : !filter || status(o) === filter) &&
      normalize([o.orderCode, o.storeName, ...o.products.map((p) => p.title)].join(' ')).includes(term),
  ), [data.orders, shop, filter, term]);
  const reportStores = useMemo(() => mergeReportStores(data.stores, partners.data ?? []),
    [data.stores, partners.data]);
  const productStore = products && data.stores.some(s => s.id === shop) ? shop : null;
  const groups = useMemo(() => orders ? [] : (stores ? reportStores : data.products)
    .filter((g) => (!productStore || g.storeId === productStore) && normalize(g.name + ' ' + g.store).includes(term))
    .sort((a, b) => b[sort] - a[sort]), [orders, stores, reportStores, data.products, term, sort, productStore]);
  const total = orders ? list.length : groups.length;
  const limit = 10;
  const pages = Math.max(1, Math.ceil(total / limit));
  const current = Math.min(page, pages);
  const offset = (current - 1) * limit;
  const visibleOrders = useMemo(() => list.slice(offset, offset + limit), [list, offset]);
  useEffect(() => {
    if (!orders || current >= pages) return;
    const urls = new Set(list.slice(offset + limit, offset + 2 * limit).map(o => o.products[0]?.imageUrl));
    for (const url of urls) {
      if (!url) continue;
      const image = new Image();
      image.fetchPriority = 'low';
      image.src = url;
    }
  }, [orders, current, pages, list, offset]);
  const numbers = [...new Set([1, Math.max(2, current - 1), Math.max(3, current), current + 1, pages])]
    .filter((n) => n <= pages)
    .sort((a, b) => a - b);
  const shareTotal = useMemo(() => products ? groups.reduce((sum, g) => sum + g.fee, 0) : data.fee,
    [products, groups, data.fee]);
  const share = (fee: number) =>
    (shareTotal ? (fee * 100) / shareTotal : 0).toLocaleString('vi-VN', { minimumFractionDigits: products && fee > 0 ? 1 : 0, maximumFractionDigits: 1 }) + '%';
  const counts = [data.orders.length, data.products.length, reportStores.length];
  const cards: [string, string | number, typeof Store, string?][] = orders
    ? [
        ['Tổng đơn hàng', counts[0], ShoppingBag, counts[1] + ' sản phẩm · ' + counts[2] + ' cửa hàng'],
        ['Giá trị đơn hàng', money(data.value), Coins, 'Tổng giá trị các đơn'],
        ['Thù lao đã duyệt', money(data.available), Wallet, 'Theo đơn đã đối soát'],
        ['Chờ đối soát', pending == null ? '—' : money(pending), Clock,
          pendingOrders.some(o => o.status === 'RETURN_REQUESTED') ? 'Đang xử lý yêu cầu trả hàng' : 'Thời hạn 14 ngày'],
      ]
    : [
        stores ? ['Cửa hàng', counts[2], Store] : ['Sản phẩm', counts[1], Package],
        stores ? ['Sản phẩm', counts[1], Package] : ['Đã bán', data.sold, ShoppingCart],
        ['Đơn hợp lệ', data.valid, ShoppingBag],
        ['Tổng thù lao', money(data.fee), Coins],
      ];
  const headers = orders
    ? ['Mã đơn hàng', 'Sản phẩm', 'Giá trị đơn', 'Thù lao', 'Trạng thái thù lao']
    : stores
      ? ['Cửa hàng', 'Sản phẩm', 'Đơn hàng', 'Thù lao', 'Tỷ trọng thù lao']
      : ['Sản phẩm', 'Đã bán', 'Đơn hàng', 'Thù lao', 'Tỷ trọng thù lao'];
  function switchTab(id: string, store?: string, nextFilter = '') {
    setParams(store ? { tab: id, store } : { tab: id });
    setPage(1);
    setSearch('');
    setFilter(nextFilter);
    setSort('fee');
  }
  async function download() {
    setSaving(true);
    try {
      if (orders)
        await exportReport(
          tab.title,
          ['Mã đơn', 'Thời gian', 'Sản phẩm', 'Cửa hàng', ...headers.slice(2)],
          list.map((o) => [
            o.orderCode,
            time(o.createdAt),
            o.products.map((p) => p.title).join(', '),
            o.storeName,
            o.finalAmount,
            amount(o),
            status(o),
          ]),
        );
      else
        await exportReport(
          tab.title,
          stores ? headers : ['Sản phẩm', 'Cửa hàng', ...headers.slice(1)],
          groups.map((g) =>
            stores
              ? [g.name, g.count, g.orders, g.fee, share(g.fee)]
              : [g.name, g.store, g.count, g.orders, g.fee, share(g.fee)],
          ),
        );
    } catch {
      toast.error('Không thể xuất báo cáo. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  }
  return (
    <section id="kol-overview" className="report-view flex min-w-0 flex-col" aria-label={tab.title}>
      <header className="ko-panel">
        <div className="ko-tools">
          <h1>
            <TrendingUp size={21} />
            {tab.title}
          </h1>
          <label>
            <CalendarDays size={17} />
            <select
              aria-label="Thời gian"
              value={days}
              onChange={(e) => {
                setDays(+e.target.value);
                setPage(1);
              }}
            >
              <option value="0">Tất cả thời gian</option>
              {[7, 30, 90].map((d) => (
                <option key={d} value={d}>
                  {d} ngày gần nhất
                </option>
              ))}
            </select>
            <ChevronDown size={15} />
          </label>
          <button disabled={saving || !total} onClick={download}>
            <Download size={17} />
            {saving ? 'Đang xuất…' : 'Xuất báo cáo'}
          </button>
        </div>
        <nav aria-label="Loại báo cáo">
          {tabs.map(({ id, label, Icon }, i) => (
            <button key={id} aria-pressed={tab.id === id} onClick={() => switchTab(id)}>
              <Icon size={18} />
              {label}
              <small>{query.data ? counts[i] : '—'}</small>
            </button>
          ))}
        </nav>
      </header>
      <div className="ko-cards">
        {cards.map(([label, value, Icon, hint]) => (
          <article key={label}>
            <Icon />
            <span>{label}</span>
            {(label === 'Sản phẩm' || label === 'Đơn hợp lệ') && (
              <button
                type="button"
                className="report-card-action"
                aria-label={'Xem ' + label.toLowerCase()}
                onClick={() => {
                  if (label === 'Sản phẩm') switchTab('products');
                  else switchTab('orders', undefined, 'valid');
                  document.querySelector('#kol-overview .report-table')?.scrollIntoView({block: 'nearest'});
                }}
              />
            )}
            <strong>{query.data ? value : '—'}</strong>
            {hint && <div>{query.data ? hint : '—'}</div>}
          </article>
        ))}
      </div>
      <section className={'ko-panel report-table ' + tab.id}>
        <div className="report-tools">
          <label>
            <Search size={17} />
            <input
              type="search"
              aria-label="Tìm kiếm"
              placeholder={orders ? 'Tìm mã đơn, sản phẩm…' : stores ? 'Tìm cửa hàng…' : 'Tìm sản phẩm, cửa hàng…'}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </label>
          {products && (
            <label>
              <Store size={16} />
              <select aria-label="Cửa hàng" value={productStore ?? ''} onChange={e => {
                const next = new URLSearchParams(params);
                if (e.target.value) next.set('store', e.target.value);
                else next.delete('store');
                setParams(next, { replace: true });
                setPage(1);
              }}>
                <option value="">Tất cả cửa hàng</option>
                {data.stores.map(store => <option key={store.id} value={store.id}>{store.name}</option>)}
              </select>
              <ChevronDown size={16} />
            </label>
          )}
          {orders && shop && (
            <button onClick={() => switchTab('orders')}>
              {reportStores.find((s) => s.id === shop)?.name || 'Cửa hàng'} ×
            </button>
          )}
          {orders ? (
            <label>
              <Filter size={16} />
              <select
                aria-label="Trạng thái thù lao"
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">Tất cả trạng thái</option>
                <option value="valid">Đơn hợp lệ ({data.valid})</option>
                {statuses.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          ) : (
            <label>
              <ArrowUpDown size={16} />
              <select
                aria-label="Sắp xếp"
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value as typeof sort);
                  setPage(1);
                }}
              >
                <option value="fee">Thù lao cao nhất</option>
                <option value="orders">Nhiều đơn nhất</option>
                <option value="count">{stores ? 'Nhiều sản phẩm nhất' : 'Bán nhiều nhất'}</option>
              </select>
              {products && <ChevronDown size={16} />}
            </label>
          )}
        </div>
        {stores && partners.isError && <button onClick={() => void refreshPartners()}>
          Chưa cập nhật được cửa hàng hợp tác. Thử lại
        </button>}
        <div className="report-scroll">
          <table>
            <thead>
              <tr>
                {headers.map((h, index) => {
                  const sorted = products && index === {count: 1, orders: 2, fee: 3}[sort];
                  return <th key={h} aria-sort={sorted ? 'descending' : undefined}>{h}{sorted && ' ↓'}</th>;
                })}
              </tr>
            </thead>
            <tbody>
              {orders
                ? visibleOrders.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <div className="report-inline">
                          <button onClick={() => setSelected({...o,commissionAmount:amount(o)})}>{o.orderCode}</button>
                          <button
                            aria-label={'Sao chép ' + o.orderCode}
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(o.orderCode);
                                toast.success('Đã sao chép mã đơn.');
                              } catch {
                                toast.error('Không thể sao chép mã đơn.');
                              }
                            }}
                          >
                            <Copy size={16} />
                          </button>
                        </div>
                        <time>{time(o.createdAt)}</time>
                      </td>
                      <td>
                        <div className="report-inline">
                          <Photo src={o.products[0]?.imageUrl} />
                          <div>
                            <b title={o.products.map(p => p.title).join(", ")}>
                              {o.products[0]?.title || 'Sản phẩm tiếp thị'}
                              {o.products.length > 1 ? ' (+' + (o.products.length - 1) + ')' : ''}
                            </b>
                            <small title={o.storeName}>{o.storeName}</small>
                          </div>
                        </div>
                      </td>
                      <td>{money(o.finalAmount)}</td>
                      <td className="report-fee" data-state={status(o)}>
                        {status(o) === 'Đã hủy' ? '—' : (amount(o) > 0 ? '+' : '') + money(amount(o))}
                      </td>
                      <td>
                        <OrderState label={status(o)} />
                      </td>
                    </tr>
                  ))
                : groups.slice(offset, offset + limit).map((g) => (
                    <tr key={g.id}>
                      <td>
                        <div className="report-inline">
                          <Photo src={g.image} shop={stores} />
                          {stores ? (
                            <button onClick={() => switchTab('orders', g.id)}>{g.name}</button>
                          ) : (
                            <div><b title={g.name}>{g.name}</b><small title={g.store}>{g.store}</small></div>
                          )}
                        </div>
                      </td>
                      <td>{g.count}</td>
                      <td>{g.orders}</td>
                      <td className="report-fee">{money(g.fee)}</td>
                      <td>
                        <div className="report-inline">
                          {stores && share(g.fee)}
                          <progress aria-label={'Tỷ trọng thù lao ' + g.name} max={shareTotal || 1} value={g.fee} />
                          {products && <span>{share(g.fee)}</span>}
                        </div>
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
        {!total && (
          <div className="report-empty" role="status">
            {query.isPending || (stores && partners.isLoading) ? (
              'Đang tải báo cáo…'
            ) : query.isError ? (
              <button onClick={() => query.refetch()}>Chưa tải được báo cáo. Thử lại</button>
            ) : (
              'Không có dữ liệu phù hợp.'
            )}
          </div>
        )}
        {pages > 1 && (
          <footer>
            {!orders && <span>
              {offset + 1}–{Math.min(total, offset + limit)} trong {total} {tab.label.toLowerCase()}
            </span>}
            <button disabled={current === 1} onClick={() => setPage(current - 1)}>
              <ChevronLeft size={14} />
              Trước
            </button>
            {numbers.map((n, i) => (
              <div key={n}>
                {i > 0 && n > numbers[i - 1] + 1 && '…'}
                <button aria-label={`Trang ${n}`} aria-current={current === n ? 'page' : undefined} onClick={() => setPage(n)}>
                  {n}
                </button>
              </div>
            ))}
            <button disabled={current === pages} onClick={() => setPage(current + 1)}>
              Sau
              <ChevronRight size={14} />
            </button>
          </footer>
        )}
      </section>
      {selected && <KolReferralOrderDialog order={selected} onClose={() => setSelected(null)} />}
    </section>
  );
}
