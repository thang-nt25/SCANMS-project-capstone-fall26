import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { useEffect, useLayoutEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { UserRound, Megaphone, CalendarCheck, Award, ClipboardCheck, BadgePercent, Crown, Bell, BellRing, CalendarDays, Check, ChevronRight, Clock3, ShieldCheck, Medal, Gem, Percent, Store, Gauge, Ticket, Gift, FileText } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { baseRateChange, policyNotices, respondToPolicy, type PolicyNotice, type RateChange } from '../../services/product-entry-policy.service';
import './policy-alerts.css';
import { MessageSquareText, Layers, SlidersHorizontal, ArrowRight } from 'lucide-react';
import './admin-policy-notice.css';

export const policyTime=(date:string)=>new Date(date).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',dateStyle:'short',timeStyle:'short'});
const rateLabels:Record<string,string>={
  'Cơ bản':'Hoa hồng cơ bản',
  'Đồng':'Bậc Đồng', 'Bạc':'Bậc Bạc', 'Vàng':'Bậc Vàng', 'Kim Cương':'Bậc Kim Cương',
  'Shop tự duyệt':'Ngưỡng cửa hàng tự duyệt',
  'Trần hoa hồng':'Hoa hồng tối đa',
  'Thưởng tháng':'Ngân sách thưởng tháng',
};
const rateIcons:Record<string,typeof Medal> = {
  'Cơ bản':Percent, 'Đồng':Medal, 'Bạc':Medal, 'Vàng':Crown, 'Kim Cương':Gem,
  'Shop tự duyệt':Store, 'Trần hoa hồng':Gauge, 'Voucher tối đa':Ticket, 'Thưởng tháng':Gift,
};
export function RateComparison({changes,tier,shop,dialog=false,describeDelta=false}:{changes:RateChange[];describeDelta?:boolean;tier?:string;shop?:boolean;dialog?:boolean}){
  return <div className="notice-rates">
    <div><span>Tiêu chí</span><span>Hiện tại</span><span>Mức mới</span><span>{describeDelta ? 'Thay đổi' : 'Điểm %'}</span></div>
    {changes.map((c,index)=>{
      const Icon=rateIcons[c.label]??Percent;
      return <div key={c.label} style={dialog?{animationDelay:index*35+'ms'}:undefined} className={tier===c.label || (shop && ['Shop tự duyệt','Trần hoa hồng'].includes(c.label))?'notice-my-tier':''}>
      <span>{dialog&&<Icon aria-hidden size={15} data-rate={c.label}/>}{rateLabels[c.label]??c.label}</span><span>{c.before.toLocaleString("vi-VN")}%</span><strong>{c.after.toLocaleString("vi-VN")}%</strong>
      <b className={c.delta<0?'decrease':c.delta>0?'increase':''}>
        {c.delta===0?<span aria-label="Không thay đổi" title="Không thay đổi">0</span>:describeDelta ? <>{c.delta>0?'↑':'↓'} {Math.abs(c.delta).toLocaleString('vi-VN')} điểm %</> : <>{c.delta>0?'+':''}{c.delta.toLocaleString('vi-VN')}</>}
      </b>
    </div>})}
  </div>;
}
type Viewer = {role:string;tier?:string};
function remainingTime(ms:number){
  if(ms<=0)return 'Đã đến hạn';
  const minutes=Math.floor(ms/60000);
  const hours=Math.floor(minutes/60);
  const days=Math.floor(hours/24);
  if(days)return `${days} ngày ${hours%24} giờ`;
  if(hours)return `${hours} giờ ${minutes%60} phút`;
  return minutes ? `${minutes} phút` : 'Dưới 1 phút';
}
function PolicyImpact({changes,role,tier}:{changes:RateChange[]} & Viewer){
  const changed=changes.filter(c=>c.delta!==0);
  const percent=(n:number)=>n.toLocaleString('vi-VN')+'%';
  const range=(c:RateChange)=>c.delta===0?percent(c.after)+' · Giữ nguyên':<>{percent(c.before)} → <em>{percent(c.after)}</em></>;
  const metric=(name:string,value:React.ReactNode,Icon?:typeof Store)=><div key={name}>
    {Icon&&<Icon aria-hidden/>}<small>{name}</small><strong>{value}</strong>
  </div>;
  const rate=changes.find(c=>c.label===tier);
  if(role==='COLLABORATOR' && rate){
    const amount=Math.round(Math.abs(rate.delta)*1000).toLocaleString('vi-VN');
    return <section className="policy-impact impact-kol">
      <Award aria-hidden/>
      <div><small>Hoa hồng tiêu chuẩn · Bậc {rate.label}</small>
      <p>{rate.delta===0?'Mức hoa hồng của bậc hiện tại được giữ nguyên.':
        (rate.delta>0?'Tăng ':'Giảm ')+amount+' ₫ trên mỗi 100.000 ₫ doanh thu tính hoa hồng.'}</p></div>
      <strong>{range(rate)}</strong>
    </section>;
  }
  if(role==='SHOP_MANAGER'){
    const limits=changes.filter(c=>['Shop tự duyệt','Trần hoa hồng'].includes(c.label));
    if(limits.length)return <section className="policy-impact impact-shop">{limits.map(c=>metric(rateLabels[c.label],range(c),c.label==='Shop tự duyệt'?Store:BadgePercent))}</section>;
  }
  if(role==='SYSTEM_MANAGER'){
    const approvals=changed.some(c=>['Shop tự duyệt','Trần hoa hồng'].includes(c.label));
    return <section className="policy-impact impact-manager">{metric('Tiêu chí cần đối chiếu',changed.length+' / '+changes.length,ClipboardCheck)}
      <p>{approvals?'Lưu ý ngưỡng duyệt và mức hoa hồng tối đa khi kiểm tra Deal mới.':'Đối chiếu đơn mới theo chính sách có hiệu lực tại thời điểm ghi nhận.'}</p>
    </section>;
  }
  return <section className="policy-impact impact-counts">
    {metric('Thay đổi',changed.length+' / '+changes.length)}
    {metric('Tăng',String(changed.filter(c=>c.delta>0).length))}
    {metric('Giảm',String(changed.filter(c=>c.delta<0).length))}
    {metric('Giữ nguyên',String(changes.length-changed.length))}
  </section>;
}
export function NoticeSummary({notice,actor}:{notice:PolicyNotice;actor?:string}){
  const [,tick]=useState(0);
  useEffect(()=>{

    const timer=setInterval(()=>tick(n=>n+1),30000);
    return ()=>clearInterval(timer);
  },[]);
  const effective=new Date(notice.effectiveAt);
  const remaining=effective.getTime()-Date.now();
  const countdown=remainingTime(remaining);
  const zone={timeZone:'Asia/Ho_Chi_Minh'};
  const published=new Date(notice.publishedAt);
  const duration=effective.getTime()-published.getTime();
  const elapsed=Math.min(100,Math.max(0,100*(1-remaining/duration)));
  const format=(date:Date)=>date.toLocaleString('vi-VN',{...zone,day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}).replace(/^(\d\d:\d\d),? /,'$1 · ');
  return <div className={'pending-period'+(remaining<7*86400000?' is-urgent':'')}>
    {actor ? <div><UserRound size={24} strokeWidth={1.7} aria-hidden="true"/><span>Người cập nhật</span><strong title={actor}>{actor}</strong></div> : <div><span><Clock3 size={14}/>Chờ áp dụng</span><strong>{notice.name}</strong></div>}
    <div><Megaphone size={24} strokeWidth={1.7} aria-hidden="true"/><span>Công bố</span><strong>{format(published)}</strong></div>
    <div><CalendarCheck size={24} strokeWidth={1.7} aria-hidden="true"/><span>Áp dụng</span><strong>{format(effective)}</strong></div>
    <div><Clock3 size={24} strokeWidth={1.7} aria-hidden="true"/><span>Thời gian còn lại</span><strong>{countdown}</strong></div>
    {duration>0&&<div role="progressbar" aria-label="Thời gian chờ áp dụng" aria-valuenow={Math.floor(elapsed)}>
      <div style={{width:elapsed+'%'}}/>
      <b aria-hidden="true" style={{left:`clamp(32px, ${elapsed}%, 100% - 32px)`}}>{Math.floor(elapsed)}%</b>
    </div>}
  </div>;
}
function NoticeDialog({notice,close,tier,role}:{notice:PolicyNotice;close:()=>void} & Viewer){
  const client=useQueryClient();
  const [viewing,setViewing]=useState(false);
  const [revision,setRevision]=useState<string>();
  const mine=notice.myFeedback;
  const [message,setMessage]=useState('');
  const [writing,setWriting]=useState(false);
  const [busy,setBusy]=useState(false);
  const [sent,setSent]=useState(false);
  const [error,setError]=useState('');
  async function send(){
    setBusy(true);
    try{
      await respondToPolicy(notice,message.trim(),false,revision);
      await client.invalidateQueries({queryKey:['category-notices']});
      setSent(true);setWriting(false);setViewing(false);setError('');
    }
    catch(e:any){
      if(e.response?.status===409)void client.invalidateQueries({queryKey:['category-notices']});
      setError(e.response?.data?.message||'Chưa gửi được. Hãy kiểm tra kết nối và trạng thái chính sách.');
    }
    finally{setBusy(false);}
  }
  const admin=role==="SYSTEM_ADMIN";
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{
    const timer=setInterval(()=>setNow(Date.now()),1000);
    return ()=>clearInterval(timer);
  },[]);
  const start=new Date(notice.publishedAt), end=new Date(notice.effectiveAt);
  const duration=end.getTime()-start.getTime();
  const percent=duration>0?Math.max(0,Math.min(100,Math.floor(100*(now-start.getTime())/duration))):100;
  const zone={timeZone:'Asia/Ho_Chi_Minh'};
  const date=(d:Date)=>d.toLocaleDateString('vi-VN',{...zone,day:'2-digit',month:'2-digit',year:'numeric'});
  const changes=notice.changes.filter(c=>c.label!=='Cơ bản');
  const isTier=(c:RateChange)=>['Đồng','Bạc','Vàng','Kim Cương'].includes(c.label);
  const up=changes.filter(c=>c.delta>0).length,down=changes.filter(c=>c.delta<0).length;
  function panel(tiers:boolean){
    const Icon=tiers?Layers:SlidersHorizontal;
    const title=tiers?'Hoa hồng theo bậc':'Hạn mức & ngân sách';
    return <section>
      <h4><Icon size={19}/>{title}</h4>
      <table aria-label={title}>
        <thead><tr><th>Tiêu chí</th><th>Hiện tại</th><th>Mức mới</th></tr></thead>
        <tbody>{changes.filter(c=>isTier(c)===tiers).map(c=>
          <tr key={c.label} className={tier===c.label || (role==='SHOP_MANAGER' && ['Shop tự duyệt','Trần hoa hồng'].includes(c.label))?'notice-my-tier':undefined} title={c.delta===0?'Giữ nguyên':(c.delta>0?'Tăng ':'Giảm ')+Math.abs(c.delta).toLocaleString('vi-VN')+' điểm phần trăm'}>
            <th scope="row">{rateLabels[c.label]??c.label}</th>
            <td>{c.before.toLocaleString('vi-VN')}%</td>
            <td><ArrowRight aria-hidden size={15}/>{c.after.toLocaleString('vi-VN')}%</td>
          </tr>)}</tbody>
      </table>
      {!tiers&&<div className="ap-stats"><b>{up+down}/{changes.length} thay đổi</b><span>{up} tăng</span><span>{down} giảm</span><span>{changes.length-up-down} giữ nguyên</span></div>}
    </section>;
  }
  const feedback=viewing||writing;
  return <Modal isOpen stickyHeader className={feedback?'policy-dialog admin-policy ap-feedback':'policy-dialog admin-policy'} overlayClassName="policy-overlay !z-[150]"
    onClose={close} maxWidth="5xl" icon={<Bell className="policy-dialog-bell" size={21}/>}
    title="Điều chỉnh chính sách hoa hồng" subtitle={notice.name}
    belowHeader={<div className="ap-clock"><Clock3 size={16}/>{now<end.getTime()?'Còn ':''}{remainingTime(end.getTime()-now)}</div>}
    footer={<div className="ap-footer">
      <span><ShieldCheck size={19}/>Đơn hàng cũ và Deal đã ký giữ nguyên quyền lợi.</span>
      <div className="notice-actions">
        {admin ? <>
        <button onClick={()=>{close();window.location.assign('/admin/products-pricing?tab=commission-policy&category='+encodeURIComponent(notice.code));}}>Quản lý chính sách</button>
        <button onClick={close}><Check size={16}/>Đã hiểu</button>
        </> : <>
      {sent&&<div className="notice-receipt" role="status">
        <Check size={17} strokeWidth={2.5} aria-hidden/>
        <span>{revision?'Đã cập nhật phản ánh':'Đã gửi phản ánh đến quản trị viên'}</span>
      </div>}
      <button disabled={busy} onClick={()=>{
        setError('');setSent(false);
        if(writing){setWriting(false);setViewing(!!mine);return;}
        if(viewing||mine){setViewing(!viewing);return;}
        setRevision(undefined);setMessage('');setWriting(true);
      }}>{writing||viewing?'Quay lại':mine?'Xem phản ánh':'Gửi phản ánh'}</button>
      {writing?<button disabled={busy||message.trim().length<5||message.trim()===mine?.message} onClick={send}>{busy?'Đang gửi…':revision?'Lưu thay đổi':'Gửi cho Admin'}</button>
        :viewing&&mine?<button onClick={()=>{setMessage(mine.message);setRevision(mine.id);setWriting(true);}}>Chỉnh sửa phản ánh</button>
        :<button onClick={close}>{!sent&&<Check size={16}/>}Đã hiểu</button>}
        </>}
      </div>
    </div>}>

    <div className="ap-period" title="Giờ Việt Nam">
      <span><CalendarDays size={18}/>Công bố {date(start)}</span>
      <div className="notice-timeline"><strong>{percent}%</strong>
        <div role="progressbar" aria-label="Thời gian chờ áp dụng" aria-valuenow={percent}><div style={{width:percent+'%'}}/></div>
      </div>
      <span>Áp dụng {date(end)} · {end.toLocaleTimeString('vi-VN',{...zone,hour:'2-digit',minute:'2-digit'})}</span>
    </div>

    <div className="ap-stage">
    <div className="ap-overview" aria-hidden={feedback}>
    <div className="ap-panels">{panel(true)}{panel(false)}</div>
    <div className="ap-reason"><FileText size={17}/><strong>Lý do điều chỉnh</strong>
      <span>{notice.reason.trim()==='ĐIỀU CHỈNH CHÍNH SÁCH'?'Điều chỉnh chính sách':notice.reason}</span>
    </div>
    {!admin && <PolicyImpact changes={changes} role={role} tier={tier}/>}
    </div>
    {feedback && <div className="ap-feedback-grid">
    <aside>
      <strong><Layers size={18}/>Mức thay đổi</strong>
      {changes.filter(c=>c.delta!==0).map(c=><div key={c.label}>
        <span>{rateLabels[c.label]??c.label}</span>
        <span>{c.before.toLocaleString('vi-VN')}% <ArrowRight size={14}/> <b>{c.after.toLocaleString('vi-VN')}%</b></span>
      </div>)}
      {!up&&!down&&<div>Không có thay đổi về tỷ lệ</div>}
    </aside>
    <section className="notice-own-feedback">
      <div className="ap-feedback-label">
        <strong><MessageSquareText size={18}/>{writing?(revision?'Chỉnh sửa phản ánh':'Gửi phản ánh'):'Phản ánh của bạn'}</strong>
        {writing ? <small>{message.length}/1.000</small> : mine && <small><Clock3 size={14}/>Cập nhật lúc {policyTime(mine.at)}</small>}
      </div>
      {writing ? <textarea autoFocus className="notice-message" aria-label="Nội dung phản ánh"
        placeholder="Nhập ít nhất 5 ký tự" maxLength={1000} value={message} onChange={e=>setMessage(e.target.value)}/>
        : <p>{mine?.message}</p>}
    </section></div>}
    </div>
    {error&&<p className="notice-send-error" role="alert">{error}</p>}
  </Modal>;
}
function ShopPolicyRibbon({items,open}:{items:PolicyNotice[];open:(id:string)=>void}) {
  const [collapsed,setCollapsed]=useState(false);
  const {pathname}=useLocation();
  const merchantPath=pathname.startsWith('/merchant/') ? pathname.replace(/\/$/, '') : '';
  useLayoutEffect(()=>{
    setCollapsed(false);
    if(merchantPath==='/merchant/kol-hub' || merchantPath==='/merchant/customer-messages')return;
    const positions=new WeakMap<EventTarget,number>();
    let active:EventTarget|null=null;
    let anchor=0;
    let hidden=false;
    const track=(event:Event)=>{
      const target=event.target;
      if(!target)return;
      let y=window.scrollY;
      if(target!==document){
        if(!(target instanceof HTMLElement) || !target.closest('.workspace-page-column') ||
          target.closest('[role="dialog"],dialog,textarea'))return;
        y=target.scrollTop;
      }
      const previous=positions.get(target) ?? 0;
      positions.set(target,y);
      if(y===previous)return;
      if(active!==target){
        active=target;
        anchor=previous;
      }
      // Track the turning point, ignoring small reversals from touchpad inertia.
      anchor=hidden ? Math.max(anchor,y) : Math.min(anchor,y);
      if(hidden ? y>=previous || (y>2 && anchor-y<16) : y-anchor<16)return;
      hidden=!hidden;
      setCollapsed(hidden);
      anchor=y;
    };
    document.addEventListener('scroll',track,true);
    return ()=>document.removeEventListener('scroll',track,true);
  },[merchantPath]);
  const [index,setIndex]=useState(0);
  const [paused,setPaused]=useState(false);
  useEffect(()=>{
    if(paused || items.length<2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const timer=setInterval(()=>setIndex(i=>(i+1)%items.length),6000);
    return ()=>clearInterval(timer);
  },[items.length,paused]);
  const item=items[index%items.length];
  const base=baseRateChange(item.changes);
  const date=new Date(item.effectiveAt).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',day:'2-digit',month:'2-digit',year:'numeric'});
  return <div className="shop-news" data-collapsed={collapsed || undefined} onMouseEnter={()=>setPaused(true)} onMouseLeave={()=>setPaused(false)}
    onFocus={()=>setPaused(true)} onBlur={()=>setPaused(false)}>
    <button type="button" className="shop-news-open" onClick={()=>open(item.id)} aria-haspopup="dialog">
      <span className="shop-news-tag"><Megaphone size={17}/>Hoa hồng sắp đổi</span>
      <span key={item.id} className="shop-news-copy">
        <span>{item.name}</span>
        {base && base.before!==base.after && <span className="shop-news-rate">{base.before}% <ArrowRight size={15}/> <b>{base.after}%</b></span>}
      </span>
      <span className="shop-news-date">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="10"/>
          <path d="M12 12h4"/>
          <path className="shop-minute-hand" d="M12 12V5"/>
        </svg>
        Áp dụng {date}
      </span>
      <span className="shop-news-link"><span>Xem chi tiết</span><ArrowRight size={16}/></span>
    </button>
    {items.length>1 && <button type="button" className="shop-news-next" aria-label="Ngành tiếp theo" onClick={()=>setIndex(i=>(i+1)%items.length)}>{index%items.length+1}/{items.length}<ChevronRight size={15}/></button>}
  </div>;
}

export function PolicyAlerts({userId,role,ribbon=false}:{userId:string;role:string;ribbon?:boolean}){
  const [seen,setSeen]=useState<string[]>(()=>JSON.parse(sessionStorage.getItem('policy-notices-seen')||'[]'));
  const {data,isFetchedAfterMount}=useQuery({queryKey:['category-notices',userId],queryFn:policyNotices,refetchInterval:60000,refetchOnMount:'always',retry:1});
  const [now,setNow]=useState(Date.now);
  const active=(Array.isArray(data)?data:[]).filter(n=>Date.parse(n.effectiveAt)>now);
  const next=active.find(n=>!seen.includes(n.id));
  useEffect(()=>{
    if(!data?.length)return;
    const timer=setInterval(()=>setNow(Date.now()),1000);
    return ()=>clearInterval(timer);
  },[data]);
  if(!isFetchedAfterMount||!active.length)return null;
  function remember(ids:string[]){sessionStorage.setItem('policy-notices-seen',JSON.stringify(ids));setSeen(ids);}
  const tier=role==='COLLABORATOR'?next?.viewerTier??undefined:undefined;
  const dialog=next?createPortal(<NoticeDialog key={next.id} notice={next} role={role} tier={tier} close={()=>remember([...seen,next.id])}/>,document.body):null;
  if(ribbon)return <><ShopPolicyRibbon items={active} open={id=>remember(seen.filter(value=>value!==id))}/>{dialog}</>;
  return dialog ?? <button type="button" className="notice-reminder" onClick={()=>remember([])}
      aria-label={`Hoa hồng sắp đổi · ${active.length} ngành`} title={`Hoa hồng sắp đổi · ${active.length} ngành`}>
      <svg aria-hidden="true" className="notice-edge" fill="none">
        <rect width="100%" height="100%" pathLength="100"/>
        <rect width="100%" height="100%" pathLength="100"/>
      </svg>
      <i aria-hidden="true"/><BellRing className="notice-bell" size={16}/>
      <span>Hoa hồng sắp đổi</span><strong>{active.length} ngành</strong>
      <ChevronRight className="notice-arrow" size={14}/>
    </button>;
}
