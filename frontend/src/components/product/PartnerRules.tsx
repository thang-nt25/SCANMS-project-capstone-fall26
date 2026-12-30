import type { ReactNode } from 'react';
import { VietnamMonthPicker } from '../ui/VietnamMonthPicker';
import { Select } from '../ui/Select';
import {LockKeyhole,ClipboardList,CalendarCheck,History,SlidersHorizontal,Layers,ChevronsUpDown,ChevronUp,ChevronDown,Award,Medal,Crown,Gem,Store,Info,Save,Pencil,Search,ChevronLeft,ChevronRight,X} from 'lucide-react';
import { useState, useRef, useMemo, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '../../services/api';

type Values = {first:number; second:number};
type Rule = Values & {id:string; kind:'tier'|'store'; name:string; version:string;
  logoUrl?:string|null; categoryName?:string|null; approval?:number; ceiling?:number; base?:number; industryApproval?:number; industryMax?:number};
type Schedule = {startMonth?:string;pending?:{review:number;demote:number}[];savedAt?:number;version:string;day:number;grace:number;enabled:boolean};
type Revision = {id:string;createdAt:string;user?:{fullName:string};details:{name:string;kind:string;before?:Partial<Schedule & Values>;after:Schedule & Values}};
type Demotion={id:string;createdAt:string;user?:{fullName:string};details:{month:string;from:string;to:string;reason:string;revenue:number;maintenanceThreshold:number}};
const vnd=(n:number)=>n.toLocaleString('vi-VN')+' ₫';
type Rules = {demotions?:Demotion[];schedule?:Schedule;history?:Revision[];tiers:Rule[]; stores:Rule[];};

function revisionRows({details:{name,kind,before,after}}:Revision) {
  const fields: [keyof typeof after,string,string][] = kind==='tier'
    ? [['first','Ngưỡng lên bậc '+name,' ₫'],['second','Tỷ lệ duy trì bậc '+name,'%']]
    : [['startMonth','Tháng bắt đầu áp dụng',''],['enabled','Tự động hạ bậc',''],['day','Ngày xét hạng mỗi tháng',''],['grace','Thời điểm hạ bậc',' ngày']];
  return fields.flatMap(([key,label,unit])=>{
    const format=(v:unknown)=>typeof v==='string'?v.split('-').reverse().join('/'):key==='day' && v===0 ? 'Cuối tháng' : typeof v==='boolean' ? (v?'Bật':'Tắt') :
      typeof v==='number' ? (key==='day'?'Ngày ':'')+v.toLocaleString('vi-VN')+unit : '—';
    return after[key]===before?.[key] ? [] : [{label,old:format(before?.[key]),value:format(after[key])}];
  });
}

const perPage = 10;
const fold = (value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replaceAll('đ','d');
export const partnerRulesQuery = {
    queryKey:['admin-partner-rules'],
    queryFn:async():Promise<Rules>=>{
      const res:any=await api.get('/tiers/admin/rules',{headers:{'x-skip-cache':'true'}});
      return res.data ?? res;
    },retry:false, staleTime:30_000,
  };

function TierLimits({rule,tiers}:{rule:Rule;tiers:Rule[]}) {
  const [amount,setAmount]=useState(String(rule.first));
  const [percent,setPercent]=useState(String(rule.second));
  const index=tiers.findIndex(t=>t.id===rule.id);
  const base=rule.first===0;
  const minimum=base?0:(tiers[index-1]?.first??0)+1;
  const maximum=base?0:(tiers[index+1]?.first??1e13)-1;
  const money=(n:number)=>n.toLocaleString('vi-VN')+' ₫';
  const valid=amount!=='' && percent!=='' && Number.isSafeInteger(+amount) &&
    +amount>=minimum && +amount<=maximum && +percent>=0 && +percent<=100;
  const input='mt-1.5 block h-[42px]! w-full rounded-[5px]! border border-[#EAE4D7] bg-white px-3 font-medium focus:border-[#B88E4F] read-only:bg-[#FAF8F5]';
  return <>
    <section className="rounded-[6px] border border-[#EEDFC6] bg-[#FBF5EB] p-3">
      <h4 className="mb-3 text-xs font-semibold">Đang áp dụng</h4>
      <dl className="grid gap-3 sm:grid-cols-3 sm:divide-x sm:divide-[#EEDFC6]">
        {[['Doanh thu lên bậc',money(rule.first)],['Tỷ lệ duy trì',base?'—':rule.second+'%'],
          ['Doanh thu duy trì',base?'—':money(Math.round(rule.first*rule.second/100))]].map(([name,value])=>
          <div key={name} className="flex items-center justify-between gap-1 sm:block sm:pl-3 sm:first:pl-0">
            <dt className="text-xs text-[#705637]">{name}</dt>
            <dd className="mt-1 break-words text-base font-bold">{value}</dd>
          </div>)}
      </dl>
    </section>
    <div className="grid gap-3 text-[13px] font-semibold sm:grid-cols-2">
      <label>Doanh thu lên bậc (₫)
        <input className={input} name="first" type="number" required min={minimum} max={maximum} readOnly={base} value={amount} onChange={e=>setAmount(e.target.value)}/>
        <span className="mt-1 block text-xs font-normal text-[#7D715E]">{base?'Bậc khởi điểm':amount!==''?money(+amount):'Nhập doanh thu'}</span>
      </label>
      <label>Tỷ lệ duy trì (%)
        <input className={input} name="second" type="number" required step="0.01" min={0} max={100} readOnly={base} placeholder={base?'Không áp dụng':undefined} value={base?'':percent} onChange={e=>setPercent(e.target.value)}/>
        <span className="mt-1 block text-xs font-normal text-[#7D715E]">{base?'Không yêu cầu duy trì':'Từ 0% đến 100%'}</span>
      </label>
    </div>
    <div className="flex items-center gap-2 text-[13px] text-[#795522]" role="status"><Info size={16} className="shrink-0"/>
      {base?'Bậc Đồng là bậc thấp nhất. CTV không bị hạ xuống bậc thấp hơn.':
        valid?<span>Doanh thu cần duy trì sau khi lưu <strong>{money(Math.round(+amount * +percent/100))}</strong></span>:
        'Kiểm tra tỷ lệ và ngưỡng doanh thu giữa các bậc.'}
    </div>
  </>;
}

function StoreLimits({rule}:{rule:Rule}) {
  const [approval,setApproval]=useState(String(rule.first));
  const [ceiling,setCeiling]=useState(String(rule.second));
  const invalid=approval!=='' && ceiling!=='' && Number(approval)>Number(ceiling);
  return <>
    <section aria-label="Đang áp dụng" className="rounded-[6px] border border-[#EEDFC6] bg-[#FBF5EB] p-3">
      <div className="mb-3 flex items-center justify-between gap-2 text-xs">
        <h4 className="font-semibold">Đang áp dụng</h4>
        <span className="text-[#795522]">{rule.version==='default'?'Theo ngành':'Tùy chỉnh'}</span>
      </div>
      <dl className="grid grid-cols-3 divide-x divide-[#EEDFC6]">
        {([['Cơ bản ngành',rule.base],['Shop & Vận hành tự duyệt',rule.approval],['Trần Admin duyệt',rule.ceiling]] as const).map(([name,value])=>
          <div key={name} className="px-2 first:pl-0 last:pr-0 sm:px-4">
            <dt className="text-xs text-[#705637]">{name}</dt>
            <dd className="mt-1 text-lg font-bold">{value==null?'—':value+'%'}</dd>
          </div>)}
      </dl>
    </section>
    <div className="grid gap-3 sm:grid-cols-2">
      {([{name:'first',label:'Shop & Vận hành tự duyệt',value:approval,set:setApproval,min:0,max:rule.industryApproval??rule.approval??50},
        {name:'second',label:'Trần Admin duyệt (KOL quan trọng)',value:ceiling,set:setCeiling,min:rule.base??0,max:rule.industryMax??rule.ceiling??50}]).map(item=>
        <label key={item.name} className="min-w-0 text-[13px] font-semibold">
          {item.label}
          <span className="relative mt-1.5 block">
            <input name={item.name} type="number" required step="0.01" min={item.min} max={item.max}
              value={item.value} onChange={e=>item.set(e.target.value)}
              ref={el=>el?.setCustomValidity(invalid?'Mức tự duyệt không được vượt trần hoa hồng.':'')}
              className="h-[42px]! w-full rounded-[5px]! border border-[#EAE4D7] bg-white pl-3 pr-9 outline-none focus:border-[#B88E4F] focus:ring-2 focus:ring-[#FBF5EB]"/>
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#7D715E]">%</span>
          </span>
          <span className="mt-1 block text-xs font-normal text-[#7D715E]">Từ {item.min}% đến {item.max}%</span>
        </label>)}
    </div>
    {invalid && <p role="alert" className="text-xs text-[#DC2626]">Mức tự duyệt không được vượt trần hoa hồng.</p>}
    <p className="flex items-start gap-2 text-xs leading-5 text-[#705637]">
      <Info size={15} className="mt-0.5 shrink-0 text-[#B88E4F]"/>
      Hệ thống áp dụng giới hạn thấp hơn giữa ngành và cửa hàng. Thỏa thuận vượt mức tự duyệt cần Quản trị phê duyệt.
    </p>
  </>;
}

type SortKey = 'approval' | 'ceiling';
function StoreLogo({row}:{row:Rule}) {
  const [failed,setFailed]=useState('');
  const initials=row.name.trim().split(/\s+/).slice(0,2).map(word=>word[0]).join('').toUpperCase();
  return <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-[6px] border border-[#EAE4D7] bg-[#FBF5EB] text-sm font-bold text-[#86591F]">
    {row.logoUrl && failed!==row.logoUrl
      ? <img src={row.logoUrl} alt="" className="size-full bg-white object-contain p-0.5" onError={()=>setFailed(row.logoUrl!)}/>
      : initials}
  </span>;
}

export function PartnerRules({tiersOnly}:{tiersOnly:boolean}){
  const [scope,setScope]=useState('');
  const [sort,setSort]=useState<{key:SortKey;asc:boolean} | null>(null);
  const [search,setSearch]=useState('');
  const [category,setCategory]=useState('');
  const [page,setPage]=useState(0);
  const dialog=useRef<HTMLDialogElement>(null);
  const [edit,setEdit]=useState<Rule|null>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const {data,isError,refetch}=useQuery(partnerRulesQuery);
  useEffect(()=>{
    const el=dialog.current;
    if(!el) return;
    if(edit) el.showModal();
    else el.close();
  },[edit,data]);
  const button='inline-flex cursor-pointer items-center justify-center gap-2 rounded-[5px]! border border-[#EEDFC6] px-3 py-1.5 text-xs font-semibold text-[#795522] hover:bg-[#FBF5EB] disabled:opacity-50';
  if(isError) return <button className={button} onClick={()=>void refetch()}>Không tải được chính sách · Thử lại</button>;
  if(!data) return <p className="p-5">Đang tải chính sách…</p>;
  const revisions=data.history?.filter(item=>['tier','schedule'].includes(item.details?.kind)) ?? [];
  const changes=revisions.flatMap(item=>revisionRows(item).map(row=>({...row,item})));
  const common=data.stores.filter(row=>row.version==='default').length;
  const filters=[
    {key:'',label:'Tất cả cửa hàng',count:data.stores.length,Icon:Store},
    {key:'industry',label:'Theo ngành hàng',count:common,Icon:Layers},
    {key:'custom',label:'Chính sách riêng',count:data.stores.length-common,Icon:SlidersHorizontal},
  ];
  const groups=Array.from(new Set(data.stores.map(row=>row.categoryName?.trim() || 'Chưa phân ngành'))).sort((a,b)=>a.localeCompare(b,'vi'));
  const rows=data.stores.filter(row=>
    (!scope || (scope==='industry')===(row.version==='default')) &&
    (!category || (row.categoryName?.trim() || 'Chưa phân ngành')===category) && fold(row.name).includes(fold(search.trim())));
  if(sort) rows.sort((a,b)=>((a[sort.key]??0)-(b[sort.key]??0))*(sort.asc?1:-1));
  const pages=Math.ceil(rows.length/perPage);
  const current=Math.min(page,Math.max(0,pages-1));
  const start=current*perPage;
  const firstPage=Math.max(0,Math.min(current-2,pages-5));
  function rateHeading(key:SortKey,label:string){
    const active=sort?.key===key;
    const Icon=active?(sort.asc?ChevronUp:ChevronDown):ChevronsUpDown;
    return <th className="px-2 text-center" aria-sort={active?(sort.asc?'ascending':'descending'):'none'}>
      <button type="button" className="inline-flex cursor-pointer items-center gap-1 py-2.5 font-semibold hover:text-[#895514]"
        onClick={()=>{setSort(active&&!sort.asc?null:{key,asc:!active});setPage(0)}}>
        {label}<Icon size={14} aria-hidden="true"/>
      </button>
    </th>
  }
  function open(row:Rule){setMessage('');setEdit(row)}
  function close(){if(!busy){setEdit(null)}}
  return <div className="mt-0! space-y-3 bg-[#FAF8F5] p-0 text-[13px] tabular-nums">
    {tiersOnly ? <>
      {data.schedule ? <TierSchedule key={data.schedule.version} editRule={open} rules={data.tiers} initial={data.schedule} reload={refetch} historyPanel={<>
        {!!data.demotions?.length && <div className="overflow-auto p-4">
          <h4 className="mb-2 font-bold">Hạ bậc gần đây</h4>
          <table className="w-full whitespace-nowrap text-left [&_td]:p-3 [&_th]:p-3">
            <thead className="bg-[#F3EFE6]"><tr><th>Ngày hạ</th><th>KOL</th><th>Thay đổi</th><th>Tháng doanh thu</th><th>Nguyên nhân</th></tr></thead>
            <tbody>{data.demotions.map(({id,user,createdAt,details:d})=><tr key={id} className="border-b border-[#EAE4D7]">
              <td>{new Date(createdAt).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</td><td>{user?.fullName}</td>
              <td>{d.from} → {d.to}</td><td>{d.month}</td><td>{d.reason} · {vnd(d.revenue)} &lt; {vnd(d.maintenanceThreshold)}</td>
            </tr>)}</tbody>
          </table>
          <h4 className="mt-5 font-bold">Thay đổi cấu hình</h4>
        </div>}
        {!changes.length ? <div className="grid min-h-64 place-content-center justify-items-center gap-3 px-5 text-center">
          <ClipboardList size={68} strokeWidth={1.4} className="text-[#B88E4F]"/>
          <strong className="text-lg">Chưa có thay đổi</strong>
          <p className="text-sm text-[#7D715E]">Các lần chỉnh sửa bậc CTV và lịch xét hạng sẽ xuất hiện tại đây.</p>
        </div> : <div className="overflow-x-auto p-4">
          <table className="w-full min-w-[740px] text-left text-sm [&_th]:p-3 [&_td]:p-3">
            <thead className="bg-[#F3EFE6]"><tr><th>Thời gian</th><th>Người chỉnh sửa</th><th>Nội dung</th><th className="text-right">Trước</th><th className="text-right">Sau</th></tr></thead>
            <tbody className="divide-y divide-[#EAE4D7]">{changes.map(({item,label,old,value})=>
              <tr key={item.id+label}><td>{new Date(item.createdAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',dateStyle:'short',timeStyle:'short'})}</td>
                <td>{item.user?.fullName || 'Hệ thống'}</td><td>{label}</td><td className="text-right">{old}</td><td className="text-right font-bold text-[#895514]">{value}</td></tr>)}</tbody>
          </table>
        </div>}
      </>}/> : <button className={button} onClick={()=>void refetch()}>Tải lại lịch xét hạng</button>}
    </> : <>
    <div className="pm-cards policy-metrics mb-[12px]! grid-cols-1! sm:grid-cols-3!">
      {filters.map(({key,label,count,Icon})=><button type="button" key={key} aria-pressed={scope===key}
        onClick={()=>{setScope(key);setPage(0)}}
        className="flex flex-col justify-center gap-1">
        <Icon aria-hidden="true"/>
        <span>{label}</span>
        <strong>{count}</strong>
      </button>)}
    </div>
    <section className="overflow-hidden rounded-[8px]! border border-[#EAE4D7] bg-white">
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
        <h3 className="flex items-center gap-3 text-lg font-bold">
          <span className="border-r border-[#EEDFC6] pr-3 text-[#B88E4F]"><SlidersHorizontal size={21}/></span>
          Giới hạn thù lao theo cửa hàng
        </h3>
        <div className="grid w-full min-w-0 grid-cols-2 gap-2 sm:grid-cols-[1.4fr_1fr] lg:w-auto">
          <label className="col-span-2 sm:col-span-1 flex h-10 min-w-0 flex-1 overflow-hidden items-center gap-2 rounded-[5px]! border border-[#EAE4D7] px-3 focus-within:border-[#B88E4F]">
            <Search size={16} className="shrink-0 text-[#7D715E]"/>
            <input type="search" aria-label="Tìm cửa hàng" placeholder="Tìm cửa hàng..." value={search} onChange={e=>{setSearch(e.target.value);setPage(0)}} className="h-7! min-h-0! min-w-0 flex-1 border-0! bg-transparent! p-0! text-xs outline-none shadow-none! lg:w-52"/>
          </label>
          <div className="min-w-0 lg:w-40">
            <Select aria-label="Ngành hàng" portal align="right" placement="auto"
              className="flex! h-10! min-h-10! w-full items-center! rounded-[5px]! px-3! py-0! text-[13px]! shadow-none!"
              menuClassName="rounded-[6px]!" value={category} onChange={e=>{setCategory(e.target.value);setPage(0)}}
              options={[{value:'',label:'Ngành hàng'},...groups.map(g=>({value:g,label:g}))]}/>
          </div>
        </div>
      </header>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[960px] table-fixed text-left text-[13px]">
          <colgroup>
            <col className="w-[23%]"/><col/><col className="w-[200px]"/><col className="w-[155px]"/><col className="w-[125px]"/><col className="w-[138px]"/>
          </colgroup>
          <thead className="whitespace-nowrap bg-[#F3EFE6] [&_th]:h-11 [&_th]:font-semibold"><tr>
            <th className="pl-4">Cửa hàng</th><th className="px-3">Ngành hàng</th>
            {rateHeading('approval','Shop & Vận hành tự duyệt')}{rateHeading('ceiling','Trần Admin duyệt')}
            <th className="px-3">Chính sách</th><th className="px-3 text-center">Thao tác</th>
          </tr></thead>
          <tbody>{rows.slice(start,start+perPage).map(row=><tr key={row.id} className="border-b border-[#EAE4D7] transition-colors hover:bg-[#FBF5EB] focus-within:bg-[#FBF5EB] [&_td]:px-3 [&_td]:py-2.5">
            <td className="pl-4!"><div className="flex items-center gap-3 text-sm font-semibold"><StoreLogo row={row}/><span className="truncate" title={row.name}>{row.name}</span></div></td>
            <td className="truncate text-[#625643]" title={row.categoryName?.trim() || undefined}>{row.categoryName?.trim() || 'Chưa phân ngành'}</td>
            <td className="text-center text-sm font-bold">{row.approval}%</td>
            <td className="text-center text-sm font-bold text-[#895514]">{row.ceiling}%</td>
            <td className="whitespace-nowrap">
              {row.version === 'default'
                ? <span className="inline-flex items-center gap-2 py-1 text-[#625643]"><Layers size={15} className="text-[#99856B]"/>Theo ngành</span>
                : <span className="inline-flex items-center gap-2 rounded-[5px] bg-[#FFF0D1] px-2 py-1 font-semibold text-[#86591F]"><SlidersHorizontal size={15}/>Riêng</span>}
            </td>
            <td className="whitespace-nowrap text-center"><button type="button" aria-haspopup="dialog" aria-label={'Điều chỉnh '+row.name}
              className={button+" min-h-9 bg-white"} onClick={()=>open(row)}><Pencil size={15}/>Điều chỉnh</button></td>
          </tr>)}</tbody>
        </table>
      </div>
      {!rows.length && <p className="p-5 text-center text-[#7D715E]">Không tìm thấy cửa hàng.</p>}
      {pages>1 && <nav aria-label="Phân trang cửa hàng" className="flex justify-end gap-1.5 px-3 py-3 text-xs [&_button]:size-9 [&_button]:p-0!">
        <button aria-label="Trang trước" className={button} disabled={!current} onClick={()=>setPage(current-1)}><ChevronLeft size={15}/></button>
        {Array.from({length:Math.min(5,pages)},(_,i)=>firstPage+i).map(n=>
          <button key={n} aria-label={'Trang '+(n+1)} aria-current={n===current?'page':undefined}
            className={button+' aria-[current=page]:bg-[#C59B58]! aria-[current=page]:text-[#231D15]!'} onClick={()=>setPage(n)}>{n+1}</button>)}
        <button aria-label="Trang sau" className={button} disabled={current+1>=pages} onClick={()=>setPage(current+1)}><ChevronRight size={15}/></button>
      </nav>}
    </section></>}
    <dialog ref={dialog} aria-labelledby="rule-title" onCancel={e=>{e.preventDefault();close()}} className="fixed inset-0 m-auto max-h-[94dvh] w-[min(94vw,660px)] overflow-auto rounded-[8px]! border border-[#EAE4D7] bg-white p-4 sm:p-6 text-[#1A1612] shadow-xl backdrop:bg-black/35">
      <header className="flex items-center gap-3 border-b border-[#EAE4D7] pb-3">
        {edit && <span className="grid size-10 shrink-0 place-items-center rounded-[6px] bg-[#FBF5EB] text-[#996628]">{edit.kind==='store'?<Store size={21}/>:<Medal size={22}/>}</span>}
        <div className="min-w-0 flex-1">
          <h3 id="rule-title" className="text-base font-bold">{edit?.kind==='store'?'Thiết lập giới hạn thỏa thuận':'Điều kiện xếp hạng CTV'}</h3>
          {edit?.kind==='tier' && <p className="mt-1 text-xs text-[#705637]">Bậc {edit.name}</p>}
          {edit?.kind==='store' && <p className="mt-1 break-words text-xs text-[#705637]">{edit.name} · {edit.categoryName?.trim() || 'Chưa phân ngành'}</p>}
        </div>
        <button disabled={busy} aria-label="Đóng" className="cursor-pointer p-1" onClick={close}><X size={18}/></button>
      </header>
      {edit && <form className="mt-4 grid gap-4 text-sm" onSubmit={async e=>{
          e.preventDefault();
          if(edit.kind==='tier' && edit.first===0) return;
          const fields=new FormData(e.currentTarget);
          setBusy(true);setMessage('');
          try{
            await api.patch('/tiers/admin/rules/'+edit.kind+'/'+edit.id,{first:Number(fields.get('first')),second:Number(fields.get('second')),version:edit.version});
            setEdit(null);await refetch();
          }catch(err:any){
            setMessage(String(err.response?.data?.message ?? err.message ?? 'Không lưu được cấu hình.'));
            if(err.response?.status===409) await refetch();
          }finally{setBusy(false)}
        }}>
          {edit.kind==='store' ? <StoreLimits rule={edit}/> : <TierLimits rule={edit} tiers={data.tiers}/>}
          {message && <p role="alert" className="w-full text-[#DC2626]">{message}</p>}
          {(edit.kind==='store' || edit.first!==0) && <div className="flex justify-end gap-2 border-t border-[#EAE4D7] pt-4">
            <button type="button" disabled={busy} className={button+' min-w-20'} onClick={close}>Hủy</button>
            <button disabled={busy} className="flex min-h-10 items-center gap-2 rounded-[5px]! bg-[#C59B58]! px-4 py-2 text-[13px] font-semibold text-[#231D15]! hover:bg-[#B88E4F]! disabled:opacity-60">
              <Save size={16}/>{busy?'Đang lưu…':'Lưu thay đổi'}
            </button>
          </div>}
        </form>}
    </dialog>
  </div>;
}


function TierSchedule({initial,reload,rules,editRule,historyPanel}:{editRule:(row:Rule)=>void;historyPanel:ReactNode;rules:Rule[];initial:Schedule;reload:()=>Promise<unknown>}) {
  const [draft,setDraft]=useState(initial);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const {enabled,day,grace}=draft;
  const now=new Date(Date.now()+7*3600000);
  const month=now.getUTCMonth();
  const year=now.getUTCFullYear();
  const [chosenMonth,setChosenMonth]=useState<string|null>(null);
  const monthKey=(offset:number)=>new Date(Date.UTC(year,month+offset,1)).toISOString().slice(0,7);
  const reviewAt=(key:string,selectedDay:number)=>{
    const [y,m]=key.split('-').map(Number);
    const last=new Date(Date.UTC(y,m,0)).getUTCDate();
    return Date.UTC(y,m-1,Math.min(selectedDay||last,last),0,15);
  };
  const earliest=monthKey(reviewAt(monthKey(0),day)<=now.getTime()?1:0);
  const nextMonth=monthKey(reviewAt(monthKey(0),initial.day)<=now.getTime()?1:0);
  const originalMonth=initial.startMonth && initial.startMonth>nextMonth?initial.startMonth:nextMonth;
  const startMonth=chosenMonth ?? originalMonth;
  const invalid=startMonth<earliest;
  const patch={
    ...(startMonth!==originalMonth && {startMonth}),
    ...(day!==initial.day && {day}),
    ...(grace!==initial.grace && {grace}),
    ...(enabled!==initial.enabled && {enabled}),
  };
  const formatMonth=(v:string)=>v.split('-').reverse().join('/');
  const formatDay=(v:number)=>v?'Ngày '+String(v).padStart(2,'0'):'Cuối tháng';
  const changes=[
    patch.startMonth!==undefined && ['Tháng áp dụng',formatMonth(originalMonth),formatMonth(startMonth)],
    patch.day!==undefined && ['Ngày xét',formatDay(initial.day),formatDay(day)],
    patch.grace!==undefined && ['Chờ hạ bậc',initial.grace+' ngày',grace+' ngày'],
    patch.enabled!==undefined && ['Tự động hạ bậc',initial.enabled?'Bật':'Tắt',enabled?'Bật':'Tắt'],
  ].filter((item):item is string[]=>!!item);
  const unchanged=changes.length===0;
  const field=(changed:boolean)=>'grid min-w-0 gap-2 font-semibold '+(changed?'[&_button[aria-haspopup]]:border-[#C59B58]! [&_button[aria-haspopup]]:ring-1 [&_button[aria-haspopup]]:ring-[#C59B58]':'');
  const review=reviewAt(invalid?earliest:startMonth,day);
  const upcoming={demote:review+grace*86400000};
  const pending=initial.pending??[];
  const control='flex! h-10! min-h-10! w-full items-center! rounded-[5px]! px-3! py-0! text-[13px]! shadow-none!';
  const date=(time:number)=>new Date(time).toLocaleDateString('vi-VN',{timeZone:'UTC',day:'2-digit',month:'2-digit',year:'numeric'});
  const forecast=useForecast(startMonth,rules,!invalid && enabled);
  const risks=useMemo(()=>forecast.data?.rows.filter(r=>r.status==='down')??[],[forecast.data]);
  const revenueMonth=formatMonth(new Date(Date.UTC(new Date(review).getUTCFullYear(),new Date(review).getUTCMonth()-1,1)).toISOString().slice(0,7));
  const impact=enabled&&!invalid&&!forecast.isError&&!forecast.data?.future?risks.length:0;
  const [confirming,setConfirming]=useState('');
  const signature=JSON.stringify([startMonth,day,grace,enabled,forecast.dataUpdatedAt]);
  const needsConfirmation=impact>0 && confirming===signature && !unchanged;
  async function save(){
    setConfirming('');
    setBusy(true);setError('');
    try{
      await api.patch('/tiers/admin/schedule',{version:initial.version,...patch});
      await reload();
    }catch(err:any){
      setError(err.response?.data?.message ?? 'Không lưu được lịch xét hạng.');
      if(err.response?.status===409) await reload();
    }finally{setBusy(false)}
  }
  return <TierPreview month={originalMonth} rules={rules} enabled={initial.enabled} editRule={editRule} historyPanel={historyPanel} schedulePanel={
    <section className="p-4 text-[13px]">
    <header className="flex items-center justify-end">
      <button disabled={busy} role="switch" aria-checked={enabled} className="flex items-center gap-3 font-semibold" onClick={()=>setDraft({...draft,enabled:!enabled})}>
        Tự động hạ bậc
        <span className={'flex h-6 w-11 rounded-full p-0.5 '+(enabled?'justify-end bg-[#C59B58]':'bg-[#D6CFC3]')}><span className="size-5 rounded-full bg-white shadow-sm"/></span>
      </button>
    </header>
    <div className="grid items-end gap-3 py-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.2fr_auto]">
      <div className={field(patch.startMonth!==undefined)}>
        <span>Tháng bắt đầu áp dụng</span>
        <VietnamMonthPicker variant="schedule" label="Tháng bắt đầu áp dụng" compact value={startMonth}
          min={earliest} max="9999-12" disabled={busy} onChange={setChosenMonth}/>
      </div>
      <div className={field(patch.day!==undefined)}>
        <span>Ngày xét hạng mỗi tháng</span>
        <Select aria-label="Ngày xét hạng mỗi tháng" portal searchable={false} placement="auto" disabled={busy}
          className={control} menuClassName="rounded-[6px]!" value={String(day)}
          onChange={e=>setDraft({...draft,day:Number(e.target.value)})}
          options={[...Array.from({length:31},(_,i)=>({value:String(i+1),label:'Ngày '+String(i+1).padStart(2,'0')})),
            {value:'0',label:'Ngày cuối tháng'}]}/>
      </div>
      <div className={field(patch.grace!==undefined)}>
        <span>Thời điểm hạ bậc</span>
        <Select aria-label="Thời điểm hạ bậc" portal searchable={false} placement="auto" disabled={busy || !enabled}
          className={control} menuClassName="rounded-[6px]!" value={String(grace)}
          selectedLabel={enabled?undefined:'Không áp dụng'}
          onChange={e=>setDraft({...draft,grace:Number(e.target.value)})}
          options={Array.from({length:31},(_,i)=>({value:String(i),label:i?'Sau ngày xét '+i+' ngày':'Ngay ngày xét hạng'}))}/>
      </div>
      <button disabled={busy || unchanged || invalid || (enabled && (forecast.isFetching || forecast.isError)) || needsConfirmation} onClick={()=>impact?setConfirming(signature):void save()} className="flex h-10! items-center justify-center gap-2 rounded-[5px]! bg-[#C59B58] px-5 font-semibold text-[#231D15] hover:bg-[#B88E4F] disabled:cursor-not-allowed disabled:bg-[#F3EFE6] disabled:text-[#7D715E]">
        <Save size={16}/>{busy?'Đang lưu…':'Lưu thay đổi'}{impact>0 && !busy && ' · '+impact+' KOL'}
      </button>
    </div>
    {!unchanged && <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#EAE4D7] pt-3 text-sm">
      <div aria-live="polite" className="flex flex-wrap gap-x-5 gap-y-2">
        {changes.map(([label,oldValue,newValue])=><span key={label}>{label} · <span className="text-[#7D715E]">{oldValue}</span> → <strong className="text-[#805721]">{newValue}</strong></span>)}
      </div>
      <button type="button" disabled={busy} className="font-semibold text-[#805721] hover:underline"
        onClick={()=>{setDraft(initial);setChosenMonth(null);setError('');setConfirming('')}}>Hoàn tác</button>
    </div>}
    <div role="status" className="rounded-[5px] bg-[#FBF5EB] px-4 py-3">
      {invalid ? <p className="text-[#A04418]">Chọn tháng có ngày xét chưa qua, từ {earliest.split('-').reverse().join('/')}.</p> :
      <div className="grid gap-3 sm:grid-cols-3 sm:divide-x sm:divide-[#EEDFC6]">
        {[[ 'Tháng doanh thu',revenueMonth],['Ngày xét hằng tháng',date(review)],['Ngày dự kiến hạ bậc',enabled?date(upcoming.demote):'Đã tắt']].map(([label,value])=>
          <div key={label} className="flex flex-wrap items-center justify-center gap-2"><span className="text-[#705637]">{label}</span><strong>{value}</strong></div>)}
      </div>}
      {pending.map(event=><p className="mt-2" key={event.review}>Kỳ {date(event.review+7*3600000)} · Chờ đến {date(event.demote+7*3600000)}</p>)}
      {day>28 && <p className="mt-2 text-xs text-[#705637]">Tháng thiếu ngày đã chọn sẽ xét vào ngày cuối tháng.</p>}
    </div>
    {!invalid && enabled && <div className="mt-4">
      <h4 className="text-base font-bold">CTV có nguy cơ hạ bậc {impact>0 && <span className="text-[#805721]">({impact})</span>}</h4>
      <p className="my-2 text-[#655A49]">CTV từ bậc Bạc trở lên sẽ xuống một bậc nếu doanh thu tháng {revenueMonth} dưới mức duy trì.
        {grace?' Hệ thống báo trước vào ngày xét. Doanh thu tháng mới không được cộng vào kỳ này.':' Không có thời gian chờ hoặc thông báo trước.'}</p>
      {forecast.isError?<button className="font-semibold text-[#805721]" onClick={()=>void forecast.refetch()}>Không tải được dự kiến · Thử lại</button>
        :!forecast.data?'Đang kiểm tra…':forecast.data.future?'Tháng doanh thu chưa bắt đầu. Chưa thể xác định CTV bị ảnh hưởng.':<>
        {forecast.data.partial&&<p className="mb-2 text-xs text-[#805721]">Tạm tính đến hôm nay · Kết quả có thể thay đổi khi chốt kỳ.</p>}
        {!impact?'Chưa có CTV nào dưới mức duy trì.':<div className="max-h-80 overflow-auto">
          <table className="w-full whitespace-nowrap text-right [&_th]:p-3 [&_td]:p-3">
            <thead className="sticky top-0 bg-[#F3EFE6]"><tr><th className="text-left">CTV</th><th>Hiện tại</th><th>Đơn hợp lệ</th><th>Doanh thu</th><th>Mức duy trì</th><th>Còn thiếu</th><th>Hạ xuống</th></tr></thead>
            <tbody>{risks.map(r=><tr key={r.id} className="border-b border-[#EAE4D7]">
              <td className="text-left font-semibold">{r.name}</td><td>{r.current}</td><td>{r.orders}</td><td>{vnd(r.revenue)}</td>
              <td>{vnd(r.threshold)}</td><td className="font-semibold text-[#A04418]">{vnd(r.missing)}</td><td className="font-bold">↓ {r.target}</td>
            </tr>)}</tbody>
          </table>
        </div>}
      </>}
    </div>}
    {needsConfirmation && <div role="alert" className="mt-3 flex flex-wrap items-center gap-3 rounded-[5px] bg-[#FBF5EB] p-3">
      <span className="mr-auto">{impact} CTV có nguy cơ xuống một bậc ngày {date(upcoming.demote)}. Lưu lịch chưa làm thay đổi bậc ngay.</span>
      <button onClick={()=>setConfirming('')}>Hủy</button>
      <button disabled={busy||forecast.isFetching} className="rounded-[5px] bg-[#C59B58] px-4 py-2 font-semibold" onClick={save}>Xác nhận lưu</button>
    </div>}
    {error && <p role="alert" className="mt-2 text-[#DC2626]">{error}</p>}
  </section>
  }/>
}

type ForecastRow={orders:number;id:string;name:string;avatar:string|null;current:string;target:string;status:'up'|'keep'|'down';revenue:number;threshold:number;missing:number};
type Forecast={future:boolean;partial:boolean;total:number;rows:ForecastRow[]};

function TierPreview({month,rules,enabled,editRule,historyPanel,schedulePanel}:{
  month:string;rules:Rule[];enabled:boolean;editRule:(row:Rule)=>void;historyPanel:ReactNode;schedulePanel:ReactNode
}){
  const [scope,setScope]=useState('');
  const [search,setSearch]=useState('');
  const titles={list:'Kết quả xếp hạng CTV dự kiến',history:'Lịch sử bậc CTV',conditions:'Điều kiện xếp hạng',schedule:'Lịch xét hạng'};
  const [view,setView]=useState<keyof typeof titles>('list');
  const [tier,setTier]=useState('');
  const [page,setPage]=useState(0);
  const {data,isError,refetch}=useForecast(month,rules);
  const {rows,counts}=useMemo(()=>{
    const counts:Record<string,number>={up:0,keep:0,down:0};
    const query=fold(search.trim());
    const rows=(data?.rows??[]).filter(r=>{
      const status=!enabled && r.status==='down'?'keep':r.status;
      counts[status]++;
      if(!enabled && r.status==='down') counts.down++;
      return (!scope||(scope==='down'?r.status:status)===scope)&&(!tier||tier===r.current)&&(!query||fold(r.name).includes(query));
    });
    return {rows,counts};
  },[data,enabled,scope,tier,search]);
  const status=(r:ForecastRow)=>!enabled && r.status==='down'?'keep':r.status;
  const pages=Math.ceil(rows.length/perPage);
  const current=Math.min(page,Math.max(0,pages-1));
  const start=current*perPage;
  const firstPage=Math.max(0,Math.min(current-2,pages-5));
  const button='inline-flex items-center justify-center gap-2 rounded-[5px]! border border-[#EAE4D7] bg-white px-3 h-10 font-semibold hover:bg-[#FBF5EB] disabled:opacity-40';
  const cards=[['','Tổng CTV'],['up','Lên bậc'],['keep','Giữ bậc'],['down',enabled?'Nguy cơ hạ bậc':'Chưa đạt mức duy trì']];
  return <>
    <div className="pm-cards policy-metrics mb-[12px]! grid-cols-2! lg:grid-cols-4!">
      {cards.map(([key,label])=><button key={key} type="button" aria-pressed={scope===key} className="flex flex-col justify-center gap-1"
        onClick={()=>{setView('list');setScope(key);setPage(0);setSearch('');setTier('')}}>
        <span>{label}</span><strong>{!key?data?.total??'—':!data||data.future?'—':counts[key]}</strong>
      </button>)}
    </div>
    <section className="overflow-hidden rounded-[8px]! border border-[#EAE4D7] bg-white">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAE4D7] p-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="border-r border-[#EEDFC6] pr-3 text-[#B88E4F]"><SlidersHorizontal size={21}/></span>
          <h3 className="text-lg font-bold">{titles[view]}</h3>
          {view==='list' && <span className="rounded-[5px] bg-[#FBF5EB] px-2 py-1 font-semibold text-[#805721]">Kỳ {month.split('-').reverse().join('/')}</span>}
        </div>
        <div role="group" aria-label="Quản lý xếp hạng" className="grid w-full grid-cols-3 gap-2 lg:w-[32rem]">
          {(['history','conditions','schedule'] as const).map(key=>{
            const Icon={history:History,conditions:Medal,schedule:CalendarCheck}[key];
            return <button type="button" key={key} aria-pressed={view===key}
              className="flex min-h-10! min-w-0 items-center justify-center gap-1.5 rounded-[6px]! border border-[#EAE4D7] bg-white px-1! py-1! text-center text-xs font-semibold leading-tight text-[#231D15] transition-colors duration-100 hover:border-[#C59B58] hover:bg-[#FBF5EB] aria-pressed:border-[#B88E4F]! aria-pressed:bg-[#FBF5EB]! aria-pressed:text-[#805721]! sm:h-10! sm:text-[13px] [&_svg]:shrink-0 [&_svg]:text-[#B88E4F] max-sm:flex-col"
              onClick={()=>setView(key)}><Icon size={16}/>{key==='history'?'Lịch sử':titles[key]}</button>
          })}
        </div>
      </header>
      <div hidden={view!=='history'}>{historyPanel}</div>
      <div hidden={view!=='schedule'}>{schedulePanel}</div>
      <div hidden={view!=='conditions'} id="kol-tier-conditions">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] whitespace-nowrap text-right [&_tr>*:first-child]:text-left [&_tr>*:last-child]:text-center [&_td]:font-semibold [&_th]:p-3 [&_td]:p-3">
            <thead className="bg-[#F3EFE6]"><tr>{['Bậc CTV','Doanh thu lên bậc','Tỷ lệ duy trì','Doanh thu duy trì','Nếu không đạt','Thao tác'].map(title=><th key={title}>{title}</th>)}</tr></thead>
            <tbody className="divide-y divide-[#EAE4D7]">{rules.map((row,i)=>{
              const Icon=[Medal,Award,Crown,Gem][i]??Award;
              return <tr key={row.id} className="hover:bg-[#FAF8F5]">
                <td><strong className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-[5px]!" style={{background:['#F7E7DB','#EFF0F4','#FFF1CB','#E6F1FE'][i]}}><Icon size={21} color={['#AA582A','#818181','#BC800F','#4386BE'][i]}/></span>{row.name}</strong></td>
                <td>{row.first.toLocaleString('vi-VN')} ₫</td>
                <td>{row.first ? row.second+'%' : '—'}</td>
                <td>{row.first && row.second ? vnd(Math.round(row.first*row.second/100)) : <span className="font-normal text-[#7D715E]">Không yêu cầu</span>}</td>
                <td className="text-[#805721]">{i? "↓ "+rules[i-1].name:"Không hạ"}</td>
                <td>{row.first===0
                  ? <span title="Bậc khởi đầu của CTV, cố định ở 0 ₫" className="inline-flex h-10 items-center justify-center gap-2 rounded-[5px] bg-[#F3EFE6] px-3 text-xs text-[#655A49]"><LockKeyhole size={15}/>Bậc mặc định</span>
                  : <button className={button} onClick={()=>editRule(row)}><Pencil size={15}/>Chỉnh sửa</button>}</td>
              </tr>
            })}</tbody>
          </table>
        </div>
      </div>
      {view==='list' && <>
      <div className="flex flex-wrap items-center justify-end gap-3 px-4 py-3">
        {data?.partial&&!data.future&&<span className="mr-auto text-xs text-[#7D715E]">Tạm tính đến hôm nay</span>}
        <label className="flex h-10 min-w-0 items-center gap-2 rounded-[5px] border border-[#EAE4D7] px-3 focus-within:border-[#B88E4F]">
          <Search size={16} className="text-[#7D715E]"/>
          <input type="search" aria-label="Tìm CTV" placeholder="Tìm CTV..." value={search} onChange={e=>{setSearch(e.target.value);setPage(0)}} className="h-7! min-h-0! min-w-0 border-0! p-0! outline-none shadow-none! lg:w-56"/>
        </label>
        <div className="w-44"><Select aria-label="Lọc theo bậc" portal searchable={false} value={tier} className="flex! h-10! items-center! rounded-[5px]! py-0!"
          options={[{value:'',label:'Tất cả các bậc'},...rules.map(r=>({value:r.name,label:r.name}))]} onChange={e=>{setTier(e.target.value);setPage(0)}}/></div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[740px] text-center [&_th]:h-11 [&_th]:font-semibold [&_td]:px-3 [&_td]:py-2.5">
          <thead className="bg-[#F3EFE6]"><tr><th className="pl-4 text-left">CTV</th><th>Bậc hiện tại</th><th>Doanh thu</th><th>Mức duy trì</th><th>Kết quả dự kiến</th></tr></thead>
          <tbody>{rows.slice(start,start+perPage).map(r=>{
            const i=rules.findIndex(t=>t.name===r.current);
            const Icon=[Medal,Award,Crown,Gem][i]??Award;
            const state=status(r);
            return <tr key={r.id} className="border-b border-[#EAE4D7] hover:bg-[#FBF5EB]">
              <td className="pl-4! text-left"><div className="flex items-center gap-3 font-semibold">
                <span className="relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-[6px] bg-[#F3EFE6] text-[#805721]">
                  {r.name.slice(0,1).toUpperCase()}{r.avatar&&<img key={r.avatar} src={r.avatar} alt="" className="absolute inset-0 size-full object-cover" onError={e=>{e.currentTarget.hidden=true}}/>}
                </span>{r.name}</div></td>
              <td><span className="inline-flex items-center gap-2 rounded-[5px] px-2 py-1 font-semibold" style={{background:['#F7E7DB','#EFF0F4','#FFF1CB','#E6F1FE'][i]}}><Icon size={16}/>{r.current}</span></td>
              <td className="font-semibold">{r.revenue.toLocaleString('vi-VN')} ₫</td>
              <td>{r.threshold===0?<span className="text-[#7D715E]">Không yêu cầu</span>:vnd(r.threshold)}{r.missing>0&&<small className="block text-[#805721]">Thiếu {r.missing.toLocaleString('vi-VN')} ₫</small>}</td>
              <td><span className={'inline-block rounded-[5px] px-3 py-1 font-semibold '+(state==='down'?'bg-[#FFF1EB] text-[#A04418]':state==='up'?'bg-[#FBF5EB] text-[#805721]':'bg-[#F3EFE6]')}>{state==='keep'?'Giữ '+r.current:(state==='up'?'↑ ':'↓ ')+r.target}</span></td>
            </tr>
          })}</tbody>
        </table>
      </div>
      {!rows.length&&<div className="p-6 text-center text-[#7D715E]">{isError?<button onClick={()=>void refetch()}>Không tải được dữ liệu · Thử lại</button>:!data?'Đang tính kết quả…':data.future?'Tháng doanh thu chưa bắt đầu.':'Không tìm thấy CTV phù hợp.'}</div>}
      {pages>1 && <nav aria-label="Phân trang CTV" className="flex justify-end gap-1.5 px-3 py-3 text-xs [&_button]:size-9 [&_button]:p-0!">
        <button aria-label="Trang trước" className={button} disabled={!current} onClick={()=>setPage(current-1)}><ChevronLeft size={15}/></button>
        {Array.from({length:Math.min(5,pages)},(_,i)=>firstPage+i).map(n=>
          <button key={n} aria-label={'Trang '+(n+1)} aria-current={n===current?'page':undefined}
            className={button+' aria-[current=page]:bg-[#C59B58]! aria-[current=page]:text-[#231D15]!'} onClick={()=>setPage(n)}>{n+1}</button>)}
        <button aria-label="Trang sau" className={button} disabled={current+1>=pages} onClick={()=>setPage(current+1)}><ChevronRight size={15}/></button>
      </nav>}
      </>}
    </section>
  </>
}

function useForecast(month:string,rules:Rule[],active=true){
  return useQuery({
    queryKey:['tier-preview-list',month,rules.map(t=>t.version)],
    queryFn:async():Promise<Forecast>=>{
      const result:any=await api.get('/tiers/admin/preview/'+month,{headers:{'x-skip-cache':'true'}});
      return result.data??result;
    },enabled:active,retry:false,staleTime:15000
  });
}
