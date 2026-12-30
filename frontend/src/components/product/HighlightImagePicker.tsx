import { useEffect, useRef, useState } from 'react';
import { Loader2, ScanText } from 'lucide-react';
import { extractProductLabel, type ProductLabelValues } from '../../utils/product-label';
import { cosmeticHints } from '../../utils/product-highlight-options';

export function HighlightImagePicker({images,presets,onSelect}:{
  images:string[]; presets:readonly string[]; onSelect:(url:string,items:string[],fields?:ProductLabelValues)=>void;
}) {
  const [selected,setSelected]=useState('');
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const current=useRef<AbortController|null>(null);
  const latestSelect=useRef(onSelect);
  useEffect(()=>{latestSelect.current=onSelect;},[onSelect]);
  const available=images.includes(selected);
  useEffect(()=>()=>current.current?.abort(),[]);
  useEffect(()=>{
    if(selected && !available) {
      current.current?.abort();
      setBusy(false);
      setSelected('');
      setMessage('');
      onSelect('',[]);
    }
  },[selected,available,onSelect]);

  async function read(url:string) {
    current.current?.abort();
    const job=new AbortController();
    current.current=job;
    setSelected(url);
    setBusy(true);
    onSelect(url,[]);
    setMessage('Đang đọc chữ trên ảnh…');
    try {
      const response=await fetch(url,{signal:job.signal});
      if(!response.ok) throw new Error();
      const blob=await response.blob();
      const {createWorker}=await import('tesseract.js');
      if(job.signal.aborted)return;
      const worker=await createWorker('vie+eng',1,{
        workerPath:'/product-ocr/worker.min.js',corePath:'/product-ocr',
        langPath:'/product-ocr',workerBlobURL:false,
      });
      const stop=()=>{void worker.terminate();};
      if(job.signal.aborted){stop();return;}
      job.signal.addEventListener('abort',stop,{once:true});
      try {
        const {data}=await worker.recognize(blob);
        if(job.signal.aborted)return;
        const items=cosmeticHints(data.text,presets);
        const {ingredients,labelInfo}=extractProductLabel(data.text);
        latestSelect.current(url,items,{ingredients,labelInfo});
        const count=Number(!!items.length)+Number(!!ingredients)+Number(!!labelInfo);
        setMessage(count ? 'Đã đọc được '+count+'/3 mục'+(count<3?' · Thử thêm ảnh mặt sau':'')
          : 'Chưa thấy thông tin. Chọn ảnh mặt sau rõ chữ.');
      } finally {
        job.signal.removeEventListener('abort',stop);
        if(!job.signal.aborted)stop();
      }
    } catch (err) {
      if(!job.signal.aborted) {
        const corsLike = err instanceof TypeError;
        setMessage(corsLike ? 'Ảnh ngoài không cho phép đọc tự động; hãy tải về rồi dùng "Nhập từ ảnh nhãn".' : 'Không đọc được ảnh. Thử lại hoặc nhập tay.');
      }
    } finally {
      if(!job.signal.aborted)setBusy(false);
    }
  }
  const imageName=(index:number)=>index ? 'Ảnh phụ '+index : 'Ảnh bìa';
  return <div className="spec-photo-list" aria-busy={busy}>
    <div className="spec-photo-strip">
      {images.map((url,index)=><button key={url} type="button" aria-pressed={selected===url}
        aria-label={'Đọc thông tin từ '+imageName(index).toLowerCase()} title={imageName(index)}
        onClick={()=>void read(url)} disabled={busy && selected===url}>
        <img src={url} alt=""/>
      </button>)}
    </div>
    <div className="spec-photo-copy">
      <strong>{imageName(Math.max(0,images.indexOf(selected)))}</strong>
      <span role="status">{message || (images.length>1?'Chọn ảnh để đọc nhãn':'Chưa đọc nhãn')}</span>
    </div>
    <button type="button" className="spec-photo-trigger" disabled={busy}
      onClick={()=>void read(available ? selected : images[0])}>
      {busy ? <Loader2 size={15} className="motion-safe:animate-spin"/> : <ScanText size={16}/>}
      {busy?'Đang đọc':available?'Đọc lại':'Đọc ảnh'}
    </button>
  </div>;
}
