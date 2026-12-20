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

type Config = { performance:number[][]; potential:number[][]; bands:number[][] };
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
    return {...goal,weights:cold ? {semantic:content,conversion:0,priceFit:0,social:reach,trust:reliability}
      : {semantic,conversion,priceFit,social,trust}};
  });
}
const tabs = {performance:'KOL có hiệu suất',potential:'KOL mới',bands:'Điểm theo dõi',history:'Lịch sử'};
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
      : `${tabs[key]} · ${matchingPresets[i].label} · ${(key==='performance'?matchingAxes:potentialAxes)[j].label}`;
    const unit=key==='bands'?'':'%';
    return [`${field} · ${old == null ? "—" : fmt(old)}${unit} → ${fmt(n)}${unit}`];
  })));
}

export function MatchingConfigDialog({initial,onClose,onSave}:{initial:Policy;onClose:()=>void;onSave:(data:Policy)=>void}) {
  const [original]=useState(initial);
  const [draft,setDraft]=useState(original.config);
  const [tab,setTab]=useState<keyof typeof tabs>('performance');
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const history=useQuery({queryKey:['matching-history',initial.revision],queryFn:()=>readPolicy<Version[]>('/history'),enabled:tab==='history',retry:false});
  const axes=tab==='performance'?matchingAxes:potentialAxes;
  const diff=changes(original.config,draft);
  const invalidSections=sections.filter(key=>draft[key].some((row,i)=>key==='bands' ?
    row.some((n,j)=>!Number.isSafeInteger(n)||n<=(draft.bands[i-1]?.[j]??0)||n>(j?100:999999999999)) || (i===draft.bands.length-1 && row[1]!==100)
    : total(row)!==100 || row.some(n=>!Number.isInteger(n)||n<0||n>100)));
  const invalid=invalidSections[0];
  const message=invalid==='bands'?'Mốc theo dõi và điểm phải tăng dần, kết thúc ở 100 điểm.':invalid ? tabs[invalid]+' cần tổng 100% cho từng mục tiêu.':'';
  function input(key:keyof Config,i:number,j:number,label:string) {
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
      toast.success('Đã lưu cấu hình AI cho toàn hệ thống.');
    } catch(err:any) {
      setError(err.response?.data?.message||err.message||'Chưa lưu được cấu hình.');
    } finally {setSaving(false);}
  }
  return <Modal isOpen stickyHeader maxWidth="4xl" className="match-policy-dialog" icon={<Settings2 size={18}/>}
    belowHeader={<>
      {tab==='bands' && <BandHelp rows={draft.bands} valid={!invalidSections.includes('bands')}/>}
      <nav aria-label="Cấu hình đối sánh">{(Object.keys(tabs) as (keyof typeof tabs)[]).map(key=>
        <button key={key} aria-pressed={tab===key} onClick={()=>setTab(key)}>{tabs[key]}</button>)}</nav>
    </>}
    title="Cấu hình AI Matching" subtitle="Áp dụng cho toàn hệ thống" onClose={()=>{if(!saving)onClose();}}
    footer={<div className="mp-actions">
      <button disabled={saving} onClick={()=>{setDraft(original.defaults);setError('');setTab('performance');}}><RotateCcw size={15}/>Khôi phục mặc định</button>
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
        {changes(item.previous??original.defaults,item.config).map(line=><p key={line}>{line}</p>)}</details>)}</>}
    </div>:tab==='bands'?<>
      <p>Nhập lượt theo dõi và điểm từng mốc. Điểm tăng đều giữa hai mốc, tối đa 100.</p>
      <div className="mp-scroll mp-bands"><table><thead><tr><th>Mốc</th><th>Lượt theo dõi</th><th>Điểm</th><th>Lượt / 1 điểm</th></tr></thead>
        <tbody>{toBands(draft.bands).map(([,step],i)=><tr key={i}><th>{i+1}</th>
          <td>{input('bands',i,0,'Lượt theo dõi mốc '+(i+1))}</td><td>{input('bands',i,1,'Điểm mốc '+(i+1))}</td>
          <td>{Number.isFinite(step)&&step>0?fmt(step):'—'}</td></tr>)}</tbody></table></div>
    </>:<>
      <p>{tab==='performance'?'Từ 5 đơn hợp lệ trong 365 ngày.':'Dưới 5 đơn hợp lệ trong 365 ngày. Không tính chuyển đổi, giá bán và hạng.'} Mỗi cột cần đủ 100%.</p>
      <div className="mp-scroll"><table><thead><tr><th>Tiêu chí</th>{matchingPresets.map(g=><th key={g.id}>{g.label}</th>)}</tr></thead>
      <tbody>{axes.map((axis,j)=><tr key={axis.key}><th>{axis.label}</th>{matchingPresets.map((g,i)=><td key={g.id}>{input(tab,i,j,g.label+' · '+axis.label)} %</td>)}</tr>)}</tbody>
      <tfoot><tr><th>Tổng</th>{draft[tab].map((row,i)=><td key={i} data-invalid={total(row)!==100}>{Number.isFinite(total(row))?total(row)+'%':'—'}</td>)}</tr></tfoot></table></div>
    </>}
    </fieldset>
    {message||error?<p role="alert">{message||error}</p>:diff.length>0&&<details><summary>{diff.length} thay đổi chưa lưu</summary>{diff.map(line=><p key={line}>{line}</p>)}</details>}
  </Modal>;
}
