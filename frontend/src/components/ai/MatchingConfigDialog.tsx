import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { History, Settings2, RotateCcw, Save } from 'lucide-react';
import { Modal } from '../ui/Modal';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { matchingAxes, matchingPresets, potentialAxes } from './matching-settings';
import { MatchingHelp } from './MatchingHelp';
import { fmtScore, reachEquation } from './ScoreExplanation';
import './matching-config.css';

type FormulaParams = {
  halfLifeDays: number;
  priorClicks: number;
  fallbackConversion: number;
  conversionScale: number;
  priceSigma: number;
  smoothingOrders: number;
  specialtyShare: number;
  industryWeightCap: number;
  coldStartNeutralTrust: number;
  minOrdersForPerformance: number;
  useEntropyWeights: boolean;
  usePureTopsis: boolean;
};
const defaultFormula: FormulaParams = {
  halfLifeDays: 45,
  priorClicks: 50,
  fallbackConversion: 0.03,
  conversionScale: 0.05,
  priceSigma: 0.7,
  smoothingOrders: 5,
  specialtyShare: 0.6,
  industryWeightCap: 0.65,
  coldStartNeutralTrust: 78,
  minOrdersForPerformance: 5,
  useEntropyWeights: false,
  usePureTopsis: true,
};
const formulaFields: Array<{ key: keyof Omit<FormulaParams, 'useEntropyWeights' | 'usePureTopsis'>; label: string; hint: string; step: number; min: number; max: number }> = [
  { key: 'halfLifeDays', label: 'Chu kỳ bán rã doanh số (ngày)', hint: 'Mỹ phẩm ~45 ngày; Gia dụng ~90–120 ngày', step: 1, min: 7, max: 365 },
  { key: 'priorClicks', label: 'Số click ảo làm mượt CR', hint: 'Độ mạnh prior Beta-Binomial', step: 1, min: 5, max: 500 },
  { key: 'fallbackConversion', label: 'CR mặc định (tỷ lệ 0–1)', hint: 'Dùng khi chưa có lịch sử click toàn hệ thống', step: 0.005, min: 0.001, max: 0.5 },
  { key: 'conversionScale', label: 'Ngưỡng quy đổi điểm CR', hint: 'Mức CR tương ứng ~63 điểm (0.08 = 8%)', step: 0.005, min: 0.01, max: 0.5 },
  { key: 'priceSigma', label: 'Độ rộng khớp giá (Sigma)', hint: 'Càng lớn càng nới rộng biên giá chấp nhận', step: 0.05, min: 0.15, max: 3 },
  { key: 'smoothingOrders', label: 'Hệ số làm mượt doanh số ngành', hint: 'Số đơn chuẩn để chuyển dần từ bio → doanh số', step: 1, min: 1, max: 50 },
  { key: 'specialtyShare', label: 'Tỷ trọng ngành chuyên môn', hint: 'Phần trăm specialty so với text ngữ nghĩa', step: 0.05, min: 0, max: 1 },
  { key: 'industryWeightCap', label: 'Trần doanh số thật cùng ngành', hint: 'Mặc định 0.65 (65% bán thật thắng bio tự viết)', step: 0.05, min: 0.1, max: 0.9 },
  { key: 'coldStartNeutralTrust', label: 'Điểm Tin cậy trung tính CTV mới', hint: 'Mặc định 78 (chưa có đơn ≠ 100/100)', step: 1, min: 50, max: 90 },
  { key: 'minOrdersForPerformance', label: 'Ngưỡng đơn sang Hiệu suất', hint: 'Số đơn hợp lệ tối thiểu trong 365 ngày', step: 1, min: 1, max: 50 },
];
type Config = {
  performance:number[][];
  potential:number[][];
  bands:number[][];
  formula?: Partial<FormulaParams>;
  byStore?: Record<string, Partial<Omit<Config, 'byStore'>>>;
};
export type Policy = {revision:number; config:Config; defaults:Config};
type Version = {revision:number; config:Config; previous:Config|null; editor:string|null; createdAt:string};
const url = '/ai/matching-config';
export async function readPolicy<T = Policy>(path = ''):Promise<T> {
  const res:any = await api.get(url+path,{headers:{'x-skip-cache':'1'}});
  return res.data?.data ?? res.data ?? res;
}
export function toBands(rows:number[][]):[number,number][] {
  return rows.map(([end,max],i)=>{
    const [start,min]=rows[i-1] ?? [0,0];
    return [end,(end-start)/(max-min)];
  });
}
export function policyPresets(config:Config,cold:boolean) {
  return matchingPresets.map((goal,i)=>{
    const [semantic,conversion,priceFit,social,trust]=config.performance[i];
    const [content,reach,reliability]=config.potential[i];
    return {...goal,weights:cold ? {semantic:content+reach,conversion:0,priceFit:0,social:0,trust:reliability}
      : {semantic:semantic+social,conversion,priceFit,social:0,trust}};
  });
}
const tabs = {performance:'CTV có hiệu suất',potential:'CTV mới',formula:'Tham số công thức',history:'Lịch sử'};
const sections = ['performance','potential','bands'] as const;
const fmt=(value:number)=>value.toLocaleString('vi-VN',{maximumFractionDigits:4});
const total=(row:number[])=>row.reduce((a,b)=>a+b,0);

function BandHelp({rows,valid}:{rows:number[][];valid:boolean}) {
  const bands=toBands(rows);
  return <MatchingHelp wide title="Cách tính điểm theo dõi">
    <p><strong>F</strong> là tổng lượt theo dõi đã khai báo sau khi loại kênh trùng.</p>
    <p>Lượt cho 1 điểm = chênh lệch lượt theo dõi ÷ chênh lệch điểm giữa hai mốc.</p>
    {valid ? <>
      <table aria-label="Công thức theo từng khoảng">
        <thead><tr><th>Lượt theo dõi</th><th>Lượt / +1</th><th>Công thức</th><th>Điểm</th></tr></thead>
        <tbody>{bands.map(([end,step],i)=>{
          const [start,min]=rows[i-1] ?? [0,0];
          const divisor=Number.isInteger(step) ? fmt(step) : `(${fmt(end-start)} ÷ ${rows[i][1]-min})`;
          return <tr key={end}>
            <td>{fmt(i ? start+1 : 0)}–{fmt(end)}</td><td>{fmtScore(step,6)}</td>
            <td>{i ? `${min} + (F − ${fmt(start)})` : 'F'} ÷ {divisor}</td>
            <td>{min}–{rows[i][1]}</td>
          </tr>;
        })}
        <tr><td>Trên {fmt(rows[rows.length-1][0])}</td><td>—</td><td>Tối đa 100</td><td>100</td></tr>
        </tbody>
      </table>
      <div className="mp-examples"><strong>Ví dụ theo các mốc đang nhập</strong>
        {[3200,83000].map(n=><div key={n}>{reachEquation(n,bands)}</div>)}
      </div>
      <p>Điểm theo dõi chỉ là một phần của điểm phù hợp. Hệ thống giữ phần lẻ khi tính và hiển thị điểm với tối đa 2 chữ số thập phân.</p>
    </> : <p>Hãy nhập các mốc tăng dần và kết thúc ở 100 điểm để xem công thức.</p>}
  </MatchingHelp>;
}
function changes(before:Config,after:Config) {
  return sections.flatMap(key=>after[key].flatMap((row,i)=>row.flatMap((n,j)=>{
    const old=before[key][i]?.[j];
    if(n===old)return [];
    const field=key==='bands' ? `Mốc ${i+1} · ${j?'điểm':'lượt theo dõi'}`
      : `${tabs[key]} · ${matchingPresets[i].label} · ${(key==='performance'?matchingAxes:matchingAxes.filter(a=>a.key!=='conversion'&&a.key!=='priceFit'))[j].label}`;
    const unit=key==='bands'?'':'%';
    return [`${field} · ${old == null ? "—" : fmt(old)}${unit} → ${fmt(n)}${unit}`];
  })));
}
function formulaDiff(before:Config,after:Config) {
  const b={...defaultFormula,...(before.formula??{})};
  const a={...defaultFormula,...(after.formula??{})};
  const lines:string[]=[];
  for(const f of formulaFields) if(b[f.key]!==a[f.key]) lines.push(`${f.label} · ${b[f.key]} → ${a[f.key]}`);
  if(b.usePureTopsis!==a.usePureTopsis) lines.push(`TOPSIS thuần · ${b.usePureTopsis?'Bật':'Tắt'} → ${a.usePureTopsis?'Bật':'Tắt'}`);
  if(b.useEntropyWeights!==a.useEntropyWeights) lines.push(`Shannon Entropy · ${b.useEntropyWeights?'Bật':'Tắt'} → ${a.useEntropyWeights?'Bật':'Tắt'}`);
  return lines;
}

function policyChanges(before:Config,after:Config) {
  const lines=[...changes(before,after),...formulaDiff(before,after)];
  for(const id of new Set([...Object.keys(before.byStore??{}),...Object.keys(after.byStore??{})])){
    const previous=before.byStore?.[id], next=after.byStore?.[id];
    if(JSON.stringify(previous)===JSON.stringify(next)) continue;
    const overrides=[...changes({...before,...previous},{...after,...next}),
      ...formulaDiff({...before,formula:{...before.formula,...previous?.formula}},
                   {...after,formula:{...after.formula,...next?.formula}})];
    lines.push(...(overrides.length?overrides:['Thay đổi cấu hình riêng']).map(line=>'Cửa hàng '+id+' · '+line));
  }
  return lines;
}

export function MatchingConfigDialog({initial,onClose,onSave}:{initial:Policy;onClose:()=>void;onSave:(data:Policy)=>void}) {
  const [original]=useState(initial);
  const normalizeDraft = (cfg: Config): Config => ({
    ...cfg,
    performance: cfg.performance.map(([sem, conv, price, soc, trust]) => [sem + soc, conv, price, 0, trust]),
    potential: cfg.potential.map(([sem, soc, trust]) => [sem + soc, 0, trust]),
    formula: { ...defaultFormula, ...(cfg.formula ?? {}) },
  });
  const [draft,setDraft]=useState<Config>(() => normalizeDraft(original.config));
  const [tab,setTab]=useState<keyof typeof tabs>('performance');
  const [selectedStoreId,setSelectedStoreId]=useState<string>('');
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const storesQuery=useQuery({
    queryKey:['matching-config-stores'],
    queryFn:async()=>{
      const res:any=await api.get('/stores',{params:{limit:50}});
      const raw=res.data?.data??res.data??res;
      return Array.isArray(raw)?raw:Array.isArray(raw?.items)?raw.items:Array.isArray(raw?.stores)?raw.stores:[];
    },
    enabled:tab==='formula',
    retry:false,
  });
  const history=useQuery({queryKey:['matching-history',initial.revision],queryFn:()=>readPolicy<Version[]>('/history'),enabled:tab==='history',retry:false});
  const axes=tab==='performance'?matchingAxes.filter(a=>a.key!=='social'):potentialAxes;
  const minOrders=draft.formula?.minOrdersForPerformance ?? defaultFormula.minOrdersForPerformance;
  const diff=policyChanges(original.config,draft);
  const invalidSections=sections.filter(key=>draft[key].some((row,i)=>key==='bands' ?
    row.some((n,j)=>!Number.isSafeInteger(n)||n<=(draft.bands[i-1]?.[j]??0)||n>(j?100:999999999999)) || (i===draft.bands.length-1 && row[1]!==100)
    : total(row)!==100 || row.some(n=>!Number.isInteger(n)||n<0||n>100)));
  const invalid=invalidSections[0];
  const message=invalid==='bands'?'Mốc theo dõi và điểm phải tăng dần, kết thúc ở 100 điểm.':invalid ? tabs[invalid]+' cần tổng 100% cho từng mục tiêu.':'';
  function input(key:'performance'|'potential'|'bands',i:number,j:number,label:string) {
    const value=draft[key][i][j];
    return <input type="number" aria-label={label} min={key==='bands'?1:0} max={key==='bands'&&!j?999999999999:100}
      value={Number.isFinite(value)?value:''} readOnly={key==='bands'&&j===1&&i===draft.bands.length-1}
      onChange={event=>{
        const next=event.target.valueAsNumber;
        setError('');
        setDraft({...draft,[key]:draft[key].map((row,r)=>r===i?row.map((n,k)=>k===j?next:n):row)});
      }}/>;
  }
  async function save(){
    if(saving||invalid||!diff.length)return;
    setSaving(true);
    try{
      const res:any=await api.post(url,{revision:original.revision,config:draft});
      onSave({...original,...(res.data?.data??res.data??res)});
      toast.success('Đã lưu cấu hình AI.');
    } catch(err:any) {
      setError(err.response?.data?.message||err.message||'Chưa lưu được cấu hình.');
    } finally {setSaving(false);}
  }
  return <Modal isOpen stickyHeader maxWidth="4xl" className="match-policy-dialog" icon={<Settings2 size={18}/>}
    belowHeader={<>
      {false && <BandHelp rows={draft.bands} valid={!invalidSections.includes('bands')}/>}
      <nav aria-label="Cấu hình đối sánh">{(Object.keys(tabs) as (keyof typeof tabs)[]).map(key=>
        <button key={key} aria-pressed={tab===key} onClick={()=>setTab(key)}>{tabs[key]}</button>)}</nav>
    </>}
    title="Cấu hình gợi ý CTV" subtitle="Trọng số mặc định toàn hệ thống" onClose={()=>{if(!saving)onClose();}}
    footer={<div className="mp-actions">
      <button disabled={saving} onClick={()=>{setDraft(normalizeDraft({...original.defaults,byStore:draft.byStore}));setError('');setTab('performance');}}><RotateCcw size={15}/>Khôi phục mặc định</button>
      <button disabled={saving||!!invalid||!diff.length} onClick={save}><Save size={15}/>{saving?'Đang lưu…':'Lưu cấu hình'}</button>
    </div>}>
    <fieldset key={tab} disabled={saving}>
    {tab==='history'?<div className="mp-history">
      {!history.data?.length ? <div className="mp-empty" role="status">
        <History size={28} aria-hidden="true"/>
        <strong>{history.isLoading?'Đang tải lịch sử…':history.isError?'Không tải được lịch sử.':'Chưa có thay đổi nào'}</strong>
        {history.isSuccess && <span>Các lần lưu cấu hình sẽ xuất hiện tại đây.</span>}
      </div> : <>
      <p>50 phiên bản gần nhất · Giờ Việt Nam</p>
      {history.data.map(item=><details key={item.revision}><summary>#{item.revision} · {item.editor||'Quản trị viên'} · {new Date(item.createdAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</summary>
        {policyChanges(item.previous??original.defaults,item.config).map(line=><p key={line}>{line}</p>)}</details>)}</>}
    </div>:tab==='formula'?<div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-3 py-2 text-xs">
        <span><strong>Tham số tính điểm</strong> · Chọn phạm vi áp dụng.</span>
        <label className="inline-flex items-center gap-2 font-medium text-[#1A1612]">
          Phạm vi:
          <select
            value={selectedStoreId}
            onChange={e=>setSelectedStoreId(e.target.value)}
            className="rounded border border-[#EAE4D7] bg-white px-2 py-1 text-xs"
          >
            <option value="">Toàn hệ thống (mặc định)</option>
            {(storesQuery.data??[]).map((s:any)=><option key={s.id} value={String(s.id)}>{s.name||s.storeName||s.id}</option>)}
          </select>
        </label>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {formulaFields.map(field=>{
          const storeFormula = selectedStoreId ? draft.byStore?.[selectedStoreId]?.formula : undefined;
          const current={...defaultFormula,...(draft.formula??{}),...(storeFormula??{})};
          return <label key={field.key} className="flex flex-col gap-1 rounded-lg border border-[#EAE4D7] bg-[#FAF8F5] px-3 py-2 text-xs">
            <span className="font-semibold text-[#1A1612]">{field.label}</span>
            <input type="number" step={field.step} min={field.min} max={field.max}
              value={current[field.key]}
              onChange={e=>{
                setError('');
                const nextFormula={...current,[field.key]:Number(e.target.value)};
                if(selectedStoreId){
                  setDraft({...draft,byStore:{...(draft.byStore??{}),[selectedStoreId]:{...(draft.byStore?.[selectedStoreId]??{}),formula:nextFormula}}});
                } else {
                  setDraft({...draft,formula:nextFormula});
                }
              }}
              className="rounded border border-[#EAE4D7] bg-white px-2 py-1 text-xs tabular-nums"/>
            <span className="text-[10px] text-[#7D715E]">{field.hint}</span>
          </label>;
        })}
      </div>
      <div className="flex flex-wrap gap-4 pt-1 text-xs">
        {(()=>{
          const activeFormula={...defaultFormula,...(draft.formula??{}),...(selectedStoreId?draft.byStore?.[selectedStoreId]?.formula??{}:{})};
          const updateFlag=(key:'usePureTopsis'|'useEntropyWeights',val:boolean)=>{
            const nextFormula={...activeFormula,[key]:val};
            if(selectedStoreId){
              setDraft({...draft,byStore:{...(draft.byStore??{}),[selectedStoreId]:{...(draft.byStore?.[selectedStoreId]??{}),formula:nextFormula}}});
            } else {
              setDraft({...draft,formula:nextFormula});
            }
          };
          return <>
            <label className="inline-flex items-center gap-2 font-medium text-[#1A1612]">
              <input type="checkbox" checked={Boolean(activeFormula.usePureTopsis)}
                onChange={e=>updateFlag('usePureTopsis',e.target.checked)}/>
              Dùng TOPSIS thuần (Hwang &amp; Yoon 1981)
            </label>
            <label className="inline-flex items-center gap-2 font-medium text-[#1A1612]">
              <input type="checkbox" checked={Boolean(activeFormula.useEntropyWeights)}
                onChange={e=>updateFlag('useEntropyWeights',e.target.checked)}/>
              Kết hợp trọng số khách quan Shannon Entropy (Chen 2020)
            </label>
          </>;
        })()}
      </div>
    </div>:<>
      <p>{tab==='performance'?'Từ '+minOrders+' đơn hợp lệ trong 365 ngày. Follower và Hạng nội bộ chuyển thành bộ lọc phụ trợ, không tính vào điểm.':'Dưới '+minOrders+' đơn hợp lệ trong 365 ngày. Chỉ tính Ngành & nội dung và Độ tin cậy.'} Mỗi cột cần đủ 100%.</p>
      <div className="mp-scroll"><table><thead><tr><th>Tiêu chí</th>{matchingPresets.map(g=><th key={g.id}>{g.label}</th>)}</tr></thead>
      <tbody>{axes.map((axis)=>{
        const j=(tab==='performance'?matchingAxes:matchingAxes.filter(a=>a.key!=='conversion'&&a.key!=='priceFit')).findIndex(a=>a.key===axis.key);
        return <tr key={axis.key}><th>{axis.label}</th>{matchingPresets.map((g,i)=><td key={g.id}>{input(tab as 'performance'|'potential',i,j,g.label+' · '+axis.label)} %</td>)}</tr>;
      })}</tbody>
      <tfoot><tr><th>Tổng</th>{draft[tab].map((row,i)=><td key={i} data-invalid={total(row)!==100}>{Number.isFinite(total(row))?total(row)+'%':'—'}</td>)}</tr></tfoot></table></div>
    </>}
    </fieldset>
    {message||error?<p role="alert">{message||error}</p>:diff.length>0&&<details><summary>{diff.length} thay đổi chưa lưu</summary>{diff.map(line=><p key={line}>{line}</p>)}</details>}
  </Modal>;
}
