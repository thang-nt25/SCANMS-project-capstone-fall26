import { useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, History, Info, X } from 'lucide-react';

export const policyDateLabel=(value:string)=>new Date(value).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export interface PolicyHistoryEntry {
  id:string;publishedAt:string;effectiveAt:string;reason:string;actorName?:string;initial?:boolean;
  revoked?:{by:string;at:string;reason:string};
  status:'Đang áp dụng'|'Chờ áp dụng'|'Đã thay thế'|'Đã thu hồi';
  values:Array<{label:string;value:number;before?:number;group?:'policy'|'tiers'}>;
}
export function PolicyHistoryView({title,scope,entries,total,page,pageSize,onPage,onClose,loading=false,error,onRetry}:{
  title:string;scope:string;entries:PolicyHistoryEntry[];total:number;page:number;pageSize:number;
  onPage:(page:number)=>void;onClose:()=>void;loading?:boolean;error?:string;onRetry?:()=>void;
}) {
  const pages=Math.max(1,Math.ceil(total/pageSize));
  const [selectedId,setSelectedId]=useState<string|null>(entries[0]?.id??null);
  const [showAll,setShowAll]=useState(false);
  const [group,setGroup]=useState<'policy'|'tiers'>('policy');
  const tabsId=useId();
  const backRef=useRef<HTMLButtonElement>(null);
  useEffect(()=>{const previous=document.activeElement;backRef.current?.focus();return()=>{if(previous instanceof HTMLElement&&previous.isConnected)requestAnimationFrame(()=>previous.focus());};},[]);
  const entryKey=entries.map(entry=>entry.id).join('|');
  useEffect(()=>{setSelectedId(entries[0]?.id??null);setShowAll(false);setGroup('policy');},[entryKey]);
  useEffect(()=>{const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();onClose();}};document.addEventListener('keydown',escape);return()=>document.removeEventListener('keydown',escape);},[onClose]);
  const single = total === 1 && entries.length === 1;
  const selected=single ? entries[0] : entries.find(entry=>entry.id===selectedId);
  const changed=selected?.values.filter(value=>value.before!==undefined&&value.before!==value.value)??[];
  const hasBefore=selected?.values.some(value=>value.before!==undefined)??false;
  const visibleValues=selected?(showAll||!hasBefore?selected.values:changed):[];
  const groups=[{key:'policy',label:scope==='Chính sách chung'?'Mức chung':'Chính sách ngành'},{key:'tiers',label:'Hoa hồng theo bậc'}] as const;
  const select=(id:string)=>{if(id===selectedId)return;setSelectedId(id);setShowAll(false);setGroup('policy');};
  return <div className="policy-history-screen" role="region" aria-label={title}>
    <div className="policy-history-toolbar"><button type="button" ref={backRef} onClick={onClose}><ArrowLeft size={16}/>Quay lại cấu hình</button><span><History size={14}/>{scope}</span></div>
    {loading?<div className="policy-history-placeholder" role="status">Đang tải lịch sử…</div>:error?<div className="policy-history-placeholder" role="alert"><History size={25}/><strong>Chưa tải được lịch sử</strong><p>{error}</p><button type="button" onClick={onRetry}>Thử lại</button></div>:!total?
      <div className="policy-history-placeholder"><span className="policy-empty-icon" aria-hidden="true"><History size={24}/></span><strong>Chưa có lần điều chỉnh nào</strong><p>Các lần lưu sẽ được ghi lại kèm thời điểm áp dụng,<br/>lý do và số liệu trước / sau thay đổi.</p></div>:
      <div className={`policy-history-layout ${single ? "single-version" : ""} ${selected?'has-selection':''}`}>
        {!single && <div className="policy-history-list"><div className="policy-history-table-scroll"><table className="policy-history-table"><caption className="sr-only">Các lần thay đổi chính sách · Mới nhất trước</caption><thead><tr><th>Thời gian lưu</th><th>Người thay đổi</th><th>Nội dung</th><th>Trạng thái</th></tr></thead><tbody>{entries.map(entry=>{
          const updates=entry.values.filter(value=>value.before!==undefined&&value.before!==value.value);
          const description=entry.initial?'Thiết lập lần đầu':updates.length?`${updates.length} mục thay đổi`:'Cập nhật cấu hình';
          return <tr key={entry.id} className={selectedId===entry.id?'is-selected':''} onClick={()=>select(entry.id)}><td><button type="button" className="policy-history-row-select" aria-label={`Xem lần lưu ${policyDateLabel(entry.publishedAt)}`} aria-pressed={selectedId===entry.id}><time dateTime={entry.publishedAt}>{policyDateLabel(entry.publishedAt)}</time></button></td><td>{entry.actorName||'Quản trị viên'}</td><td><button type="button" className="policy-history-content-select" tabIndex={-1}><span>{description}</span><small title={entry.reason}>{entry.reason||'Chưa ghi nhận lý do'}</small></button></td><td><span className={`policy-history-status ${entry.status==='Đang áp dụng'?'is-current':entry.status==='Chờ áp dụng'?'is-pending':''}`}>{entry.status}</span></td></tr>;
        })}</tbody></table></div><footer className="policy-history-list-footer"><span>{(page-1)*pageSize+1}–{Math.min(page*pageSize,total)} / {total} lần lưu</span>{total>pageSize&&<nav aria-label="Phân trang lịch sử"><button type="button" aria-label="Trang trước" disabled={page<=1} onClick={()=>onPage(page-1)}><ChevronLeft size={16}/></button><span>{page}/{pages}</span><button type="button" aria-label="Trang sau" disabled={page>=pages} onClick={()=>onPage(page+1)}><ChevronRight size={16}/></button></nav>}</footer></div>}
        {selected?<aside className="policy-history-detail" aria-label="Chi tiết lần lưu"><header>{!single && <button type="button" className="policy-history-mobile-back" onClick={()=>setSelectedId(null)}><ArrowLeft size={15}/>Danh sách</button>}<h3>{single ? title : "Chi tiết thay đổi"}</h3>{!single && <button type="button" aria-label="Đóng chi tiết lần lưu" onClick={()=>setSelectedId(null)}><X size={18}/></button>}</header><div className="version-summary"><div className="policy-history-detail-scope"><span>{scope}</span><span className={`policy-history-status ${selected.revoked?'is-revoked':selected.status==='Đang áp dụng'?'is-current':''}`}>{selected.status}</span></div>
          <dl className="policy-history-metadata"><div><dt>Người thay đổi</dt><dd>{selected.actorName||'Quản trị viên'}</dd></div><div><dt>Lưu lúc</dt><dd>{policyDateLabel(selected.publishedAt)}</dd></div><div><dt>{selected.revoked?'Dự kiến áp dụng':'Áp dụng từ'}</dt><dd>{policyDateLabel(selected.effectiveAt)}</dd></div></dl>
          <div className="policy-history-detail-reason"><strong>Lý do thay đổi</strong><p>{selected.reason||'Chưa ghi nhận lý do.'}</p></div>
          {selected.revoked && <div className="version-withdrawal">
            <strong>Lý do thu hồi</strong>
            <div>{selected.revoked.reason}</div>
            <small>{selected.revoked.by} · {policyDateLabel(selected.revoked.at)}</small>
          </div>}
          </div>
          <div className="version-comparison">
          <div className="policy-history-detail-tabs" role="tablist" aria-label="Nhóm số liệu chính sách" onKeyDown={event=>{
            if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
            event.preventDefault();const next=event.key==='Home'?'policy':event.key==='End'?'tiers':group==='policy'?'tiers':'policy';
            setGroup(next);event.currentTarget.querySelector<HTMLButtonElement>(`[data-group="${next}"]`)?.focus();
          }}>{groups.map(item=><button type="button" key={item.key} id={`${tabsId}-${item.key}-tab`} data-group={item.key} role="tab" aria-selected={group===item.key} aria-controls={`${tabsId}-${item.key}-panel`} tabIndex={group===item.key?0:-1} onClick={()=>setGroup(item.key)}>{item.label}<span>{selected.values.filter(value=>(value.group??'policy')===item.key).length}</span></button>)}</div>
          {hasBefore&&<label className="policy-history-change-filter"><input type="checkbox" checked={!showAll} onChange={event=>setShowAll(!event.target.checked)}/>Chỉ hiện mục thay đổi<span>{changed.length}/{selected.values.length}</span></label>}
          <div className="policy-history-diff-stack">{groups.map(item=>{
            const values=visibleValues.filter(value=>(value.group??'policy')===item.key);
            return <div key={item.key} className={`policy-history-diff ${group===item.key?'is-active':''}`} role="tabpanel" id={`${tabsId}-${item.key}-panel`} aria-labelledby={`${tabsId}-${item.key}-tab`} aria-hidden={group!==item.key}><table><caption>{selected.initial?'Thiết lập lần đầu':changed.length?`${changed.length} mục thay đổi`:'Cấu hình đã lưu'}</caption><thead><tr><th>Thiết lập</th><th>Trước</th><th aria-label="Chuyển thành"></th><th>Sau</th></tr></thead><tbody>{values.map(value=><tr key={value.label}><td>{value.label}</td><td>{value.before===undefined?'—':`${value.before}%`}</td><td><ArrowRight size={12}/></td><td>{value.value}%</td></tr>)}</tbody></table>{!values.length&&<p className="policy-history-no-diff">Không có thay đổi trong nhóm này.</p>}</div>;
          })}</div>

          <p className="policy-history-footnote"><Info size={15}/><span>Không thay đổi đơn cũ và Deal đã ký.</span></p></div>
        </aside>:<aside className="policy-history-detail policy-history-select-hint"><History size={24}/><p>Chọn một lần lưu để xem chi tiết.</p></aside>}
      </div>}
  </div>;
}
