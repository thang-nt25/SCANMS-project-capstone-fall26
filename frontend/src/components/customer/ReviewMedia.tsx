import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Play, Plus, X } from 'lucide-react';
import { toast } from '../../utils/toast';

export type ReviewFile = { file: File; url: string; duration?: number };

function readDuration(url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const player = document.createElement('video');
    const timer = window.setTimeout(() => finish(false), 12000);
    function finish(ok: boolean) {
      clearTimeout(timer);
      const duration = player.duration;
      player.onloadedmetadata = player.onerror = null;
      player.removeAttribute('src');
      player.load();
      if (ok && duration > 0 && duration <= 60) resolve(duration);
      else reject(new Error('Chọn video phát được, dài tối đa 60 giây'));
    }
    player.preload = 'metadata';
    player.onloadedmetadata = () => finish(player.videoWidth > 0);
    player.onerror = () => finish(false);
    player.src = url;
  });
}

export function ReviewMedia({ files, onChange, disabled, onChecking }: {
  files: ReviewFile[]; onChange: (files: ReviewFile[]) => void;
  disabled: boolean; onChecking: (busy: boolean) => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const viewer = useRef<HTMLDialogElement>(null);
  const [preview, setPreview] = useState<ReviewFile>();
  const [edges, setEdges] = useState({ left: false, right: false });
  const mounted = useRef(true);
  const videos = files.filter(item => item.duration).length;
  const photos = files.length - videos;
  const full = photos === 10 && videos === 1;

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    const row = rail.current!;
    const update = () => setEdges({ left: row.scrollLeft > 1, right: row.scrollLeft + row.clientWidth < row.scrollWidth - 1 });
    const observer = new ResizeObserver(update);
    observer.observe(row);
    row.addEventListener('scroll', update);
    row.scrollLeft = row.scrollWidth;
    update();
    return () => { observer.disconnect(); row.removeEventListener('scroll', update); };
  }, [files]);
  useEffect(() => { if (preview) viewer.current?.showModal(); }, [preview]);

  async function add(batch: File[]) {
    if (!batch.length || disabled) return;
    const clips = batch.filter(f => f.type.startsWith('video/'));
    if (videos + clips.length > 1 || photos + batch.length - clips.length > 10)
      return toast.error('Mỗi đánh giá tối đa 10 ảnh và 1 video');
    const added: ReviewFile[] = [];
    onChecking(true);
    try {
      for (const file of batch) {
        const video = file.type.startsWith('video/');
        if (video && (!['video/mp4','video/webm'].includes(file.type) || file.size > 50 * 1024 ** 2))
          throw new Error('Chọn video MP4 hoặc WebM tối đa 50 MB');
        if (!video && (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 5 * 1024 ** 2))
          throw new Error('Chọn ảnh JPG, PNG hoặc WebP tối đa 5 MB');
        const item: ReviewFile = { file, url: URL.createObjectURL(file) };
        added.push(item);
        if (video) item.duration = await readDuration(item.url);
      }
      if (mounted.current) onChange([...files, ...added]);
      else added.forEach(item => URL.revokeObjectURL(item.url));
    } catch (e) {
      added.forEach(item => URL.revokeObjectURL(item.url));
      if (mounted.current) toast.error((e as Error).message);
    } finally { onChecking(false); }
  }

  return <section className="review-media" aria-label="Ảnh và video trải nghiệm">
    <div>
      <h3 className="text-sm font-semibold">Ảnh và video trải nghiệm</h3>
      <p aria-live="polite" className="mt-1 text-xs text-[#7D715E]">{photos}/10 ảnh · {videos}/1 video</p>
      <p className="text-xs text-[#7D715E]">Ảnh ≤ 5 MB · Video ≤ 50 MB, 60 giây</p>
    </div>
    <div className="flex min-w-0 items-center justify-end gap-2">
      <div className="relative min-w-0">
        <div ref={rail} className="review-rail">
          {files.map((item, i) => <div key={item.url} className="relative size-[72px] shrink-0 border border-[#EAE4D7]">
            <button type="button" className="block size-full" aria-label={item.duration ? 'Xem video' : 'Xem ảnh ' + (i+1)} onClick={() => setPreview(item)}>
              {item.duration ? <>
                <video muted playsInline preload="metadata" className="size-full object-cover" src={item.url + '#t=0.1'} />
                <Play size={24} className="absolute inset-0 m-auto bg-black/60 p-1 text-white" fill="white" />
                <span className="absolute bottom-0 right-0 bg-black/70 px-1 text-[10px] text-white">{Math.floor(Math.ceil(item.duration)/60)}:{String(Math.ceil(item.duration)%60).padStart(2,'0')}</span>
              </> : <img src={item.url} alt="" className="size-full object-cover" />}
            </button>
            <button type="button" disabled={disabled} aria-label={item.duration ? 'Xóa video' : 'Xóa ảnh ' + (i+1)}
              onClick={() => { URL.revokeObjectURL(item.url); onChange(files.filter(f => f !== item)); }}
              className="absolute right-0 top-0 grid size-5 place-items-center bg-white text-black"><X size={14}/></button>
          </div>)}
        </div>
        {edges.left && <button type="button" className="review-arrow left-0" aria-label="Tệp trước" onClick={() => rail.current?.scrollBy({left:-160,behavior:'smooth'})}><ChevronLeft size={16}/></button>}
        {edges.right && <button type="button" className="review-arrow right-0" aria-label="Tệp tiếp" onClick={() => rail.current?.scrollBy({left:160,behavior:'smooth'})}><ChevronRight size={16}/></button>}
      </div>
      <input hidden ref={picker} type="file" multiple aria-label="Thêm ảnh đánh giá"
        accept={photos === 10 ? 'video/mp4,video/webm' : 'image/jpeg,image/png,image/webp' + (videos ? '' : ',video/mp4,video/webm')}
        onChange={e => { void add(Array.from(e.target.files || [])); e.target.value = ''; }} />
      {!full && <button type="button" disabled={disabled} onClick={() => picker.current?.click()}
        className="flex size-[72px] shrink-0 flex-col items-center justify-center gap-1 border border-dashed border-[#C59B58] bg-[#FBF5EB] text-xs font-semibold text-[#795A2D]">
        <Plus size={20}/>Thêm tệp
      </button>}
    </div>
    {preview && <dialog ref={viewer} className="m-auto max-w-[94vw] bg-[#231D15] p-2 backdrop:bg-black/60" onClose={() => setPreview(undefined)}>
      <button type="button" aria-label="Đóng xem trước" className="ml-auto block p-2 text-white" onClick={() => viewer.current?.close()}><X/></button>
      {preview.duration ? <video controls autoPlay playsInline className="max-h-[75dvh]" src={preview.url}/> : <img className="max-h-[75dvh] object-contain" src={preview.url} alt="Ảnh đánh giá"/>}
    </dialog>}
  </section>;
}
