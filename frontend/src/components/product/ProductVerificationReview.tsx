import {openProductProof} from '../../services/product-evidence.service';
import {toast} from '../../utils/toast';
import {useEffect,useId,useState} from 'react';
import {Info,History,ScanText,ZoomIn,ChevronDown,CheckCircle2} from 'lucide-react';
import api from '../../services/api';
import {ProtectedProofImage} from './ProtectedProofImage';
import {compareLabelValues} from '../../utils/product-entry-check';
import {extractProductLabel} from '../../utils/product-label';
export const verificationFields=[['title','Tên sản phẩm'],['origin','Xuất xứ'],['ingredients','Thành phần / cấu tạo'],['labelInfo','Hướng dẫn & bảo quản'],['notificationNumber','Số công bố'],['shelfLife','Hạn dùng']] as const;
export type VerificationCheck={field:string;result:string;note:string};
export function isVerificationComplete(item?: VerificationCheck) {
 return item?.result === 'CONFIRMED' || (item?.result === 'NOT_APPLICABLE' && item.note.trim().length >= 3);
}
function variantOptions(variants: {name?:string;sku:string}[]) {
 const names = variants.map(v => v.name?.trim() || v.sku || 'Chưa đặt tên');
 // Only omit a shared second attribute when the first uniquely identifies each option.
 const parts = names.map(name => name.split(/,\s+/));
 const short = parts.every(([first,second]) => first && second && second === parts[0][1])
   && parts.every(part => part.length === 2)
   && new Set(parts.map(([first]) => first)).size === names.length;
 const unique = new Set(names).size === names.length;
 return variants.map(({sku},i) => ({
   sku, label: short ? parts[i][0] : unique || names[i] === sku ? names[i] : `${names[i]} · ${sku}`
 }));
}
export function ProductVerificationReview({product,checks,onChange,readOnly}:{product:any;checks:VerificationCheck[];onChange:(checks:VerificationCheck[])=>void;readOnly:boolean}){
 const variants=product.variants?.length?product.variants:[{sku:product.sku,attributes:{}}];
 const [sku,setSku]=useState(variants[0]?.sku),[history,setHistory]=useState<any[]|null>(null),[error,setError]=useState('');
 const variant=variants.find((item:any)=>item.sku===sku)||variants[0],attrs=variant.attributes||{};
 const rows=compareLabelValues(extractProductLabel(attrs.labelReadText||''),{...product,notificationNumber:attrs.notificationNumber,shelfLife:attrs.shelfLife});
 const images=[...new Set([attrs.labelReadImage,...(product.labelProofImages||[])].filter(Boolean))] as string[];
 useEffect(()=>{let live=true;api.get(`/products/${product.id}/verification-history`).then((response:any)=>{if(live)setHistory(response?.data??response);}).catch(()=>{if(live)setError('Chưa tải được lịch sử xác nhận.');});return()=>{live=false;};},[product.id]);
 const change=(field:string,patch:Partial<VerificationCheck>)=>onChange(verificationFields.map(([key])=>({field:key,result:'',note:'',...checks.find(item=>item.field===key),...(key===field?patch:{})})));
 const completed = checks.filter(isVerificationComplete).length;
 const hasText = Boolean(attrs.labelReadText?.trim());
 const [showHelp,setShowHelp] = useState(false);
 const helpId = useId();
 return <div className="product-verification-review">
   <div className="verify-layout">
     <section className="verify-source">
       {variants.length > 1 && <div className="verify-toolbar">
         <label>Phân loại
           <select value={sku} onChange={event => setSku(event.target.value)}>
             {variantOptions(variants).map(item => <option key={item.sku} value={item.sku}>{item.label}</option>)}
           </select>
         </label>
       </div>}
       <h4>Ảnh nhãn nguồn</h4>
       {images.length ? images.map((url,index) => <button key={url} type="button" aria-label={`Mở ảnh nhãn ${index+1}`}
          onClick={() => void openProductProof(url).catch(() => toast.error('Không mở được ảnh minh chứng.'))}>
         <ProtectedProofImage url={url} alt={`Ảnh nhãn ${index+1}`}/>
       <ZoomIn size={15} aria-hidden="true"/></button>) : <p>Chưa có ảnh nhãn. Kiểm tra tab Minh chứng.</p>}
       {attrs.labelReviewNote && <p><b>Giải thích của cửa hàng</b> · {attrs.labelReviewNote}</p>}
       {hasText ? <details className="verify-fold">
         <summary><ScanText size={15}/>Văn bản OCR gốc<ChevronDown size={14}/></summary>
       <pre>{attrs.labelReadText || 'Chưa có văn bản OCR.'}</pre>
       </details> : <p className="verify-empty"><ScanText size={15}/>Chưa có văn bản OCR</p>}
       <details className="verify-fold" open={!!error}>
         <summary><History size={15}/>Lịch sử xác nhận {history && <small>{history.length}</small>}<ChevronDown size={14}/></summary>
         <div className="verification-history">
         {error?<p role="alert">{error}</p>:history===null?<p>Đang tải…</p>:!history.length?<p>Chưa có xác nhận.</p>:history.map((entry:any,index)=><article key={index}><strong>{entry.user?.fullName||'Người kiểm duyệt'} · {new Date(entry.createdAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</strong><p>{entry.details?.status==='APPROVED'?'Đã phê duyệt':'Đã từ chối'}</p>{entry.details?.verification?.fields?.map((item:any)=><p key={item.field}>{verificationFields.find(([key])=>key===item.field)?.[1]}: {item.result==='CONFIRMED'?'Đã đối chiếu':'Không áp dụng'}{item.note?.trim() && ' — ' + item.note}</p>)||<p>Bản ghi cũ chưa có kết quả từng mục.</p>}</article>)}
         </div>
       </details>
     </section>
     <section className="verify-results">
       <div className="verify-heading">
         <h4>Đối chiếu thông tin</h4>
         <button type="button" aria-label="Hướng dẫn đối chiếu" aria-expanded={showHelp} aria-controls={helpId}
           onClick={() => setShowHelp(open => !open)} onBlur={() => setShowHelp(false)}
           onKeyDown={event => {
             if (showHelp && event.key === 'Escape') {
               event.stopPropagation();
               setShowHelp(false);
             }
           }}><Info size={16}/></button>
         <div id={helpId} className="verify-help" hidden={!showHelp} onMouseDown={event => event.preventDefault()}>
           <strong>Hướng dẫn đối chiếu</strong>
           <p>Kiểm tra từng phân loại và ảnh minh chứng. OCR chỉ đọc chữ, không xác thực sản phẩm hay giấy phép.</p>
           {!readOnly && <p>Chỉ cần ghi lý do khi chọn “Không áp dụng” (ít nhất 3 ký tự).</p>}
         </div>
         {!readOnly && <span aria-live="polite"><progress aria-label="Tiến độ đối chiếu" value={completed} max={rows.length}/>{completed}/{rows.length} hoàn tất</span>}
       </div>
       <div className="verify-grid" data-readonly={readOnly} data-ocr={hasText}>
         <div className="verify-row verify-head" aria-hidden="true">
           <span>Thông tin khai báo</span>{hasText && <span>Kết quả OCR</span>}
           {!readOnly && <><span>Kết luận</span><span>Căn cứ / Lý do</span></>}
         </div>
         {rows.map(({field,entered,recognized,status}) => {
           const label = verificationFields.find(([key]) => key === field)?.[1];
           const check = checks.find(item => item.field === field);
           const complete = isVerificationComplete(check);
           const needsReason = check?.result === 'NOT_APPLICABLE';
           return <div key={field} className="verify-row" data-complete={complete}>
             <div><strong>{complete && <CheckCircle2 size={13}/>}{label}</strong><div>{entered || 'Chưa nhập'}</div></div>
             {hasText && <div><span data-status={status}>{{MATCH:'Khớp văn bản',DIFFERENT:'Khác văn bản',MISSING:'Chưa nhập',UNREAD:'Không đọc được'}[status]}</span>
               {recognized && <div>{recognized}</div>}
             </div>}
             {!readOnly && <>
               <select aria-label={`Kết luận ${label}`} value={check?.result || ''} onChange={event => change(field,{result:event.target.value})}>
                 <option value="">Chưa xác nhận</option>
                 <option value="CONFIRMED">Đã đối chiếu</option>
                 <option value="NOT_APPLICABLE">Không áp dụng</option>
               </select>
               <input aria-label={`${needsReason ? 'Lý do' : 'Ghi chú'} ${label}`} maxLength={1000} required={needsReason}
                 placeholder={needsReason ? 'Lý do (ít nhất 3 ký tự)' : 'Ghi chú (tùy chọn)'}
                 value={check?.note || ''} onChange={event => change(field,{note:event.target.value})}/>
             </>}
           </div>;
         })}
       </div>
     </section>
   </div>
 </div>;
}
