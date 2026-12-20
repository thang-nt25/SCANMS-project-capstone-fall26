import { productProofBlob } from '../../services/product-evidence.service';
import { useEffect, useLayoutEffect, useId, useRef, useState } from 'react';
import { ImagePlus, Loader2, FileText, RefreshCw } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { extractProductLabel, type ProductLabelValues, type ProductLabelField } from '../../utils/product-label';
import { validateProductImageFile } from '../../utils/product-upload-image';

const fields: [ProductLabelField,string][] = [['title','Tên sản phẩm'],['origin','Xuất xứ'],['ingredients','Thành phần / cấu tạo'],['labelInfo','Hướng dẫn & bảo quản'],['notificationNumber','Số công bố'],['shelfLife','Hạn dùng']];
export function ProductLabelReaderDialog({onClose,onApply,evidenceImages=[]}: {onClose:()=>void;evidenceImages?:string[];onApply:(values:ProductLabelValues, source:{file:File;raw:string;imageUrl:string})=>Promise<void>}) {
  const [applying,setApplying]=useState(false), [sourceUrl,setSourceUrl]=useState(''), [recognizedRaw,setRecognizedRaw]=useState('');
  const [file,setFile]=useState<File|null>(null), [preview,setPreview]=useState('');
  const [busy,setBusy]=useState(false), [progress,setProgress]=useState(''), [error,setError]=useState('');
  const [raw,setRaw]=useState(''), [values,setValues]=useState<ProductLabelValues>({});
  const [selected,setSelected]=useState<Partial<Record<ProductLabelField,boolean>>>({});
  const [readDone,setReadDone]=useState(false);
  const [sourceTab,setSourceTab]=useState<'image'|'text'>('image');
  const sourceId=useId();
  const sourceWorkspaceRef=useRef<HTMLDivElement|null>(null);
  const [dialogHeight,setDialogHeight]=useState<number|null>(null);
  useLayoutEffect(()=>{if(!readDone){setDialogHeight(null);return;}const dialog=sourceWorkspaceRef.current?.closest('[role=dialog]');if(dialog)setDialogHeight(dialog.getBoundingClientRect().height);},[readDone]);
  useEffect(()=>{if(!readDone)setSourceTab('image');},[readDone]);
  const rawTextRef=useRef<HTMLTextAreaElement|null>(null);
  const resizeRawText=()=>{const element=rawTextRef.current;if(!element||!element.getClientRects().length||element.clientWidth===0)return;element.style.height='0px';element.style.height=`${element.scrollHeight+2}px`;};
  useLayoutEffect(()=>{resizeRawText();},[raw,readDone,sourceTab]);
  useEffect(()=>{
    const element=rawTextRef.current;if(!element)return;
    let width=-1;const observer=new ResizeObserver(entries=>{const next=entries[0]?.contentRect.width;if(next!==width){width=next;resizeRawText();}});
    observer.observe(element);return()=>observer.disconnect();
  },[readDone]);

  const [confirmed,setConfirmed]=useState(false);
  useEffect(()=>setConfirmed(false),[file,raw,values,selected]);
  const worker=useRef<{terminate:()=>Promise<unknown>}|null>(null), run=useRef(0);
  const cancel=()=>{run.current++;void worker.current?.terminate();worker.current=null;setBusy(false);};
  useEffect(()=>()=>{run.current++;void worker.current?.terminate();},[]);
  useEffect(()=>{if(!file){setPreview('');return;}const url=URL.createObjectURL(file);setPreview(url);return()=>URL.revokeObjectURL(url);},[file]);
  const parse=(text:string)=>{const next=extractProductLabel(text);setValues(next);setSelected(Object.fromEntries(fields.map(([key])=>[key,Boolean(next[key])])));};
  const read=async()=>{
    if(!file||busy)return;
    const id=++run.current;setBusy(true);setError('');setReadDone(false);setProgress('Đang chuẩn bị bộ đọc nhãn…');
    try {
      const {createWorker}=await import('tesseract.js');
      const w=await createWorker('vie+eng',1,{workerPath:'/product-ocr/worker.min.js',corePath:'/product-ocr',langPath:'/product-ocr',workerBlobURL:false,
        logger:message=>{if(run.current===id&&message.status==='recognizing text')setProgress(`Đang đọc nhãn… ${Math.round(message.progress*100)}%`);}});
      if(run.current!==id){await w.terminate();return;}worker.current=w;
      const result=await w.recognize(file);
      if(run.current!==id)return;
      setRecognizedRaw(result.data.text.slice(0,8000));setRaw(result.data.text);parse(result.data.text);setReadDone(true);
      if(!result.data.text.trim())setError('Chưa đọc được chữ. Hãy chụp nhãn rõ, thẳng và đủ sáng.');
    } catch {if(run.current===id)setError('Không đọc được ảnh nhãn. Hãy thử lại với ảnh rõ chữ hơn.');}
    finally {if(run.current===id){void worker.current?.terminate();worker.current=null;setBusy(false);}}
  };
  const picked=fields.filter(([key])=>selected[key]&&values[key]?.trim());
  return <Modal isOpen onClose={()=>{if(!applying){cancel();onClose();}}} title="Đọc thông tin từ ảnh nhãn" subtitle="Đọc chữ từ ảnh và chọn thông tin muốn điền vào sản phẩm." stickyHeader maxWidth="4xl" overlayClassName="!z-[80]" className="product-label-reader product-dialog-v2" style={dialogHeight?{height:dialogHeight}:undefined}
    footer={<div className="product-assist-footer"><button type="button" onClick={()=>{cancel();onClose();}} disabled={applying}>Hủy</button><button type="button" disabled={!file||busy||applying} onClick={()=>void read()}>{readDone?'Đọc lại':'Đọc ảnh'}</button><button type="button" className="product-primary" disabled={busy||applying||!picked.length||!confirmed||!readDone} onClick={async()=>{if(!file)return;setApplying(true);setError('');try{await onApply(Object.fromEntries(picked.map(([key])=>[key,values[key]!.trim()])),{file,raw:recognizedRaw,imageUrl:sourceUrl});}catch(e){setError(e instanceof Error?e.message:'Không lưu được ảnh nhãn.');}finally{setApplying(false);}}}>{applying?'Đang lưu ảnh…':`Điền ${picked.length || ''} mục vào sản phẩm`}</button></div>}>
    <div className="product-label-reader-grid"><div className="product-label-source"><h4>1. Chọn ảnh nhãn</h4>{evidenceImages.length>0&&<label className="product-label-source-select"><span>Ảnh đã có trong minh chứng</span><select aria-label="Chọn minh chứng để đọc nhãn" value={sourceUrl} disabled={busy||applying} onChange={async event=>{const url=event.target.value;if(!url)return;setError('');setBusy(true);try{const blob=await productProofBlob(url);setFile(new File([blob],'nhan-san-pham.jpg',{type:blob.type}));setSourceUrl(url);setRaw('');setRecognizedRaw('');setValues({});setSelected({});setReadDone(false);}catch{setError('Không đọc được ảnh minh chứng.');}finally{setBusy(false);}}}><option value="">Chọn ảnh minh chứng</option>{evidenceImages.map((url,index)=><option key={url} value={url}>Ảnh nhãn {index+1}</option>)}</select></label>}<label className="product-label-file"><ImagePlus size={18}/>{file?'Đổi ảnh nhãn':'Chọn ảnh nhãn từ máy'}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy||applying} onChange={event=>{const next=event.target.files?.[0];event.target.value='';if(!next)return;try{validateProductImageFile(next);setFile(next);setSourceUrl('');setRecognizedRaw('');setError('');setRaw('');setValues({});setSelected({});setReadDone(false);}catch(e){setError((e as Error).message);}}}/></label><div ref={sourceWorkspaceRef} className="product-label-source-workspace">{readDone&&<div className="product-label-source-tabs" role="tablist" aria-label="Xem nguồn đọc nhãn" onKeyDown={event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const next=event.key==='Home'?'image':event.key==='End'?'text':sourceTab==='image'?'text':'image';setSourceTab(next);event.currentTarget.querySelector<HTMLButtonElement>(`[data-source="${next}"]`)?.focus();}}><button type="button" role="tab" data-source="image" id={`${sourceId}-image-tab`} aria-selected={sourceTab==='image'} aria-controls={`${sourceId}-image-panel`} tabIndex={sourceTab==='image'?0:-1} onClick={()=>setSourceTab('image')}><ImagePlus size={15}/>Ảnh nhãn</button><button type="button" role="tab" data-source="text" id={`${sourceId}-text-tab`} aria-selected={sourceTab==='text'} aria-controls={`${sourceId}-text-panel`} tabIndex={sourceTab==='text'?0:-1} onClick={()=>setSourceTab('text')}><FileText size={15}/>Văn bản OCR</button></div>}<div role="tabpanel" id={`${sourceId}-image-panel`} aria-labelledby={`${sourceId}-image-tab`} hidden={sourceTab!=='image'}>{preview?<img className="product-label-preview" src={preview} alt="Ảnh nhãn cần đọc"/>:<div className="product-label-empty-preview"><ImagePlus size={30}/><strong>Chưa chọn ảnh</strong><span>Chọn ảnh mặt sau hoặc nhãn phụ, rõ chữ và đủ sáng.</span></div>}</div>{readDone&&<div role="tabpanel" id={`${sourceId}-text-panel`} aria-labelledby={`${sourceId}-text-tab`} hidden={sourceTab!=='text'}><div className="product-label-raw-content"><label htmlFor="product-label-raw-text">Nội dung nhận dạng<span>{raw.length.toLocaleString('vi-VN')} ký tự</span></label><textarea ref={rawTextRef} rows={1} id="product-label-raw-text" className="product-label-raw" aria-label="Văn bản đọc từ ảnh" spellCheck={false} value={raw} onChange={event=>setRaw(event.target.value)}/><div className="product-label-raw-actions"><p>Sửa chữ đọc sai rồi trích lại. Chưa điền vào sản phẩm.</p><button type="button" disabled={!raw.trim()||busy||applying} onClick={()=>parse(raw)}><RefreshCw size={13}/>Trích lại thông tin</button></div></div></div>}</div><small>JPG, PNG, WEBP · tối đa 5 MB. Ảnh được lưu vào minh chứng khi bạn điền thông tin.</small></div>
    <div className="product-label-result"><h4>2. Kiểm tra & chọn thông tin</h4>{busy&&<p role="status"><Loader2 size={16} className="animate-spin"/>{progress}<button type="button" onClick={cancel}>Dừng đọc</button></p>}{error&&<p className="product-assist-error" role="alert">{error}</p>}{readDone&&<><div className="product-label-fields">{fields.map(([key,label])=>{
        const fieldId=`${sourceId}-field-${key}`;
        const wide=key==='ingredients'||key==='labelInfo';
        return <div key={key} className={`product-label-field${wide?' product-label-field-wide':''}`} data-selected={Boolean(selected[key])}>
          <div className="product-label-field-heading">
            <label htmlFor={`${fieldId}-select`} className="product-label-field-toggle">
              <input id={`${fieldId}-select`} type="checkbox" checked={Boolean(selected[key])} onChange={event=>setSelected({...selected,[key]:event.target.checked})}/>
              <span>{label}</span>
            </label>
            {!values[key]?.trim()&&<small className="product-label-field-status">Chưa đọc được</small>}
          </div>
          <textarea id={fieldId} aria-label={`Thông tin đọc được: ${label}`} value={values[key]||''} placeholder="Chưa có nội dung từ ảnh" rows={wide?2:1} onChange={event=>setValues({...values,[key]:event.target.value})}/>
        </div>;
      })}</div><label className="product-label-confirm"><input type="checkbox" checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/><span>Tôi đã đối chiếu các mục đã chọn với ảnh nhãn.</span></label><p className="product-label-apply-note">Điền các mục đã chọn sẽ thay nội dung tương ứng trong form. Mục không chọn giữ nguyên. Sản phẩm chưa được gửi duyệt.</p></>}{!busy&&!readDone&&<div className="product-label-result-empty"><ImagePlus size={26}/><strong>Kết quả sẽ hiện ở đây</strong><p>Chọn ảnh rồi bấm “Đọc ảnh”. Các mục không đọc được sẽ để trống.</p></div>}</div></div>
    <p className="product-label-verification-note">Công cụ chỉ đọc và so sánh văn bản; không xác nhận hàng chính hãng, xuất xứ hoặc giấy phép hợp lệ.</p>
  </Modal>;
}
