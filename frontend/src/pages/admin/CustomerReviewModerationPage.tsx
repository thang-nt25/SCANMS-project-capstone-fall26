import { FinancePeriod, periodRange, type Period } from '@/components/wallet/FinancePeriod';
import { OversightHeader, OversightPager } from './OversightLayout';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { History, Star, Download, Search, Flag, ExternalLink, NotebookText, Layers, EyeOff, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';

import { ReviewManagementPanel } from '@/components/product/ReviewManagementPanel';
import { FilterMenu } from '@/components/common/FilterMenu';
import { downloadReport } from '@/utils/report-export';
import './review-desk.css';
import { useControlledTab } from '@/hooks/useControlledTab';
import api from '@/services/api';
import { getSafeProductImageUrl, handleProductImageError } from '@/utils/marketplace.utils';

const tabs = ['reviews', 'history'] as const;
type ReviewTab = (typeof tabs)[number];

interface ModerationEvent {
  id: string;
  action: string;
  createdAt: string;
  actorAvatar?: string | null;
  actorName: string | null;
  reviewId: string | null;
  productId: string | null;
  productTitle: string | null;
  productImageUrl?: string | null;
  productSku?: string | null;
  storeName?: string | null;
  review?: { createdAt?:string; order?:{customer?:{avatarUrl?:string|null}|null}|null; customerName: string | null; rating: number; comment: string | null } | null;
  decision: string | null;
  previousStatus: string | null;
  reason: string | null;
}

interface ModerationHistoryPage {
  items: ModerationEvent[];
  hasMore: boolean;
}

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
});

function moderationLabel(event: ModerationEvent) {
  switch (event.action) {
    case 'PRODUCT_REVIEW_HIDDEN': return 'Đã ẩn';
    case 'PRODUCT_REVIEW_REJECTED': return 'Đã từ chối';
    case 'PRODUCT_REVIEW_REPORT_RESOLVED':
      if (event.decision === 'HIDE') return 'Đã ẩn sau báo cáo';
      if (event.decision === 'KEEP') return 'Giữ công khai sau báo cáo';
      return 'Đã xử lý báo cáo';
    case 'PRODUCT_REVIEW_APPROVED':
      return event.previousStatus === 'REJECTED' || event.previousStatus === 'HIDDEN' ? 'Đã khôi phục' : 'Đã công khai';
    default: return 'Đã kiểm duyệt';
  }
}


const zone = 'Asia/Ho_Chi_Minh';
const day = (date:string)=>new Date(date).toLocaleDateString('vi-VN',{timeZone:zone});
const clock = (date:string)=>new Date(date).toLocaleTimeString('vi-VN',{timeZone:zone,hour:'2-digit',minute:'2-digit'});
const actor = (e:ModerationEvent)=>e.actorName || 'Chưa ghi nhận';

async function loadHistory(signal:AbortSignal) {
  const items:ModerationEvent[]=[];
  for(let page=1;;page++) {
    const response=await api.get<unknown,{data:ModerationHistoryPage}>('/products/reviews/moderation/history',
      {params:{page},signal,headers:{'x-skip-cache':'true'}});
    const data=response.data;
    if(!Array.isArray(data?.items) || (data.hasMore && !data.items.length)) throw new Error('Không đọc được lịch sử kiểm duyệt.');
    items.push(...data.items);
    if(!data.hasMore) return items;
  }
}

function Decision({event}:{event:ModerationEvent}) {
  const hidden=event.action==='PRODUCT_REVIEW_HIDDEN'||event.action==='PRODUCT_REVIEW_REJECTED'||event.decision==='HIDE';
  const Icon=hidden?EyeOff:CheckCircle2;
  return <span className="rd-decision" data-hidden={hidden}><Icon size={15}/>{moderationLabel(event)}</span>;
}

function Portrait({name,url}:{name:string;url?:string|null}) {
  return url?<img alt="" className="rd-avatar" src={url}/>:<span className="rd-avatar">{name.trim()[0]}</span>;
}

function HistoryDetail({event:e}:{event:ModerationEvent}) {
  const name=e.review?.customerName || 'Khách hàng';
  return <article className="rd-detail">
    <header><h2><Layers/>Chi tiết kiểm duyệt</h2><Decision event={e}/></header>
    <div className="rd-product">
      <img src={getSafeProductImageUrl(e.productImageUrl ?? undefined)} alt="" onError={handleProductImageError}/>
      <div><h3>{e.productTitle || 'Sản phẩm không còn khả dụng'}</h3>
      <p>{e.storeName}</p>{e.productSku && <small>SKU · {e.productSku}</small>}</div>
    </div>
    <div className="rd-comment">
      <Portrait name={name} url={e.review?.order?.customer?.avatarUrl}/>
      <div><strong>{name}</strong>
        {e.review && <div className="rd-stars" aria-label={e.review.rating+' trên 5 sao'}>
          {[1,2,3,4,5].map(n=><Star key={n} size={16} fill={n<=e.review!.rating?'currentColor':'none'}/>)}
          {e.review.createdAt && <time>{day(e.review.createdAt)}</time>}
        </div>}
        <p>{e.review?.comment || (e.review?'Không có bình luận':'Đánh giá không còn khả dụng')}</p>
      </div>
    </div>
    <div className="rd-reason"><Flag size={18}/><div><strong>Lý do kiểm duyệt</strong><p>{e.reason || 'Chưa ghi nhận lý do'}</p></div></div>
    <div className="rd-meta">
      <Portrait name={actor(e)} url={e.actorAvatar}/>
      <div><small>Người xử lý</small><strong>{actor(e)}</strong></div>
      <div><small>Thời gian xử lý</small>{clock(e.createdAt)} · {day(e.createdAt)}</div>
    </div>
    <footer>{e.productId && e.productTitle && <Link to={`/products/${e.productId}`}>Xem sản phẩm <ExternalLink size={14}/></Link>}
      {e.reviewId && <small title={e.reviewId}>Đánh giá #{e.reviewId.slice(0,8)}</small>}</footer>
  </article>;
}

export default function CustomerReviewModerationPage() {
  const [period,setPeriod]=useState<Period>('all');
  const [historyPeriod,setHistoryPeriod]=useState<Period>('all');
  const [slot,setSlot]=useState<HTMLDivElement|null>(null);
  const {activeTab,setActiveTab,visitedTabs}=useControlledTab<ReviewTab>({defaultTab:'reviews',validTabs:tabs});
  const queryClient=useQueryClient();
  const history=activeTab==='history';
  const [search,setSearch]=useState('');
  const [decision,setDecision]=useState('');
  const [person,setPerson]=useState('');
  const [selected,setSelected]=useState('');
  const [page,setPage]=useState(1);
  const {data=[],isPending,isError,refetch}=useQuery({
    queryKey:['product-review-moderation-history','timeline'],
    enabled:history,staleTime:0,queryFn:({signal})=>loadHistory(signal),
  });
  const {from,to}=periodRange(historyPeriod);
  const term=search.trim().toLocaleLowerCase('vi');
  const results=data.filter(e=>{
    const date=new Date(Date.parse(e.createdAt)+7*3600000).toISOString().slice(0,10);
    return (!from||date>=from)&&(!to||date<=to)&&(!decision||moderationLabel(e)===decision)&&(!person||actor(e)===person)
      && [e.productTitle,e.productSku,e.storeName,e.review?.customerName,e.review?.comment,e.reason,e.reviewId].join(' ').toLocaleLowerCase('vi').includes(term);
  });
  const size=5;
  const current=Math.min(page,Math.max(1,Math.ceil(results.length/size)));
  const visible=results.slice((current-1)*size,current*size);
  const event=visible.find(e=>e.id===selected) ?? visible[0];
  function reset(){setSelected('');setPage(1)}
  function refreshAfterModeration() {
    reset();
    setSearch('');
    setDecision('');
    setPerson('');
    setHistoryPeriod('all');
    const filter={queryKey:['product-review-moderation-history']};
    void queryClient.cancelQueries(filter).then(()=>queryClient.invalidateQueries(filter));
  }
  const options=(label:string,field:(e:ModerationEvent)=>string):[string,string][]=>[
    ['',label],...Array.from(new Set(data.map(field)),(v):[string,string]=>[v,v])
  ];
  function exportHistory(){
    downloadReport('lich-su-kiem-duyet.csv',[
      ['Thời gian xử lý','Sản phẩm','SKU','Cửa hàng','Mã đánh giá','Khách hàng','Số sao','Bình luận','Quyết định','Người xử lý','Lý do'],
      ...results.map(e=>[dateFormat.format(new Date(e.createdAt)),e.productTitle,e.productSku,e.storeName,e.reviewId,e.review?.customerName,e.review?.rating,e.review?.comment,moderationLabel(e),actor(e),e.reason])
    ]);
  }
  return <section className="review-desk flex w-full min-w-0 flex-col gap-3 pb-6 text-[#1A1612]" aria-label="Quản lý đánh giá và báo cáo">
    <OversightHeader tabs={[{id:'reviews',label:'Đánh giá sản phẩm',icon:Star},{id:'history',label:'Lịch sử kiểm duyệt',icon:History}]} activeTab={activeTab} onChange={id=>setActiveTab(id as ReviewTab)}>
      <div className="rd-actions">
        <FinancePeriod key={activeTab} value={history?historyPeriod:period} onChange={value=>{if(history){setHistoryPeriod(value);reset()}else setPeriod(value)}} hint={history?'Theo ngày kiểm duyệt':'Theo ngày gửi đánh giá'}/>
        <div ref={setSlot} hidden={history}/>
        {history && <button className="review-export" disabled={!results.length||isError} onClick={exportHistory}><Download size={16}/>Xuất lịch sử</button>}
      </div>
    </OversightHeader>
    {visitedTabs.reviews && <div hidden={history}><ReviewManagementPanel admin standalone onModerated={refreshAfterModeration} period={period} exportSlot={history?null:slot}/></div>}
    {history && <>
      <div className="ops-tools rd-tools">
        <label><Search size={18}/><input type="search" aria-label="Tìm lịch sử" placeholder="Tìm sản phẩm, khách hàng..." value={search} onChange={ev=>{setSearch(ev.target.value);reset()}}/></label>
        <FilterMenu label="Quyết định" value={decision} options={options('Quyết định',moderationLabel)} onChange={v=>{setDecision(v);reset()}}/>
        <FilterMenu label="Người xử lý" searchable value={person} options={options('Người xử lý',actor)} onChange={v=>{setPerson(v);reset()}}/>
      </div>
      {isPending?<p role="status">Đang tải lịch sử…</p>:isError?<p role="alert">Không tải được lịch sử. <button onClick={()=>void refetch()}>Thử lại</button></p>:!event?
        <div className="rd-empty"><History/>{data.length?'Không có quyết định phù hợp':'Chưa có lịch sử kiểm duyệt'}</div>:
        <div className="rd-grid">
          <section className="rd-log">
            <header><h2><NotebookText/>Nhật ký kiểm duyệt</h2></header>
            <div className="rd-line">{visible.map((item,i)=><div key={item.id}>
              {(!i||day(item.createdAt)!==day(visible[i-1].createdAt))&&<h3>{day(item.createdAt)}</h3>}
              <button aria-pressed={event.id===item.id} onClick={()=>setSelected(item.id)}>
                <img alt="" src={getSafeProductImageUrl(item.productImageUrl ?? undefined)} onError={handleProductImageError}/>
                <span><strong>{item.productTitle || 'Sản phẩm không còn khả dụng'}</strong><Decision event={item}/></span>
                <time>{clock(item.createdAt)}</time>
              </button>
            </div>)}</div>
            <OversightPager page={current} size={size} total={results.length} showRange={false} onChange={p=>{setPage(p);setSelected('')}}/>
          </section>
          <HistoryDetail event={event}/>
        </div>}
    </>}
  </section>;
}
