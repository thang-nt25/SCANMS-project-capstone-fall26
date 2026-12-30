import { toast } from '../../utils/toast';
import { CalendarClock, Clock3, Check, ArrowRight, History, RefreshCw } from 'lucide-react';
import { DateTimePicker } from '../common/DateTimePicker';
import { PolicyHistoryView } from './PolicyHistoryView';
import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getCommissionAdministration, publishCommissionPolicy, type CommissionAdministration, type CommissionPolicy } from '../../services/commission-policy.service';
import './commission-policy-settings.css';

const tiers = [['bronze', 'Đồng'], ['silver', 'Bạc'], ['gold', 'Vàng'], ['diamond', 'Kim Cương']] as const;
const dateLabel = (date: string) => new Date(date).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const vietnamClock = () => new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh', hourCycle: 'h23' }));
const wallDate = (value: Date) => { const pad = (n: number) => String(n).padStart(2, '0'); return `${value.getFullYear()}-${pad(value.getMonth()+1)}-${pad(value.getDate())}T${pad(value.getHours())}:${pad(value.getMinutes())}`; };
export function CommissionPolicySettings({onHistoryToggle}:{onHistoryToggle?:(open:boolean)=>void}={}) {
  const client = useQueryClient();
  const [data, setData] = useState<CommissionAdministration | null>(null);
  const [draft, setDraft] = useState<CommissionPolicy | null>(null);
  const [date, setDate] = useState('');
  const [scheduled, setScheduled] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  useEffect(()=>{onHistoryToggle?.(historyOpen);},[historyOpen,onHistoryToggle]);
  const [historyPage, setHistoryPage] = useState(1);
  const pickerPortal = useRef<HTMLElement | null>(null);
  useEffect(() => { pickerPortal.current = document.body; }, []);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  async function load() {
    try { const result = await getCommissionAdministration(); setData(result); setDraft(result.history[0]?.after ?? result.current); setError(''); }
    catch { setError('Chưa tải được chính sách. Vui lòng thử lại.'); }
  }
  useEffect(() => { void load(); }, []);
  const valid = draft && [draft.baseRate, draft.approvalThreshold, draft.maxRate, ...Object.values(draft.tierBonuses)].every(n => Number.isFinite(n) && n >= 0 && n < 100 && Math.abs(n * 100 - Math.round(n * 100)) < 1e-7)
    && draft.maxRate > 0 && draft.approvalThreshold >= draft.baseRate && draft.approvalThreshold <= draft.maxRate
    && tiers.every(([key], index) => Math.round(draft.baseRate * 100) + Math.round(draft.tierBonuses[key] * 100) <= Math.round(draft.maxRate * 100) && (!index || draft.tierBonuses[key] >= draft.tierBonuses[tiers[index - 1][0]]));
  const historyPages = Math.max(1, Math.ceil((data?.history.length ?? 0) / 3));
  const safeHistoryPage = Math.min(historyPage, historyPages);
  const historyRows = data?.history.slice((safeHistoryPage - 1) * 3, safeHistoryPage * 3) ?? [];
  const pendingCount=data?.history.filter(row=>Date.parse(row.effectiveAt)>Date.now()).length??0;
  const effectiveInstant = scheduled && date ? new Date(`${date}+07:00`).getTime() : null;
  const dateValid = !scheduled || (effectiveInstant != null && Number.isFinite(effectiveInstant) && effectiveInstant >= Date.now() - 120000);
  async function save(event: React.FormEvent) {
    event.preventDefault(); if (!data || !draft || !valid || !dateValid || lock.current) return;
    lock.current = true; setBusy(true); setError(''); setMessage('');
    try {
      await publishCommissionPolicy({ ...draft, effectiveAt: scheduled && effectiveInstant != null ? new Date(effectiveInstant).toISOString() : new Date().toISOString(), reason: reason.trim(), expectedVersion: data.version });
      toast.success(scheduled?'Đã lưu lịch áp dụng chính sách':'Đã lưu chính sách chung',{id:'commission-policy-save',description:scheduled&&effectiveInstant!=null?`Áp dụng từ ${dateLabel(new Date(effectiveInstant).toISOString())} · Giờ Việt Nam.`:'Có hiệu lực sau khi lưu. Đơn cũ giữ nguyên.',duration:6000});
      await load(); setReason(''); setDate(''); setScheduled(false); setMessage('Đã lưu chính sách. Đơn mới áp dụng từ thời điểm hiệu lực.');
      void client.invalidateQueries({ queryKey: ['commission-policy'] });
    } catch (err: any) { const message=err?.response?.data?.message || err?.message || 'Vui lòng thử lại.';const detail=Array.isArray(message)?message.join(', '):message;setError(detail);toast.error('Chưa lưu được chính sách',{id:'commission-policy-save',description:detail,duration:7000}); }
    finally { lock.current = false; setBusy(false); }
  }
  return <div className={`commission-settings ${historyOpen?'is-history-open':''}`}>
    {error && <p role="alert" className="commission-error">{error} {!data && <button type="button" onClick={() => void load()}>Thử lại</button>}</p>}
    {!data && !error && <p role="status">Đang tải chính sách…</p>}
    {message && <p role="status" className="commission-notice">{message}</p>}
    {data && draft && <form onSubmit={save}>
      {data.history[0] && Date.parse(data.history[0].effectiveAt) > Date.now() && <p className="commission-notice">Có chính sách chờ hiệu lực lúc <b>{dateLabel(data.history[0].effectiveAt)}</b>. Nếu thêm phiên bản tiếp theo, chọn thời điểm sau mốc này.</p>}
      <div className="commission-columns">
        <section><h3>Tỷ lệ chung</h3>{([['baseRate', 'Thù lao cơ sở'], ['approvalThreshold', 'Ngưỡng cửa hàng tự duyệt'], ['maxRate', 'Trần tổng thù lao']] as const).map(([key, label]) => <label key={key}>{label}<span className="commission-input"><input aria-label={label} type="number" min="0" max="99.99" step="0.01" required value={Number.isNaN(draft[key]) ? '' : draft[key]} onChange={e => setDraft({ ...draft, [key]: e.target.value === '' ? NaN : Number(e.target.value) })}/><span>%</span></span></label>)}<p>Thỏa thuận vượt ngưỡng cửa hàng cần Quản trị duyệt. Thỏa thuận độc quyền không cộng dồn với bậc.</p></section>
        <section><h3>Phần cộng theo bậc CTV</h3><div className="commission-tier-head"><span>Bậc CTV</span><span>Phần cộng</span><span>Tổng tiêu chuẩn</span></div>{tiers.map(([key, label]) => <div className="commission-tier-row" key={key}><label htmlFor={`bonus-${key}`}>{label}{key==='bronze' && <small className="block text-[10px] font-normal text-[#7D715E]">Mặc định = cơ sở</small>}</label><span className="commission-input"><input id={`bonus-${key}`} type="number" min="0" max="99.99" step="0.01" required readOnly={key==='bronze'} disabled={key==='bronze'} value={key==='bronze' ? 0 : (Number.isNaN(draft.tierBonuses[key]) ? '' : draft.tierBonuses[key])} onChange={e => setDraft({ ...draft, tierBonuses: { ...draft.tierBonuses, [key]: e.target.value === '' ? NaN : Number(e.target.value) } })}/><span>%</span></span><strong>{Number.isFinite(draft.baseRate + (key==='bronze' ? 0 : draft.tierBonuses[key])) ? +(draft.baseRate + (key==='bronze' ? 0 : draft.tierBonuses[key])).toFixed(2) : '—'}%</strong></div>)}<p>Tổng tiêu chuẩn = cơ sở (bậc Đồng) + phần cộng theo bậc.</p></section>
      </div>
      {!valid && <p className="commission-error">Ngưỡng duyệt phải nằm giữa cơ sở và trần. Phần cộng tăng dần theo bậc; tổng từng bậc không vượt trần. Tỷ lệ từ 0 đến dưới 100%, tối đa 2 số thập phân.</p>}
      <section className="commission-publish">
        <div className="commission-schedule">
          <div className="policy-schedule-heading"><h3><CalendarClock size={17}/>Thời điểm áp dụng</h3><button type="button" className="policy-schedule-history" aria-label="Xem lịch áp dụng đã lưu" onClick={()=>{setHistoryPage(1);setHistoryOpen(true);}}><Clock3 size={13}/>{pendingCount?`${pendingCount} lịch chờ`:'Xem lịch'}<ArrowRight size={13}/></button></div>
          <div className="commission-schedule-mode" role="group" aria-label="Cách áp dụng chính sách">
            <button type="button" aria-pressed={!scheduled} onClick={() => setScheduled(false)}><Check size={15}/>Áp dụng ngay</button>
            <button type="button" aria-pressed={scheduled} onClick={() => setScheduled(true)}><CalendarClock size={15}/>Lên lịch</button>
          </div>
          {scheduled ? <><DateTimePicker id="commission-effective-date" aria-label="Chọn ngày giờ hiệu lực" value={date} onChange={setDate} compact popoverClassName="commission-calendar-popover" popoverTitle="Ngày giờ hiệu lực · Việt Nam" placeholder="dd/mm/yyyy · HH:mm" getCurrentDate={vietnamClock} minDateTime={wallDate(vietnamClock())} popoverPortalRef={pickerPortal} className="commission-date-picker"/><small>Giờ Việt Nam (UTC+7) · Định dạng 24 giờ</small></> : <p className="commission-immediate">Có hiệu lực sau khi lưu thành công.</p>}
          {scheduled && date && !dateValid && <small className="commission-error">Chọn ngày giờ hiệu lực từ hiện tại trở đi.</small>}
        </div>
        <label className="commission-reason">Lý do thay đổi <span>*</span><textarea required minLength={10} maxLength={1000} value={reason} onChange={e => setReason(e.target.value)} placeholder="Nêu lý do điều chỉnh chính sách…"/><small><span>Ít nhất 10 ký tự</span><span>{reason.length}/1000</span></small></label>
      </section>
      <footer className="commission-save-row"><span>Áp dụng cho đơn mới · Giữ nguyên tiền đơn cũ</span><button className="commission-primary" type="submit" disabled={busy || !valid || !dateValid || reason.trim().length < 10}>{busy ? 'Đang lưu…' : 'Lưu chính sách'}</button></footer>
      <div className="commission-history-bar"><div><History size={18}/><div><strong>Lịch sử chính sách <span className="policy-count">{data.history.length} lần lưu</span>{pendingCount>0&&<em>{pendingCount} chờ áp dụng</em>}</strong><small>{data.history.length ? `Lần lưu gần nhất: ${dateLabel(data.history[0].publishedAt)}` : 'Đang dùng chính sách khởi tạo'}</small></div></div><div><button type="button" className="commission-refresh" aria-label="Tải lại chính sách" onClick={() => void load()} disabled={busy}><RefreshCw size={15}/></button><button type="button" onClick={() => { setHistoryPage(1); setHistoryOpen(true); }}>Xem lịch sử</button></div></div>
        </form>}
    {historyOpen && data && <PolicyHistoryView title="Lịch sử chính sách thù lao" scope="Chính sách chung" total={data.history.length} page={safeHistoryPage} pageSize={3} onPage={setHistoryPage} onClose={()=>setHistoryOpen(false)} entries={historyRows.map(row=>{
      const index=data.history.indexOf(row),before=row.before??data.history[index+1]?.after;
      return {id:row.id,publishedAt:row.publishedAt,effectiveAt:row.effectiveAt,reason:row.reason,
        status:Date.parse(row.effectiveAt)>Date.now()?'Chờ áp dụng':row.id===data.current.version?'Đang áp dụng':'Đã thay thế',
        values:[{label:'Hoa hồng cơ bản',value:row.after.baseRate,before:before?.baseRate},{label:'Cửa hàng tự duyệt tối đa',value:row.after.approvalThreshold,before:before?.approvalThreshold},{label:'Hoa hồng tối đa',value:row.after.maxRate,before:before?.maxRate},...tiers.map(([key,label])=>({group:'tiers' as const,label:`Bậc ${label} · tổng hoa hồng`,value:+(row.after.baseRate+row.after.tierBonuses[key]).toFixed(2),before:before?+(before.baseRate+before.tierBonuses[key]).toFixed(2):undefined}))]};
    })}/>}

  </div>;
}
