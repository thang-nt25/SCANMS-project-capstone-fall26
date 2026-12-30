import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ChevronDown, History, MessageSquare, RefreshCw } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { getCategoryEntryPolicies, type PolicyResponse } from '../../services/product-entry-policy.service';
import './policy-feedback.css';

const roles:Record<string,string> = {
  SHOP_MANAGER:'Quản lý cửa hàng', COLLABORATOR:'CTV', SYSTEM_MANAGER:'Quản lý hệ thống',
  SYSTEM_ADMIN:'Quản trị viên', UNKNOWN:'Chưa rõ vai trò',
};
const fold=(text:string)=>text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/đ/g,'d');
const stamp=new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const itemKey=(item:PolicyResponse)=>item.id||item.at+item.author;
const formatTime=(at:string)=>stamp.format(new Date(at)).replace(' ',' · ');

function ResponseCard({item}:{item:PolicyResponse}){
  const [failed,setFailed]=useState<string[]>([]);
  const src=[item.avatarUrl,item.storeLogo].find(url=>url?.trim()&&!failed.includes(url));
  const name=item.author?.trim()||'Người gửi';
  const initials=name.split(/\s+/).slice(-2).map(word=>word[0]).join('').toUpperCase();
  const revisions=[...(item.history??[])].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
  const role=item.role || 'UNKNOWN';
  return <blockquote className="feedback-card">
    <div className="feedback-byline">
      <span className="policy-feedback-avatar" aria-hidden>{src?
        <img key={src} src={src} alt="" onError={()=>setFailed(prev=>[...prev,src])}
          onLoad={({currentTarget:img})=>{
            if(img.naturalWidth<=2||img.naturalHeight<=2)setFailed(prev=>[...prev,src]);
          }}/>:initials}</span>
      <div><strong>{name}</strong><small>{roles[role]||role}</small></div>
      <time dateTime={item.at}>{formatTime(item.at)}</time>
    </div>
    <p>{item.message}</p>
    {!!revisions.length&&<details className="feedback-history">
      <summary><History size={15} aria-hidden/>Lịch sử chỉnh sửa <span>{revisions.length}</span><ChevronDown size={15} aria-hidden/></summary>
      <ol>{revisions.map((entry,i)=><li key={entry.at+i}>
        <div><strong>{i===revisions.length-1?'Bản đầu tiên':`Bản ${revisions.length-i}`}</strong>
          <time dateTime={entry.at}>{formatTime(entry.at)}</time>
        </div>
        <p>{entry.message}</p>
      </li>)}</ol>
    </details>}
  </blockquote>;
}

function FeedbackDialog({items,close}:{items:PolicyResponse[];close:()=>void}){
  const [search,setSearch]=useState('');
  const [role,setRole]=useState('');
  const [order,setOrder]=useState('new');
  const [page,setPage]=useState(1);
  const results=useRef<HTMLDivElement>(null);
  useEffect(()=>{results.current?.parentElement?.scrollTo(0,0)},[page,search,role,order]);
  const needle=fold(search.trim());
  const filtered=items.filter(item=>(!role||(item.role||'UNKNOWN')===role)&&
    fold([item.author,item.message].join(' ')).includes(needle));
  if(order==='old')filtered.reverse();
  const pages=Math.max(1,Math.ceil(filtered.length/5));
  const start=(page-1)*5;
  return <Modal isOpen stickyHeader maxWidth="2xl" title="Phản ánh về chính sách" icon={<MessageSquare size={18}/>}
    onClose={close} className="feedback-dialog" footer={<div className="feedback-pages">
      <span>{filtered.length} phản ánh</span>
      <button disabled={page<=1} onClick={()=>setPage(page-1)}>Trước</button>
      <span>Trang {page}/{pages}</span>
      <button disabled={page>=pages} onClick={()=>setPage(page+1)}>Sau</button>
    </div>}>
    <div className="feedback-tools">
      <input type="search" aria-label="Tìm phản ánh" placeholder="Tìm người gửi, nội dung…" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/>
      <select aria-label="Vai trò" value={role} onChange={e=>{setRole(e.target.value);setPage(1)}}>
        <option value="">Tất cả vai trò</option>
        {[...new Set(items.map(i=>i.role||'UNKNOWN'))].map(r=><option key={r} value={r}>{roles[r]||r}</option>)}
      </select>
      <select aria-label="Sắp xếp" value={order} onChange={e=>{setOrder(e.target.value);setPage(1)}}>
        <option value="new">Mới nhất</option><option value="old">Cũ nhất</option>
      </select>
    </div>
    <div className="feedback-results" ref={results}>
      {filtered.slice(start,start+5).map(item=><ResponseCard key={itemKey(item)} item={item}/>)}
      {!filtered.length&&<p>Không tìm thấy phản ánh phù hợp.</p>}
    </div>
  </Modal>;
}

export function PolicyFeedback({policyId,items,refresh,disabled}:{
  policyId:string;items:PolicyResponse[];refresh:()=>Promise<void>;disabled:boolean;
}){
  const [updates,setUpdates]=useState(items);
  const [open,setOpen]=useState(false);
  const [loading,setLoading]=useState(false);
  const key='policy-feedback-seen:'+policyId;
  const [seen,setSeen]=useState(()=>sessionStorage.getItem(key));
  useEffect(()=>setUpdates(items),[items]);
  useEffect(()=>{
    if(open||disabled||loading)return;
    let active=true;
    const timer=setInterval(async()=>{
      if(document.hidden)return;
      try{
        const rows=await getCategoryEntryPolicies();
        const current=rows.find(row=>row.pending?.id===policyId);
        if(active&&current?.feedback)setUpdates(current.feedback);
      }catch{ /* Keep the last successful preview until the next refresh. */ }
    },60000);
    return ()=>{active=false;clearInterval(timer)};
  },[policyId,open,disabled,loading]);
  const sorted=useMemo(()=>[...updates].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)),[updates]);
  const latest=sorted.length?itemKey(sorted[0]):'';
  function markSeen(){if(latest){sessionStorage.setItem(key,latest);setSeen(latest)}}
  return <>
    <div className="pending-feedback">
      <strong><MessageSquare size={16}/>Phản ánh ({sorted.length}){latest&&seen!==latest&&<i aria-label="Có phản ánh mới" title="Có phản ánh mới"/>}</strong>
      <button type="button" aria-label="Làm mới phản ánh" title="Làm mới phản ánh" disabled={disabled||loading}
        onClick={async()=>{setLoading(true);try{await refresh()}finally{setLoading(false)}}}><RefreshCw size={15}/></button>
    </div>
    <div className="pending-messages" data-preview={sorted.length>2} onPointerEnter={markSeen} onFocus={markSeen}>
      {!sorted.length&&<p>Chưa có phản ánh nào.</p>}
      {sorted.slice(0,2).map(item=><ResponseCard key={itemKey(item)} item={item}/>)}
      {sorted.length>2&&<button type="button" className="feedback-all" onClick={()=>{markSeen();setOpen(true)}}>
        Xem tất cả {sorted.length} phản ánh <ArrowRight size={14}/>
      </button>}
    </div>
    {open&&<FeedbackDialog items={sorted} close={()=>setOpen(false)}/>}
  </>;
}
