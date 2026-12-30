import {createPortal} from 'react-dom';
import {CalendarDays, Settings, SprayCan, Leaf, Shirt, Laptop, ChartColumn} from 'lucide-react';
import VndAmountInput from '../wallet/TopUpAmountInput';
import { CircleHelp, FileText, ShieldCheck, Medal, Gem, Layers3 } from 'lucide-react';
import { PolicyFeedback } from './PolicyFeedback';
import { Modal } from '../ui/Modal';
import { authService } from '../../services/auth.service';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { NoticeSummary, RateComparison, policyTime } from './PolicyAlerts';
import { respondToPolicy } from '../../services/product-entry-policy.service';
import { toast } from '../../utils/toast';
import { Clock3, UserRound, RotateCcw, ChevronRight, CircleCheck, History, ArrowRight, Check, CalendarClock } from 'lucide-react';
import { PolicyHistoryView } from './PolicyHistoryView';
import { DateTimePicker } from '../common/DateTimePicker';
import './product-workspace.css';
import './commission-policy-settings.css';
import './policy-editor.css';
import './industry-policy.css';
import { useEffect, useRef, useState } from 'react';
import { adminPolicyQuery, getCategoryPolicyHistory, saveCategoryEntryPolicy, type CategoryEntryRow, type CategoryEntryValues } from '../../services/product-entry-policy.service';
const fields:[keyof Omit<CategoryEntryValues,'tierMultipliers'>,string][]=[['baseRate','Hoa hồng cơ bản (%)'],['shopApprovalMaxRate','Tối đa Shop & Vận hành tự duyệt (%)'],['adminCeilingRate','Trần tối đa Admin duyệt — KOL quan trọng (%)'],['maxVoucherRate','Mã ưu đãi tối đa (%)'],['maxMonthlyBonusRate','Ngân sách thưởng tháng (%)']];
const tiers=[['bronze','Đồng'],['silver','Bạc'],['gold','Vàng'],['diamond','Kim Cương']] as const;
function PolicyHelp({title, children}: {title:string; children:React.ReactNode}) {
  const [open,setOpen]=useState(false);
  return <>
    <button type="button" className="policy-help-trigger" aria-label={`Hướng dẫn về ${title}`} aria-haspopup="dialog" onClick={()=>setOpen(true)}>
      <CircleHelp size={17}/>
    </button>
    {open && <Modal isOpen title={title} maxWidth="md" onClose={()=>setOpen(false)}>
      <div className="space-y-3 text-sm font-normal leading-relaxed text-[#231D15]">{children}</div>
    </Modal>}
  </>;
}
function PolicyVersion({version,name}:{version:NonNullable<CategoryEntryRow['current'] | CategoryEntryRow['pending']>;name:string}){
  const waiting = 'effectiveAt' in version;
  const effectiveAt = waiting ? version.effectiveAt : version.updatedAt;
  const [open,setOpen]=useState(false);
  const actor=version.actorName?.trim()||'Chưa có thông tin';
  const format=(value:string)=>new Date(value).toLocaleString('vi-VN',{
    timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',hourCycle:'h23',
    day:'2-digit',month:'2-digit',year:'numeric'
  }).replace(/^(\d\d:\d\d),? /,'$1 · ');
  const published=version.publishedAt||effectiveAt;
  return <>
    {waiting ? <h3 className="schedule-heading"><CalendarDays size={19}/>Lịch áp dụng thù lao theo ngành hàng</h3> : <>
    <div className="version-cell"><span><Clock3 size={16}/>Cập nhật gần nhất</span><time dateTime={published}>{format(published)}</time></div>
    <div className="version-cell"><span><UserRound size={16}/>Người cập nhật</span><b title={actor}>{actor}</b></div>
    <div className="version-cell"><span>Trạng thái</span><b aria-live="polite"><CircleCheck size={16}/>Đang áp dụng</b></div>
    </>}
    {waiting ? <span className="schedule-status"><Clock3 size={15} aria-hidden="true"/>Chờ áp dụng</span> : <button type="button" className="version-open" aria-haspopup="dialog" onClick={()=>setOpen(true)}>Xem chi tiết <ChevronRight size={16}/></button>}
    {!waiting && open && <Modal isOpen title="Chính sách đang áp dụng" subtitle={name} maxWidth="md" onClose={()=>setOpen(false)}>
      <dl className="version-details">
        <div><dt>Người cập nhật</dt><dd>{actor}</dd></div>
        <div><dt>Cập nhật gần nhất</dt><dd>{format(published)}</dd></div>
        <div><dt>Áp dụng từ</dt><dd>{format(effectiveAt)}</dd></div>
        <div><dt>Lý do điều chỉnh</dt><dd>{version.reason?.trim()||'Chưa ghi nhận lý do điều chỉnh.'}</dd></div>
      </dl>
    </Modal>}
  </>;
}
function percentage(value:number|undefined){
  return value!=null&&Number.isFinite(value)?value.toLocaleString('vi-VN',{maximumFractionDigits:2})+'%':'—';
}
function reserve(v:CategoryEntryValues){
  return percentage(v.adminCeilingRate+v.maxVoucherRate+v.maxMonthlyBonusRate);
}
function RateInput({before,value,label,onChange,min=0,max=99.99,step=0.01}:{
  before?:number;value:number;label:string;onChange:(rate:number)=>void;min?:number;max?:number;step?:number;
}){
  const direction=before==null?'':value>before?'↑':value<before?'↓':'';
  return <>
    <span className="editor-before">{percentage(before)}</span>
    <span className="editor-input" data-direction={direction}>
      <input type="number" aria-label={label} required min={Number.isFinite(min)?min:undefined} max={Number.isFinite(max)?max:undefined} step={step}
        value={Number.isFinite(value)?value:''} onChange={e=>onChange(e.target.valueAsNumber)}/>
      <span aria-hidden>%</span>
    </span>
  </>;
}
export function CategoryEntryPolicySettings({ actions,compact = false,onHistoryToggle }: { actions?:HTMLDivElement|null;compact?: boolean;onHistoryToggle?:(open:boolean)=>void }) {
  const [amount,setAmount]=useState('100000');
  const [comparing,setComparing]=useState(false);
  const query=useQueryClient();
  const [date,setDate]=useState('');
  const editor=useRef<HTMLDivElement>(null);
  const calendarPortal=useRef(typeof document === 'undefined' ? null : document.body);
  const [withdraw,setWithdraw]=useState('');
  const [confirming,setConfirming]=useState(false);
  const [applyImmediately,setApplyImmediately]=useState(true);
  const { data: rows = [], isPending, isError, refetch } = useQuery(
    adminPolicyQuery(authService.getCurrentUser()?.id),
  );
  const [selected,setSelected]=useState(
    () => new URLSearchParams(window.location.search).get('category') || 'COSMETICS'
  );
  const [draft,setDraft]=useState<CategoryEntryValues|null>(null),[reason,setReason]=useState('');
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
  const [historyOpen,setHistoryOpen]=useState(false);
  const [panel,setPanel] = useState(0);
  const showLog = panel === 2 && !historyOpen;
  const [historyPage,setHistoryPage]=useState(1);
  const row=rows.find(item=>item.code===selected) ?? rows[0];
  const pageNumber=historyOpen ? historyPage : 1;
  const {data:history,isPending:historyBusy,isError:historyFailed,refetch:retryHistory}=useQuery({
    queryKey:['category-policy-history',authService.getCurrentUser()?.id,selected,row?.current?.version,row?.pending?.id,pageNumber],
    queryFn:()=>getCategoryPolicyHistory(selected,pageNumber),
    enabled: !!row && row.code===selected && (!!row.pending || historyOpen),
    staleTime:30000,
    refetchOnWindowFocus:false,
    retry:false,
  });
  const historyError=historyFailed?'Vui lòng thử lại. Dữ liệu chính sách đang nhập vẫn được giữ nguyên.':'';
  useEffect(()=>{onHistoryToggle?.(historyOpen);},[historyOpen,onHistoryToggle]);
  useEffect(() => {
    if (row && row.code !== selected) setSelected(row.code);
  }, [row, selected]);
  const minimum=row?.earliest?new Date(Date.parse(row.earliest)+7*3600000).toISOString().slice(0,10):'';
  const pending=row?.pending;
  const version=pending ?? row?.current;
  const summary=(v:CategoryEntryValues)=>[...fields.map(([key])=>v[key]),...tiers.map(([key])=>Math.round(v.baseRate*v.tierMultipliers[key]*10)/10)];
  const old=row?.baseline??row?.current;
  const currentRates=old?summary(old):[];
  const draftRates=draft?summary(draft):[];
  const allComparison=old&&draft?[...fields.map(([,label])=>label.replace(' (%)','')),...tiers.map(([,label])=>label)].map((label,i)=>{
    const before=currentRates[i],after=draftRates[i];
    return {label,before,after,delta:Number((after-before).toFixed(2))};
  }):[];
  // Hide redundant 'Hoa hồng cơ bản' row because Đồng IS the base rate.
  const comparison=allComparison.filter(c=>c.label!=='Hoa hồng cơ bản');
  const changes=comparison.filter(c=>Number.isFinite(c.delta)&&c.delta!==0);
  const increases=changes.filter(c=>c.delta>0).length;
  const unchanged=comparison.filter(c=>c.delta===0).length;
  const ready=comparison.length===8&&comparison.every(c=>Number.isFinite(c.delta));
  async function refresh(){
    void query.invalidateQueries({queryKey:['category-policy-history',authService.getCurrentUser()?.id,selected],refetchType:'none'});
    await load();
    void query.invalidateQueries({queryKey:['category-notices']});
    void query.invalidateQueries({queryKey:['store-entry-policy']});
    void query.invalidateQueries({queryKey:['commission-policy']});
    void query.invalidateQueries({queryKey:['admin-partner-rules']});
    void query.invalidateQueries({queryKey:['exception-category-rules']});
  }
  async function revoke(){
    if(!pending||busy)return;
    setBusy(true);setError('');
    try{await respondToPolicy(pending,withdraw.trim(),true);await refresh();setMessage('Đã thu hồi. Lần công bố tiếp theo phải chờ đủ một tháng hoặc chọn áp dụng ngay.');}
    catch{setError('Không thể thu hồi. Kiểm tra lại thời điểm áp dụng và tải lại.');}
    finally{setBusy(false);}
  }
  async function applyPendingNow(){
    if(!row||!pending?.after||busy)return;
    setBusy(true);setError('');setMessage('');
    const reasonText=pending.reason?.trim().length>=10?pending.reason.trim():`${pending.reason?.trim()||'Điều chỉnh khung ngành hàng'} — Áp dụng ngay bởi Admin`;
    try{
      await saveCategoryEntryPolicy(row.code,pending.after,row.current?.version??'unconfigured',reasonText,undefined,true);
      toast.success('Đã áp dụng chính sách ngành ngay',{id:`category-policy-save-${row.code}`,description:`${row.name} · Có hiệu lực ngay cho sản phẩm và thỏa thuận mới.`,duration:6000});
      await refresh();
      setMessage('Đã áp dụng chính sách ngay lập tức và thay thế lịch chờ trước đó.');
    }catch(e:any){
      const msg=e?.response?.data?.message;
      const detail=Array.isArray(msg)?msg.join(', '):msg||'Không thể áp dụng ngay chính sách đang chờ.';
      setError(detail);
      toast.error('Chưa áp dụng được chính sách',{id:`category-policy-save-${row.code}`,description:detail,duration:7000});
    }finally{setBusy(false);}
  }
  const tierRates=tiers.map(([key])=>draft?Math.round(draft.baseRate*draft.tierMultipliers[key]*10)/10:NaN);
  const tierLimit=draft&&Number.isFinite(draft.adminCeilingRate)&&Number.isFinite(draft.baseRate)?Math.min(draft.adminCeilingRate,draft.baseRate*2):undefined;
  const tierMinimum=draft&&Number.isFinite(draft.baseRate)?draft.baseRate:undefined;
  const validTiers=!!draft&&tierLimit!=null&&tierRates.every((rate,index)=>Number.isFinite(rate)&&rate>=draft.baseRate&&rate<=tierLimit&&(!index||rate>=tierRates[index-1]));
  const blocked = (!applyImmediately && !minimum) ? 'Chưa có ngày áp dụng hợp lệ.'
    : !validTiers ? 'Kiểm tra lại hoa hồng theo bậc.'
    : (draft && draft.shopApprovalMaxRate > draft.adminCeilingRate) ? 'Mức Shop & Vận hành tự duyệt không được vượt trần Admin.'
    : (draft && draft.adminCeilingRate > 50) ? 'Trần Admin duyệt tối đa 50%.'
    : row?.current && !changes.length ? 'Chưa thay đổi tỷ lệ nào. Hãy chỉnh ít nhất một mức so với chính sách hiện tại.'
    : '';
  const cannotPublish=!!blocked||reason.trim().length<10;
  async function load() {
    setError('');
    await refetch();
  }
  const nextActivation = Math.min(...rows.flatMap(item =>
    item.pending ? [Date.parse(item.pending.effectiveAt)] : [],
  ));
  useEffect(() => {
    if (!Number.isFinite(nextActivation)) return;
    const check = () => {
      if (Date.now() >= nextActivation) void refetch({ cancelRefetch: false });
    };
    check();
    const timer = setInterval(check, 5000);
    return () => clearInterval(timer);
  }, [nextActivation, refetch]);
  const initialRates = row?.current ?? row?.suggested;
  useEffect(() => {
    setDraft(initialRates ? {...initialRates, tierMultipliers: {...initialRates.tierMultipliers}} : null);
    setReason('');
    setDate('');
    setWithdraw('');
    setConfirming(false);
    setApplyImmediately(true);
  }, [row?.code, initialRates, pending?.id]);
  return <section className={`category-entry-settings ${historyOpen?'is-history-open':''}`} aria-label="Chính sách sản phẩm theo ngành">
    {actions&&createPortal(<>
    {row && draft && !pending && (
      <button type="button" className="pm-primary pm-policy-edit" disabled={busy} onClick={()=>{
        setHistoryOpen(false);
        requestAnimationFrame(()=>{
          editor.current?.scrollIntoView({block:'center'});
          editor.current?.querySelector('input')?.focus({preventScroll:true});
        });
      }}>
        <Settings size={16}/>{row.current ? 'Điều chỉnh chính sách' : 'Thiết lập chính sách'}
      </button>
    )}
    </>,actions)}
    {!compact&&<header><h3>Chính sách sản phẩm theo ngành</h3><p>Áp dụng khi thêm hoặc lưu lại sản phẩm. Giữ nguyên đơn cũ và các thỏa thuận đã ký.</p></header>}
    {!historyOpen&&!pending&&version&&<header className="industry-policy-heading">
      {compact&&<h2 className="flex items-center gap-2 font-semibold"><Layers3 size={18} className="text-[#B88E4F]" aria-hidden="true"/>Theo ngành hàng</h2>}
      {row&&version&&<div className="category-entry-context active-version">
      <PolicyVersion key={row.current?.version} version={version} name={row.name}/>
      </div>}
    </header>}
    <div className={compact ? 'pm-cards policy-metrics mb-0!' : 'category-entry-selector'}>
      {rows.map(item => {
        const Icon = ({COSMETICS:SprayCan, HEALTH:Leaf, FASHION:Shirt, ELECTRONICS:Laptop} as Record<string,typeof Layers3>)[item.code] ?? Layers3;
        const change = item.pending?.changes.find(entry => entry.label === 'Cơ bản' || entry.label === 'Đồng');
        const current = change && item.pending ? change.before : (item.current?.baseRate ?? item.baseline?.baseRate ?? change?.before);
        const changed = change && change.after !== current;
        return (
          <button key={item.code} type="button" aria-pressed={selected === item.code} disabled={busy}
            onClick={() => { if (selected !== item.code) {  setPanel(0); setHistoryPage(1); setSelected(item.code); } setMessage(''); }}>
            {compact ? <>
              <Icon aria-hidden="true"/>
              <span>{item.name}</span>
              <strong>
                {current == null ? '—' : percentage(current)}
                {changed && <> → <em className="not-italic text-[#955B0F]">{percentage(change.after)}</em></>}
              </strong>
              <small>{item.pending ? 'Chờ áp dụng' : item.current ? 'Đang áp dụng' : 'Mặc định ngành'}</small>
            </> : <>
              {item.name}
              <small>{item.pending ? 'Chờ áp dụng' : item.current ? 'Đang áp dụng' : 'Mặc định ngành'}</small>
            </>}
          </button>
        );
      })}
    </div>
    {isPending && <div className="industry-loading" role="status">Đang tải chính sách thù lao…</div>}
    {(error || isError)&&<p role="alert">{error || 'Không tải được chính sách mới nhất. '}<button type="button" onClick={()=>void load()}>Tải lại</button></p>}
    {message&&<p role="status">{message}</p>}
    {row&&<>
      {pending&&<section className="policy-pending">
        <div className="industry-schedule"><PolicyVersion key={pending.id} version={pending} name={row.name}/>
        <NoticeSummary notice={pending} actor={pending.actorName?.trim() || "Chưa có thông tin"}/></div>
        <div className="pending-columns">
        <div className="industry-rates">
          <h3><ChartColumn size={17}/>So sánh mức thù lao</h3>
          <RateComparison changes={pending.changes} dialog describeDelta/>
        </div>
        <div className="pending-decision">
        <div className="industry-switch" role="group" aria-label="Chi tiết chính sách">
          {['Thông tin','Phản ánh','Lịch sử'].map((title,index)=>
            <button type="button" key={title} aria-pressed={panel===index} onClick={()=>setPanel(index)}>
              {title}{index===1 && <small>{row.feedback?.length ?? 0}</small>}
            </button>)}
        </div>
        <div key={panel} className="industry-panel-content">
        {panel===0 && <div className="industry-info">
        <strong><FileText size={16}/>Lý do điều chỉnh</strong>
        <p>{pending.reason}</p>
        <div className="pending-rights"><ShieldCheck size={16}/>Quyền lợi hiện hành
  
        </div>
        <p>Mức hiện tại được giữ đến ngày áp dụng. Đơn hàng cũ và thỏa thuận đã ký giữ nguyên quyền lợi.</p>
        </div>}
        {panel===1 && <PolicyFeedback key={pending.id} policyId={pending.id} items={row.feedback??[]} refresh={refresh} disabled={busy||confirming}/>}
        {showLog && <div className="industry-log">
          {historyBusy ? 'Đang tải…' : historyError ? <button type="button" onClick={()=>void retryHistory()}>Thử tải lại lịch sử</button> :
            history?.rows.length ? history.rows.map(entry=><article key={entry.id}>
              <strong>{entry.revoked ? 'Đã thu hồi' : entry.pending ? 'Chờ áp dụng' : entry.isCurrent ? 'Đang áp dụng' : 'Đã thay thế'}</strong>
              <small>{policyTime(entry.publishedAt)} · {entry.actorName}</small>
              <p>{entry.reason}</p>
            </article>) : 'Chưa có lịch sử'}
          <button type="button" onClick={()=>{setHistoryPage(1);setHistoryOpen(true)}}>Xem toàn bộ lịch sử →</button>
        </div>}
        </div>
        <div className="pending-revoke">
          {!confirming && <><div className="policy-schedule flex flex-wrap gap-2">
            <button type="button" disabled={busy||!pending.after} onClick={applyPendingNow} className="product-primary flex-1 min-w-[170px] justify-center gap-1.5"><Check size={15}/>Áp dụng ngay bây giờ</button>
            <button type="button" disabled={busy} onClick={()=>setConfirming(true)} className="industry-withdraw"><RotateCcw size={15}/>Thu hồi quyết định</button>
          </div>
          <p className="m-0 mt-1.5 text-[11px] text-[#7D715E]">Muốn chỉnh bộ tỷ lệ mới? Thu hồi lịch chờ này hoặc áp dụng ngay rồi cập nhật phiên bản tiếp theo.</p></>}
          <div className="pending-revoke-form" aria-hidden={!confirming}>
            <textarea className="notice-message" disabled={!confirming} value={withdraw} onChange={e=>setWithdraw(e.target.value)} maxLength={1000} placeholder="Lý do thu hồi (ít nhất 5 ký tự)" aria-label="Lý do thu hồi"/>
            <div className="policy-schedule">
              <button type="button" disabled={!confirming||busy} onClick={()=>setConfirming(false)}>Quay lại</button>
              <button type="button" disabled={!confirming||busy||withdraw.trim().length<5} onClick={revoke}>Xác nhận thu hồi và thông báo</button>
            </div>
          </div>
        </div>
        </div></div>
      </section>}
      {!pending&&draft&&<form onSubmit={async event=>{event.preventDefault();if(busy||cannotPublish)return;setBusy(true);setError('');setMessage('');try{await saveCategoryEntryPolicy(row.code,draft,row.current?.version??'unconfigured',reason,applyImmediately?undefined:(date||undefined),applyImmediately);toast.success(applyImmediately?'Đã áp dụng chính sách ngành ngay':'Đã công bố chính sách ngành',{id:`category-policy-save-${row.code}`,description:`${row.name} · ${applyImmediately?'Có hiệu lực ngay cho sản phẩm và thỏa thuận mới.':'Đã lên lịch áp dụng.'} Đơn cũ và thỏa thuận đã ký giữ nguyên.`,duration:6000});await refresh();setMessage(applyImmediately?'Đã lưu và áp dụng ngay cho các sản phẩm và thỏa thuận mới.':'Đã công bố và gửi thông báo. Mức hiện hành vẫn được giữ trong thời gian chờ.');}catch(e:any){const message=e?.response?.data?.message;const detail=Array.isArray(message)?message.join(', '):message||'Hãy kiểm tra tỷ lệ và tải lại nếu chính sách vừa thay đổi.';setError(detail);toast.error('Chưa lưu được chính sách ngành',{id:`category-policy-save-${row.code}`,description:detail,duration:7000});}finally{setBusy(false);}}}>
        <fieldset disabled={busy} className="policy-editor"><div ref={editor} className="category-entry-editor">
          <section className="category-entry-rates">
            <h4>Mức hoa hồng & ngân sách<PolicyHelp title="Mức hoa hồng & ngân sách"><p><b>2 mốc phê duyệt độc lập:</b> Mốc 1 là tỷ lệ tối đa <b>Shop & Vận hành tự duyệt</b>. Mốc 2 là trần tối đa <b>Admin duyệt cho KOL quan trọng</b> (25% là mức gợi ý cơ bản; Admin có thể nâng lên như 30% cho ngành đặc biệt, tối đa 50%).</p><p>Tổng khoản tính trước gồm trần Admin, mã ưu đãi tối đa và ngân sách thưởng tháng.</p></PolicyHelp></h4>
            <div className="edit-line edit-heading"><span>Thiết lập</span><span>Hiện tại</span><span>Mức mới</span></div>
            <div className="category-entry-fields">
              {fields.map(([key,label],i)=>key==='baseRate'?null:<div className="edit-line category-rate-row" key={key}>
                <span>{label.replace(' (%)','')}</span>
                <RateInput label={label} before={currentRates[i]} value={draft[key]} max={key==='shopApprovalMaxRate'?draft.adminCeilingRate:key==='adminCeilingRate'?50:key==='maxVoucherRate'?20:99.99} onChange={value=>setDraft({...draft,[key]:value})}/>
              </div>)}
            </div>
            <div className="edit-line edit-total"><span>Tổng khoản tính trước</span><span>{old?reserve(old):'—'}</span><b>{reserve(draft)}</b></div>
          </section>
          <section className="category-entry-tiers">
            <h4>Hoa hồng của từng bậc CTV<PolicyHelp title="Hoa hồng của từng bậc CTV"><p>Nhập từ {tierMinimum??'—'}% đến {tierLimit??'—'}%. Bậc sau không được thấp hơn bậc trước. Đổi mức cơ bản sẽ tính lại các bậc.</p><p>Ví dụ, với mức 13%, CTV nhận 13.000đ trên 100.000đ doanh số.</p><p>Thỏa thuận độc quyền là mức riêng, không cộng thêm hoa hồng theo bậc.</p></PolicyHelp></h4>
            <div className="edit-line edit-heading"><span>Bậc CTV</span><span>Hiện tại</span><span>Mức mới</span><span>Thù lao dự kiến</span></div>
            <div className="category-entry-fields">
              {tiers.map(([key,label],i)=>{
                const Icon=key==='diamond'?Gem:Medal;
                return <div className="edit-line category-tier-row" key={key}>
                  <span><Icon size={16} aria-hidden/>{label}</span>
                  <RateInput
                    label={`Hoa hồng bậc ${label} (%)`}
                    before={currentRates[fields.length+i]}
                    value={tierRates[i]}
                    min={key==='bronze'?0:tierMinimum}
                    max={key==='bronze'?draft.adminCeilingRate:tierLimit}
                    step={0.1}
                    onChange={value=>{
                      if(key==='bronze'){
                        const nextBase=value;
                        const prevSilver=tierRates[1],prevGold=tierRates[2],prevDiamond=tierRates[3];
                        const toMult=(r:number)=>nextBase>0&&Number.isFinite(r)?Math.max(1,Math.round(r/nextBase*1e6)/1e6):1;
                        setDraft({
                          ...draft,
                          baseRate:nextBase,
                          tierMultipliers:{
                            bronze:1,
                            silver:toMult(prevSilver),
                            gold:toMult(prevGold),
                            diamond:toMult(prevDiamond),
                          },
                        });
                      } else {
                        setDraft({...draft,tierMultipliers:{...draft.tierMultipliers,[key]:draft.baseRate>0?Math.round(value/draft.baseRate*1e6)/1e6:NaN}});
                      }
                    }}
                  />
                  <strong>{amount&&Number.isFinite(tierRates[i])?Math.round(Number(amount)*Math.round(tierRates[i]*10)/1000).toLocaleString('vi-VN')+' ₫':'—'}</strong>
                </div>;
              })}
            </div>
            <label className="simulation">Giá trị đơn hàng mô phỏng
              <VndAmountInput aria-label="Giá trị đơn hàng mô phỏng" value={amount} digitLimit={12} onAmountChange={setAmount}
                onKeyDown={e=>{if(e.key==='Enter')e.preventDefault()}}/> ₫
            </label>
            {!validTiers&&<p className="category-tier-error" role="alert">Kiểm tra giới hạn và thứ tự tỷ lệ các bậc.</p>}
          </section>
        </div>
        <div className="edit-counts">
          <span>Tiêu chí thay đổi <b>{changes.length}/8</b></span>
          <span>Tăng <b>↑ {increases}</b></span><span>Giảm <b>↓ {changes.length-increases}</b></span>
          <span>Giữ nguyên <b>{unchanged}</b></span>
          {row.current&&<button className="version-reset" type="button" disabled={busy} onClick={()=>{
            setDraft({...row.suggested,tierMultipliers:{...row.suggested.tierMultipliers}});
            setMessage('Đã điền lại mức gợi ý. Kiểm tra lại trước khi công bố.');
          }}><RotateCcw size={14}/>Điền lại mức gợi ý</button>}
          <button type="button" disabled={!ready} onClick={()=>setComparing(true)}>Xem so sánh đầy đủ <ChevronRight size={15}/></button>
        </div>
        {comparing&&<Modal isOpen stickyHeader maxWidth="2xl" title="So sánh chính sách" subtitle={row.name} onClose={()=>setComparing(false)}>
          <div className="pending-columns edit-compare"><RateComparison changes={comparison} dialog/></div>
        </Modal>}
        <div className="edit-publication">
        <div className="policy-schedule policy-effective-date">
          <div className="policy-date-field">
            <div className="edit-notice">Thời điểm áp dụng <PolicyHelp title="Thời điểm áp dụng"><p>Chọn <b>Áp dụng ngay</b> để khung thù lao mới có hiệu lực lập tức cho sản phẩm và thỏa thuận mới, hoặc <b>Lên lịch (≥ 1 tháng)</b> để thông báo trước ít nhất 1 tháng cho đội ngũ CTV & Shop.</p></PolicyHelp></div>
            <div className="commission-schedule-mode mb-1.5" role="group" aria-label="Cách áp dụng chính sách ngành">
              <button type="button" aria-pressed={applyImmediately} disabled={busy} onClick={() => setApplyImmediately(true)}><Check size={15}/>Áp dụng ngay</button>
              <button type="button" aria-pressed={!applyImmediately} disabled={busy} onClick={() => setApplyImmediately(false)}><CalendarClock size={15}/>Lên lịch</button>
            </div>
            {applyImmediately ? (
              <p className="text-[11px] leading-relaxed text-[#795A2D] m-0">Có hiệu lực ngay sau khi lưu cho sản phẩm và thỏa thuận mới.</p>
            ) : (
              <DateTimePicker mode="date" compact required earliestShortcut
                popoverPortalRef={calendarPortal}
                aria-label="Ngày áp dụng" popoverTitle="Chọn ngày áp dụng"
                popoverClassName="policy-calendar" placeholder="Chọn ngày"
                disabled={busy || !minimum} minDateTime={minimum}
                value={date || minimum} onChange={setDate} />
            )}
          </div>
        </div>
        <div className="category-entry-publish"><label><span>Lý do điều chỉnh <b>*</b></span><textarea required minLength={10} maxLength={1000} value={reason} onChange={event=>setReason(event.target.value)} placeholder="Ví dụ: Điều chỉnh hoa hồng ngành mỹ phẩm cho quý mới…"/></label><small>{reason.length}/1000 · Tối thiểu 10 ký tự</small></div>
        </div>
        <footer className="category-entry-save">
          <span role="status" id="policy-publish-status">{blocked}</span>
          <div className="policy-publish-actions">
            <button type="submit" className="product-primary" aria-describedby="policy-publish-status" disabled={cannotPublish}>{busy?(applyImmediately?'Đang áp dụng…':'Đang công bố…'):(applyImmediately?'Áp dụng ngay':'Công bố và thông báo')}</button>
            <PolicyHelp title="Áp dụng & thông báo"><p>Đơn cũ và thỏa thuận đã ký luôn giữ nguyên tỷ lệ đã chốt. Chọn <b>Áp dụng ngay</b> để hiệu lực tức thì hoặc <b>Lên lịch</b> nếu cần báo trước tối thiểu 1 tháng.</p></PolicyHelp>
          </div>
        </footer></fieldset>
      </form>}
      {(!actions || (!pending && row.current))&&<div className="commission-history-bar category-policy-history-bar"><div><History size={18}/><div><strong>Lịch sử chính sách ngành</strong><small>Xem các lần lưu của {row.name}</small></div></div><button type="button" onClick={()=>{setHistoryPage(1);setHistoryOpen(true);}}>Xem lịch sử<ArrowRight size={14}/></button></div>}
    </>}
    {historyOpen&&row&&<PolicyHistoryView title="Lịch sử chính sách ngành" scope={row.name} total={history?.total??0} page={historyPage} pageSize={10} onPage={page=>{setHistoryPage(page);}} onClose={()=>setHistoryOpen(false)} loading={historyBusy} error={historyError} onRetry={()=>void retryHistory()} entries={(history?.rows??[]).map(entry=>({id:entry.id,publishedAt:entry.publishedAt,effectiveAt:entry.effectiveAt??entry.publishedAt,reason:[entry.reason,entry.revoked&&('Thu hồi bởi '+entry.revoked.by+' · '+policyTime(entry.revoked.at)+' · '+entry.revoked.reason),...(entry.feedback??[]).flatMap(f=>[f,...(f.history??[])].map((v,i)=>(i?'Bản trước':'Phản ánh')+' · '+f.author+' · '+policyTime(v.at)+' · '+v.message))].filter(Boolean).join('\n'),actorName:entry.actorName,initial:entry.before===null,status:entry.revoked?'Đã thu hồi':entry.pending?'Chờ áp dụng':entry.isCurrent?'Đang áp dụng':'Đã thay thế',values:[...fields.map(([key,label])=>({label:label.replace(' (%)',''),value:entry.after[key],before:entry.before?.[key]})),...tiers.map(([key,label])=>({group:'tiers' as const,label:`Bậc ${label}`,value:Math.round(entry.after.baseRate*entry.after.tierMultipliers[key]*10)/10,before:entry.before?Math.round(entry.before.baseRate*entry.before.tierMultipliers[key]*10)/10:undefined}))]}))}/>}

  </section>;
}
