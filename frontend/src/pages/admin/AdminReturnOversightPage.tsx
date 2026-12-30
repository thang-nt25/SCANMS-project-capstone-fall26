import { ArbitrationControls } from './ArbitrationControls';
import { QueueMetrics } from '../../components/product/QueueMetrics';
import { FilterMenu } from '../../components/common/FilterMenu';
import { periodRange, type Period } from '../../components/wallet/FinancePeriod';
import { Copy, Clock3 } from 'lucide-react';
import { toast } from '../../utils/toast';
import { useEffect, useState } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import api from '@/services/api';
import { authService } from '@/services/auth.service';
import { returnService, type ReturnDetail, type ReturnDisputeRecord } from '@/services/return.service';
import { returnStatusLabel } from '@/utils/return-status.utils';
import { caseProducts, CaseProductImage, claimLabels, returnDate, returnMoney } from '@/components/returns/ReturnCaseProducts';


const groups = [
  { id:'ruled',label:'Đã phân xử',key:'return-resolved-disputes',help:'Lịch sử phân xử' },
  { id:'rejected', label:'Cửa hàng từ chối', key:'rejected-return-reviews', help:'Xem hồ sơ và bằng chứng trước khi mở phân xử. Mở phân xử chưa phải kết luận cửa hàng hay GHN có lỗi.' },
  { id:'active', label:'Đang xử lý', key:'active-return-oversight', help:'Kiểm tra bằng chứng, xác định trách nhiệm và theo dõi đổi hàng hoặc hoàn tiền.' },
  { id:'ghn', label:'Bồi hoàn GHN', key:'ghn-claims', help:'Theo dõi phản hồi GHN và chứng từ thanh toán cho cửa hàng. Kết quả xử lý cho khách được theo dõi riêng.' },
  { id:'stalled', label:'Quá 48 giờ', key:'stalled-return-inspections', help:'Hồ sơ đã nhận hàng nhưng cửa hàng chưa hoàn tất kiểm tra trong 48 giờ. Kiểm tra diễn biến và bằng chứng trước khi can thiệp.' },
  { id:'disputes', label:'Cần phân xử', key:'return-disputes', help:'Đọc bằng chứng của khách và cửa hàng, chọn bên chịu trách nhiệm rồi ghi rõ căn cứ. Không hoàn tiền hoặc kết luận lỗi khi chưa đủ chứng cứ.' },
  { id:'history', label:'Đã kết thúc', key:'return-history', help:'Hồ sơ hoàn tất được giữ lại để đối chiếu kết quả đổi hàng, hoàn tiền và phân xử.' },
] as const;
type Group = typeof groups[number]['id'];
type CaseRow = { request: ReturnDetail; dispute?: ReturnDisputeRecord };
type QueueData = { items: CaseRow[]; total: number; page: number; pageSize: number };
const initialPages: Record<Group,number> = { rejected:1,active:1,ghn:1,stalled:1,disputes:1,history:1,ruled:1 };
function waitingSince(value?: string | null) {
  if (!value) return '';
  const hours = Math.max(0,Math.floor((Date.now()-new Date(value).getTime())/3600000));
  return hours >= 24 ? `${Math.floor(hours/24)} ngày` : `${hours} giờ`;
}

export default function AdminReturnOversightPage({actions}:{actions?:HTMLDivElement|null}) {
  const actor=authService.getCurrentUser();
  const location=useLocation();
  const [params,setParams]=useSearchParams();
  const [group,setGroup]=useState<Group>(()=>groups.some(item=>item.id===params.get('group')) ? params.get('group') as Group : 'disputes');
  const [period,setPeriod]=useState<Period>(()=>{
    const from=params.get('from'),to=params.get('to');
    return from&&to&&/^\d{4}-\d{2}-\d{2}$/.test(from)&&/^\d{4}-\d{2}-\d{2}$/.test(to)&&from<=to?{from,to}:'all';
  });
  const range=periodRange(period);
  const [previous,setPrevious]=useState<Group>('disputes');
  function choose(id:string){
    if(id==='ruled' && group!=='ruled') setPrevious(group);
    if(groups.some(item=>item.id===id)) setGroup(id as Group);
  }
  const [search,setSearch]=useState(()=>params.get('query')?.slice(0,80)||'');
  const [query,setQuery]=useState(search);
  const [storeId,setStoreId]=useState(()=>params.get('store')||'');
  const [pages,setPages]=useState(()=>({...initialPages,[group]:Math.max(1,Math.min(10000,Number(params.get('page'))||1))}));
  useEffect(()=>{const timer=window.setTimeout(()=>{if(search.trim()!==query){setQuery(search.trim());setPages(initialPages);}},300);return()=>window.clearTimeout(timer);},[search,query]);
  useEffect(()=>{
    if(params.get('tab') && params.get('tab')!=='returns')return;
    const next=new URLSearchParams(params);next.set('tab','returns');next.set('group',group);next.set('page',String(pages[group]));if(query)next.set('query',query);else next.delete('query');if(storeId)next.set('store',storeId);else next.delete('store');
    if(range.from&&range.to){next.set('from',range.from);next.set('to',range.to);}
    else {next.delete('from');next.delete('to');}
    if(next.toString()!==params.toString())setParams(next,{replace:true});
  },[group,pages,query,storeId,params,setParams,range.from,range.to]);
  const stores=useQuery({queryKey:['return-oversight-stores',actor?.id],queryFn:async()=>{const response=await api.get('/stores/all-admin');const body=response.data??response;return (body.data??body) as {id:string;name:string}[];},staleTime:60000});
  const queues=useQueries({queries:groups.map(item=>({
    enabled:item.id!=='ruled'||group==='ruled',
    queryKey:[item.key,actor?.id,pages[item.id],query,storeId,'page-size-10',range],
    queryFn:async():Promise<QueueData>=>{
      const result=item.id==='history'
        ? await returnService.getAdminHistory(pages.history,query,storeId||undefined,range)
        : await returnService.getOversightQueue<ReturnDetail|ReturnDisputeRecord>(item.id,pages[item.id],{query,storeId:storeId||undefined,...range});
      return {...result,items:result.items.map(row=>'returnRequest' in row ? {request:row.returnRequest,dispute:row} : {request:row})};
    },
    refetchInterval:item.id==='history' ? false as const : 30000,
    staleTime:10000,
  }))});
  const index=groups.findIndex(item=>item.id===group), active=queues[index];
  const total=active.data?.total??0,page=pages[group],pageSize=active.data?.pageSize??10;
  function clearFilters(){setSearch('');setQuery('');setStoreId('');setPages(initialPages);}
  return <div id="return-oversight-page">
    <ArbitrationControls actions={actions} period={period} change={value=>{setPeriod(value);setPages(initialPages)}} history={group==='ruled'} showHistory={()=>choose(group==='ruled'?previous:'ruled')}/>
    <QueueMetrics value={group} choose={choose} toggle={false} items={([
      ['disputes','Cần phân xử','Chờ quyết định'],
      ['active','Đang xử lý','Đang xác minh'],
      ['stalled','Quá 48 giờ','Cần ưu tiên'],
      ['history','Đã kết thúc','Đã hoàn tất']
    ] as const).map(([id,label,caption])=>[id,label,queues[groups.findIndex(item=>item.id===id)].data?.total,caption])}/>
    <div className="return-workspace-panel">
      <section className="return-search-toolbar arb-tools" aria-label="Tìm và lọc hồ sơ đổi trả">
        <h2>{group==='ruled'?'Lịch sử phân xử':'Danh sách khiếu nại'}</h2>
        <label className="return-search-field"><Search size={16}/><span className="sr-only">Tìm hồ sơ đổi trả</span><input id="return-case-search" maxLength={80} value={search} onChange={event=>setSearch(event.target.value)} placeholder="Mã đơn, khách, cửa hàng, vận đơn…"/>{search&&<button type="button" aria-label="Xóa tìm kiếm" onClick={()=>setSearch('')}><X size={15}/></button>}</label>
        <FilterMenu label="Cửa hàng" searchable value={storeId} options={[['','Tất cả cửa hàng'],...(stores.data||[]).map(store=>[store.id,store.name] as [string,string])]} onChange={value=>{setStoreId(value);setPages(initialPages)}}/>
        <FilterMenu label="Nhóm hồ sơ" value={group} options={groups.map(item=>[item.id,item.label])} onChange={choose}/>
        {stores.isError && <p className="return-filter-error" role="alert">Không tải được bộ lọc cửa hàng. <button type="button" onClick={()=>void stores.refetch()}>Thử lại</button></p>}
      </section>
      <section className="return-unified-list" aria-label="Danh sách hồ sơ đổi trả">
      {(query||storeId)&&<div className="return-filter-summary"><span>Đang lọc {query&&`“${query}”`}{storeId&&` · ${stores.data?.find(store=>store.id===storeId)?.name||'Cửa hàng đã chọn'}`}</span><button type="button" onClick={clearFilters}>Xóa bộ lọc</button></div>}
      {active.isPending ? <div className="return-empty" role="status">Đang tải hồ sơ…</div> : active.isError ? <div className="return-empty" role="alert"><p>Không tải được hồ sơ trong nhóm này.</p><button type="button" onClick={()=>void active.refetch()}>Thử lại</button></div> : !active.data?.items.length ? <div className="return-empty"><span>Chưa có hồ sơ {query||storeId?'phù hợp bộ lọc':'trong nhóm này'}.</span>{(query||storeId)&&<button type="button" onClick={clearFilters}>Xóa bộ lọc</button>}</div> : <>
        <div className="return-list-table-wrapper"><table className="return-list-table"><colgroup><col style={{width:'30%'}}/><col style={{width:'18%'}}/><col style={{width:'17%'}}/><col style={{width:'12%'}}/><col style={{width:'11%'}}/><col style={{width:'12%'}}/></colgroup><thead><tr><th>Đơn & sản phẩm</th><th>Khách / Cửa hàng</th><th>Trạng thái</th><th>Ngày gửi</th><th>Tiền hoàn</th><th>Thao tác</th></tr></thead><tbody>{active.data.items.map(({request,dispute})=>{
          const products=caseProducts(request),first=products[0];
          return <tr key={request.id} data-return-case={request.id}>
            <td data-label="Đơn & sản phẩm"><div className="return-product-cell"><CaseProductImage product={first} size={48}/><div><strong>{request.order.externalOrderSn}</strong> <button type="button" aria-label="Sao chép mã đơn" className="arb-copy" onClick={async()=>{try{await navigator.clipboard.writeText(request.order.externalOrderSn);toast.success('Đã sao chép mã đơn')}catch{toast.error('Không thể sao chép mã đơn')}}}><Copy size={13}/></button><p title={first?.title}>{first?.title||'Chưa có sản phẩm liên kết'}</p><span>{products.length>1?`+${products.length-1} sản phẩm`:first?.variantName||''}{!request.items?.length&&products.length>0?' · Sản phẩm đơn gốc':''}</span></div></div></td>
            <td data-label="Khách / Cửa hàng"><strong>{request.order.customerName||'Chưa có tên khách'}</strong><p>{request.order.storeName}</p></td>
            <td data-label="Trạng thái"><span className={`return-status-badge ${group==='stalled'?'is-overdue':''}`}>{group==='disputes'&&<Clock3 size={14}/>}{returnStatusLabel(request.status)}</span>{group==='ghn'&&<small className="return-ghn-status">GHN: {claimLabels[request.ghnClaim?.status||'']||'Chờ đối soát'}</small>}</td>
            <td data-label="Ngày gửi"><time>{returnDate(request.submittedAt)}</time>{group!=='history'&&group!=='ruled'&&<small className={group==='stalled'?'text-red-600':''}>{group==='stalled'?'Đã nhận':'Đã gửi'} {waitingSince(group==='stalled'?request.receivedAt:request.submittedAt)}</small>}</td>
            <td data-label="Tiền hoàn"><strong className="return-money">{(() => {
              if (request.refund) return returnMoney(request.refund.amount);
              if (request.resolution === 'EXCHANGE') return '0 ₫ (Đổi 1-1)';
              const estimated = caseProducts(request).reduce((sum, p) => sum + Number(p.unitPrice || 0) * Number(p.quantity || 1), 0);
              if (estimated > 0) return `${returnMoney(estimated)}`;
              return 'Chưa chốt';
            })()}</strong>{!request.refund && request.resolution !== 'EXCHANGE' && caseProducts(request).reduce((sum, p) => sum + Number(p.unitPrice || 0) * Number(p.quantity || 1), 0) > 0 && <small className="block text-[10px] font-normal text-[#7D715E]">{request.preferredResolution === 'EXCHANGE' ? 'Đề nghị đổi 1-1 · ước tính' : 'Ước tính giá trị hàng'}</small>}</td>
            <td data-label="Thao tác"><Link className="return-row-action" data-primary={group==='disputes'} to={`/admin/returns/${request.id}${dispute&&group==='disputes'?'?panel=handling':''}`} state={{returnTo:location.pathname+location.search}}>{dispute&&group==='disputes'?'Phân xử':'Xem hồ sơ'}<ArrowRight size={13}/></Link></td>
          </tr>;
        })}</tbody></table></div>
        {total>pageSize&&<footer className="return-list-pagination"><nav aria-label="Chuyển trang hồ sơ đổi trả"><button type="button" disabled={page<=1||active.isFetching} onClick={()=>setPages(current=>({...current,[group]:page-1}))}><ChevronLeft size={15} aria-hidden="true"/>Trước</button><span aria-live="polite">{page} / {Math.max(1,Math.ceil(total/pageSize))}</span><button type="button" disabled={page*pageSize>=total||active.isFetching} onClick={()=>setPages(current=>({...current,[group]:page+1}))}>Sau<ChevronRight size={15} aria-hidden="true"/></button></nav></footer>}
      </>}
    </section>
    </div>
  </div>;
}
