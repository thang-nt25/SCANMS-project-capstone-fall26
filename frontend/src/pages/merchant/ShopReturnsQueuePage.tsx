import { useEffect, useState } from 'react';
import { BookOpen, Download, PackageOpen, ChevronLeft, ChevronRight, RefreshCw, AlertCircle } from 'lucide-react';
import { FinancePeriod, periodRange, presets, type Period } from '../../components/wallet/FinancePeriod';
import { Modal } from '../../components/ui/Modal';
import './shop-returns-queue.css';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Clock3, Eye, Files, Image as ImageIcon, PackageSearch, Search, X } from 'lucide-react';
import { Select } from '../../components/ui/Select';
import { returnService, type ReturnStatus } from '../../services/return.service';
import { returnReasonLabel, returnStatusLabel } from '../../utils/return-status.utils';
import { caseProducts } from '../../components/returns/ReturnCaseProducts';
import { handleProductImageError } from '../../utils/image-fallback.utils';

const PAGE_SIZE = 10;
const API_PAGE_SIZE = 20;
const shortStatus: Partial<Record<ReturnStatus,string>> = {
  REQUESTED:'Chờ phản hồi', PICKUP_BOOKED:'Đã hẹn lấy hàng', SHOP_APPROVED:'Chờ khách gửi trả',
  RETURN_SHIPPED:'Đã lấy hàng trả', RETURN_RECEIVED:'Đã nhận hàng trả',
  INSPECTING:'Đang kiểm tra', INSPECTION_REJECTED:'Từ chối sau kiểm tra',
  REFUND_PENDING:'Chờ hoàn tiền', REFUND_PROCESSING:'Đang hoàn tiền',
  EXCHANGE_PENDING:'Chuẩn bị hàng đổi', EXCHANGE_SHIPPED:'Có vận đơn đổi',
  AWAITING_CUSTOMER_CONFIRMATION:'Chờ khách xác nhận',
};
const filters: Array<{ label: string; status?: ReturnStatus }> = [
  { label: 'Tất cả' },
  { label: 'Chờ cửa hàng', status: 'REQUESTED' },
  { label: 'Đang kiểm tra', status: 'INSPECTING' },
  { label: 'Khiếu nại', status: 'DISPUTED' },
  { label: 'Chờ hoàn tiền', status: 'REFUND_PENDING' },
  ...(['SHOP_APPROVED','PICKUP_BOOKED','SHOP_REJECTED','EXPIRED','RETURN_SHIPPED','RETURN_RECEIVED','INSPECTION_REJECTED','REFUND_PROCESSING','REFUND_FAILED','EXCHANGE_PENDING','EXCHANGE_SHIPPED','AWAITING_CUSTOMER_CONFIRMATION','COMPLETED','REFUNDED','CLOSED'] as ReturnStatus[]).map(status=>({label:returnStatusLabel(status),status})),
];
const normalizeSearch = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLocaleLowerCase('vi-VN');

export default function ShopReturnsQueuePage() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const [showPolicy, setShowPolicy] = useState(false);
  const preset = params.get('period');
  const from = params.get('from');
  const to = params.get('to');
  const period: Period = from && to && /^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to) && from <= to
    ? { from, to }
    : preset && Object.prototype.hasOwnProperty.call(presets, preset) ? preset as keyof typeof presets : 'all';
  const range = periodRange(period);
  const changePeriod = (value: Period) => {
    const next = new URLSearchParams(params);
    for (const key of ['page','period','from','to']) next.delete(key);
    if (typeof value === 'string') {
      if (value !== 'all') next.set('period', value);
    } else {
      next.set('from', value.from);
      next.set('to', value.to);
    }
    setParams(next, { replace: true });
  };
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
  const loadMatches = async () => {
      // Search every page, never just the twenty visible records.
      const first = await returnService.getShopQueue(1,status);
      const items = [...first.items];
      const pageCount = Math.ceil(first.total / API_PAGE_SIZE);
      for(let start=2;start<=pageCount;start+=3) {
        const results = await Promise.all(Array.from({length:Math.min(3,pageCount-start+1)},(_,index)=>returnService.getShopQueue(start+index,status)));
        for(const result of results) items.push(...result.items);
      }
      const needle = normalizeSearch(query);
      const startTime = range.from ? Date.parse(range.from + 'T00:00:00+07:00') : -Infinity;
      const endTime = range.to ? Date.parse(range.to + 'T00:00:00+07:00') + 86400000 : Infinity;
      const matches = items.filter(item=>{
        const submitted = Date.parse(item.submittedAt);
        if (submitted < startTime || submitted >= endTime) return false;
        return !needle || normalizeSearch([
        item.id,item.order.externalOrderSn,item.order.customerName,
        ...caseProducts(item).flatMap(product=>[product.title,product.variantName || '']),
        ].filter(Boolean).join(' ')).includes(needle);
      });
      return {...first,total:matches.length,items:matches};
  };
  const offset = (page - 1) * PAGE_SIZE;
  const apiPage = query || range.from || range.to ? null : Math.floor(offset / API_PAGE_SIZE) + 1;
  const queue = useQuery({
    queryKey: ['shop-returns', 'queue', apiPage, status, query, range],
    queryFn: () => apiPage === null ? loadMatches() : returnService.getShopQueue(apiPage,status),
    select: result => {
      const start = apiPage === null ? offset : offset % API_PAGE_SIZE;
      return {...result,page,items:result.items.slice(start,start+PAGE_SIZE)};
    },
    refetchInterval: 30_000,
  });
  const targetId = params.get('returnId');
  const total = queue.data?.total ?? 0;
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  async function exportCases() {
    setExporting(true);
    setExportError('');
    try {
      const [{ Workbook }, { items }] = await Promise.all([import('exceljs'), loadMatches()]);
      if (!items.length) {
        setExportError('Không còn hồ sơ phù hợp với bộ lọc.');
        return;
      }
      const book = new Workbook();
      const sheet = book.addWorksheet('Hồ sơ đổi trả', { views: [{state:'frozen', ySplit:1}] });
      sheet.columns = ['Mã hồ sơ','Mã đơn','Ngày gửi (giờ Việt Nam)','Khách hàng','Sản phẩm','Yêu cầu','Lý do','Trạng thái']
        .map((header,i)=>({header,width:[40,24,26,26,55,24,32,30][i]}));
      sheet.getRow(1).font = {bold:true};
      sheet.autoFilter = 'A1:H1';
      for (const item of items) {
        const products = caseProducts(item).map(p=>[p.title,p.variantName,`× ${p.quantity}`].filter(Boolean).join(' '));
        const row = sheet.addRow([item.id,item.order.externalOrderSn,
          new Date(item.submittedAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}),
          item.order.customerName,products.join('\n'),
          item.preferredResolution === 'EXCHANGE' ? 'Đổi sản phẩm' : item.preferredResolution === 'REFUND' ? 'Trả hàng / Hoàn tiền' : 'Chưa ghi nhận phương án',
          returnReasonLabel(item.reason),returnStatusLabel(item.status)]);
        row.alignment = {vertical:'middle',wrapText:true};
      }
      const buffer = await book.xlsx.writeBuffer();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
      link.download = 'SCANMS_HoSoDoiTra.xlsx';
      link.click();
      window.setTimeout(()=>URL.revokeObjectURL(link.href), 10000);
    } catch {
      setExportError('Không thể xuất hồ sơ. Vui lòng thử lại.');
    } finally {
      setExporting(false);
    }
  }
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  useEffect(() => {
    if (!queue.isSuccess || page <= pages) return;
    const next = new URLSearchParams(params);
    if (pages === 1) next.delete('page');
    else next.set('page', String(pages));
    setParams(next, {replace:true});
  }, [queue.isSuccess, page, pages, params, setParams]);
  const counts = queue.data?.statusCounts;
  const count = (value: ReturnStatus) => counts?.[value] ?? 0;
  const allCount = counts ? Object.values(counts).reduce((sum, value) => sum + (value ?? 0), 0) : undefined;
  const completed = count('COMPLETED') + count('REFUNDED');
  const closedOrRejected = count('SHOP_REJECTED') + count('INSPECTION_REJECTED') + count('EXPIRED') + count('CLOSED');
  const processing = Math.max(0, (allCount ?? 0) - count('REQUESTED') - completed - closedOrRejected);
  const statistics = [
    { label: 'Tổng yêu cầu', value: allCount, icon: Files },
    { label: 'Chờ cửa hàng', value: counts ? count('REQUESTED') : undefined, icon: Clock3 },
    { label: 'Đang xử lý', value: counts ? processing : undefined, icon: PackageSearch },
    { label: 'Đã hoàn tất', value: counts ? completed : undefined, icon: CheckCircle2 },
    ...(closedOrRejected > 0 ? [{ label: 'Từ chối / Đóng', value: closedOrRejected, icon: X }] : []),
  ];

  return <section className="shop-returns-queue" aria-label="Hồ sơ đổi trả của cửa hàng">
    <div className="shop-returns-content">
      <header className="merchant-report-head flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#EAE4D7] bg-white px-4 py-3">
        <h1 className="flex items-center gap-2 text-xl font-bold"><PackageOpen className="text-[#B88E4F]" size={22}/>Hồ sơ đổi trả</h1>
        <div className="flex flex-wrap gap-2 text-sm font-semibold">
          <button type="button" className="flex h-10 items-center justify-center gap-2 rounded-none border border-[#EEDFC6] px-3 hover:bg-[#FBF5EB]" onClick={()=>setShowPolicy(true)}>
            <BookOpen size={16}/>Quy định đổi trả
          </button>
          <button type="button" disabled={exporting || !total || search.trim() !== query || queue.isError}
            className="flex items-center justify-center font-semibold disabled:opacity-50" onClick={exportCases}>
            <Download size={16}/>{exporting ? 'Đang xuất…' : 'Xuất hồ sơ'}
          </button>
        </div>
      </header>
      {exportError && <p role="alert" className="text-sm text-[#DC2626]">{exportError}</p>}
      <Modal isOpen={showPolicy} onClose={()=>setShowPolicy(false)} title="Quy định đổi trả"
        icon={<BookOpen size={20}/>} maxWidth="2xl" stickyHeader className="shop-return-policy"
        bodyClassName="sm:px-5 sm:py-4">
        <dl className="grid gap-3 sm:grid-cols-2">
          {[
            {icon: Clock3, label:'Khách gửi yêu cầu', time:'14 ngày', since:'Từ khi giao hàng thành công'},
            {icon: PackageSearch, label:'Cửa hàng kiểm tra hàng trả', time:'48 giờ', since:'Từ khi cửa hàng nhận lại hàng'},
          ].map(({icon: Icon,label,time,since})=>(
            <div key={label} className="rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-4 py-3">
              <dt className="flex items-center gap-2 text-sm font-semibold"><Icon size={17} color="#B88E4F"/>{label}</dt>
              <dd className="mt-1 text-2xl font-bold text-[#79592C]">{time}</dd>
              <dd className="text-[13px] text-[#655A49]">{since}</dd>
            </div>
          ))}
        </dl>
        <h4 className="mb-2 mt-4 text-base font-bold">Các bước xử lý</h4>
        <ol className="divide-y divide-[#EAE4D7] rounded-lg border border-[#EAE4D7] px-4">
          {[
            ['Kiểm tra hồ sơ','Đối chiếu sản phẩm, số lượng, lý do và bằng chứng khách gửi với đơn hàng.'],
            ['Phản hồi khách hàng','Xem yêu cầu đổi sản phẩm hoặc trả hàng để hoàn tiền. Nếu từ chối, ghi rõ lý do.'],
            ['Kiểm tra hàng nhận lại','Ghi nhận tình trạng hàng và cập nhật kết quả trong hồ sơ. Nếu quá 48 giờ mà cửa hàng chưa kiểm tra xong, khách có thể khiếu nại.'],
          ].map(([title,description],i)=>(
            <li key={title} className="flex items-start gap-3 py-3">
              <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-md bg-[#FBF5EB] text-sm font-bold text-[#79592C]">{i+1}</span>
              <div className="text-sm leading-5"><strong>{title}</strong><p className="mt-1 text-[#655A49]">{description}</p></div>
            </li>
          ))}
        </ol>
      </Modal>
      <section className="shop-returns-statistics" aria-label="Thống kê hồ sơ đổi trả">
        {statistics.map(({ label, value, icon: Icon }, index) => <article className="relative" key={label}>
          {index < 2 && <button type="button" aria-label={label} aria-pressed={status === (index === 1 ? 'REQUESTED' : undefined) && !query && period === 'all'}
            className="absolute inset-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#B88E4F]" onClick={()=>{
              setSearch('');
              setParams(index === 1 ? {status:'REQUESTED'} : {}, {replace:true});
            }}/>}
          <div><h2>{label}</h2><span><Icon size={18} aria-hidden="true" /></span></div>
          <strong>{value == null ? '—' : value.toLocaleString('vi-VN')}</strong>
        </article>)}
      </section>
      {targetId && <Link to={`/merchant/returns/${encodeURIComponent(targetId)}`} state={detailState}
        className="block rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] p-3 text-sm font-semibold text-[#795A2D]">
        Mở hồ sơ từ thông báo →
      </Link>}
      <div className="shop-returns-toolbar shop-returns-search-toolbar">
        <h2>Danh sách đổi trả</h2>
        <label className="shop-returns-search"><Search size={16} aria-hidden="true"/><span className="sr-only">Tìm hồ sơ đổi trả</span><input type="search" maxLength={100} value={search} onChange={event=>setSearch(event.target.value)} placeholder="Tìm mã đơn, sản phẩm hoặc khách hàng…"/>{search && <button type="button" aria-label="Xóa tìm kiếm hồ sơ" onClick={()=>setSearch('')}><X size={14}/></button>}</label>
        <FinancePeriod value={period} onChange={changePeriod} hint="Theo ngày gửi yêu cầu"/>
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
        <div className="shop-returns-columns" aria-hidden="true"><span>Mã đơn hàng</span><span>Sản phẩm</span><span>Yêu cầu</span><span>Lý do</span><span>Trạng thái</span><span>Thao tác</span></div>
        {queue.data?.items.map(item => {
          const products = caseProducts(item);
          const first = products[0];
          const quantity = products.reduce((sum, product) => sum + product.quantity, 0);
          const awaiting = item.status === 'REQUESTED';
          const flagged = ['PICKUP_BOOKED','DISPUTED','EXPIRED'].includes(item.status);
          const tone = awaiting ? 'waiting'
            : ['COMPLETED','REFUNDED','CLOSED'].includes(item.status) ? 'done'
            : ['SHOP_REJECTED','EXPIRED','INSPECTION_REJECTED','REFUND_FAILED','DISPUTED'].includes(item.status) ? 'alert' : 'active';
          const StatusIcon = {waiting:Clock3,done:CheckCircle2,alert:AlertCircle,active:RefreshCw}[tone];
          const submitted = new Date(item.submittedAt);
          const timeZone = 'Asia/Ho_Chi_Minh';
          return <article key={item.id} className="shop-returns-row" aria-label={`Hồ sơ ${item.order.externalOrderSn}`}>
            <div className="case-reference">
              <Link to={`/merchant/returns/${item.id}`} state={detailState} className="shop-returns-order-code">{item.order.externalOrderSn}</Link>
              <time dateTime={item.submittedAt}>{submitted.toLocaleDateString('vi-VN',{timeZone,day:'2-digit',month:'2-digit',year:'numeric'})} · {submitted.toLocaleTimeString('vi-VN',{timeZone,hour:'2-digit',minute:'2-digit'})}</time>
            </div>
            <div className="shop-returns-order">
              <span className="shop-returns-image">{first?.imageUrl ? <img src={first.imageUrl} alt="" onError={handleProductImageError}/> : <ImageIcon size={20} aria-label="Chưa có ảnh sản phẩm"/>}</span>
              <div title={products.map(p=>`${p.title} × ${p.quantity}`).join('; ')}>
                <strong>{first?.title || 'Sản phẩm trong hồ sơ'}{products.length > 1 && ` +${products.length-1}`}</strong>
                <p>{[first?.variantName, quantity > 0 && `SL: ${quantity}`].filter(Boolean).join(' · ')}</p>
              </div>
            </div>
            <div className="case-resolution"><span>Yêu cầu</span>{item.preferredResolution === 'EXCHANGE' ? 'Đổi sản phẩm' : item.preferredResolution === 'REFUND' ? 'Trả hàng / Hoàn tiền' : 'Chưa ghi nhận phương án'}</div>
            <div className="case-reason"><span>Lý do</span>{returnReasonLabel(item.reason)}</div>
            <div className="shop-returns-status-cell">
              <span className="shop-returns-status" title={returnStatusLabel(item.status)} data-tone={tone}><StatusIcon size={15} aria-hidden="true"/>{shortStatus[item.status] ?? returnStatusLabel(item.status)}</span>
            </div>
            <div className="shop-returns-action-cell"><Link to={`/merchant/returns/${item.id}`} state={detailState}
              title={flagged ? `Cần chú ý · ${returnStatusLabel(item.status)}` : awaiting ? 'Xử lý yêu cầu' : 'Xem hồ sơ'}
              data-attention={flagged || undefined}
              aria-label={`${awaiting ? 'Xử lý yêu cầu' : 'Xem hồ sơ'} · ${item.order.externalOrderSn}${flagged ? ' · Cần chú ý' : ''}`}
              data-case-status={item.status} className={`shop-returns-open${awaiting ? ' shop-returns-open-primary' : ''}`}>{awaiting ? 'Xử lý' : <><Eye size={16} aria-hidden="true"/>Chi tiết</>}</Link></div>
          </article>;
        })}
        {pages > 1 && <nav aria-label="Phân trang hồ sơ đổi trả" className="case-pages">
          <button type="button" aria-label="Trang trước" disabled={page <= 1} onClick={()=>updateQueue(status,page-1)}><ChevronLeft size={16}/></button>
          {Array.from({length:Math.min(pages,5)},(_,i)=>Math.max(1,Math.min(page-2,pages-4))+i).map(n=>
            <button key={n} type="button" aria-label={`Trang ${n}`} aria-current={page===n?'page':undefined} onClick={()=>updateQueue(status,n)}>{n}</button>)}
          <button type="button" aria-label="Trang sau" disabled={page>=pages} onClick={()=>updateQueue(status,page+1)}><ChevronRight size={16}/></button>
        </nav>}
      </section>}
    </div>
  </section>;
}
