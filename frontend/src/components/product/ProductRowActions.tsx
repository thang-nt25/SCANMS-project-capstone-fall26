import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Video, Eye, ChevronDown, MoreHorizontal, Pencil, Pause } from 'lucide-react';

export function ProductRowActions({catalogStatus,name,onVideo,onEdit,onView,onPause}:{catalogStatus?:string;name:string;onVideo?:()=>void;onEdit:()=>void;onView:()=>void;onPause:()=>void}) {
  const [position,setPosition]=useState<{top:number;left:number;width:number}|null>(null);
  const trigger=useRef<HTMLButtonElement>(null);const menu=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(!position)return;
    const outside=(event:PointerEvent)=>{if(!menu.current?.contains(event.target as Node)&&!trigger.current?.contains(event.target as Node))setPosition(null);};
    const keyboard=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();setPosition(null);trigger.current?.focus();}};
    const close=()=>setPosition(null);
    document.addEventListener('pointerdown',outside);document.addEventListener('keydown',keyboard);window.addEventListener('resize',close);window.addEventListener('scroll',close,true);
    menu.current?.querySelector<HTMLButtonElement>('button')?.focus({preventScroll:true});
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',keyboard);window.removeEventListener('resize',close);window.removeEventListener('scroll',close,true);};
  },[position]);
  const run=(action:()=>void)=>{setPosition(null);action();};
  return <div className="product-row-actions" data-catalog-status={catalogStatus}><button type="button" ref={trigger} data-product-dot={catalogStatus === "DRAFT" || catalogStatus === "REJECTED" || undefined} aria-label={`Thao tác khác cho ${name}`} aria-expanded={!!position} title="Thao tác khác" onClick={()=>{if(position){setPosition(null);return;}const rect=trigger.current!.getBoundingClientRect();
    const width = catalogStatus ? 146 : 184;
    const height = catalogStatus === 'paused' ? 90 : 136;
    const top = rect.bottom + height + 6 <= innerHeight ? rect.bottom + 6 : rect.top - height - 6;
    setPosition({top:Math.max(8,top),left:Math.max(8,Math.min(rect.right-width,innerWidth-width-8)),width});}}>{catalogStatus ? <ChevronDown size={16} className={position ? "rotate-180" : ""}/> : <MoreHorizontal size={17}/>}</button>
    {position&&createPortal(<div ref={menu} className="product-row-menu" data-catalog-status={catalogStatus} style={position} aria-label={`Thao tác cho ${name}`}><button type="button" className="catalog-edit" onClick={()=>run(onEdit)}><Pencil size={16}/>Chỉnh sửa</button>{onVideo ? <button type="button" onClick={()=>run(onVideo)}><Video size={16}/>Video KOL</button> : <button type="button" onClick={()=>run(onView)}><Eye size={16}/>Xem trước</button>}{catalogStatus !== "paused" && <button type="button" className="catalog-pause" onClick={()=>run(onPause)}><Pause size={16}/>Tạm ngừng</button>}</div>,document.body)}
  </div>;
}
