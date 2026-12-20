import { useEffect, useRef, useState } from 'react';
import { CopyPlus, ImagePlus, Loader2, RefreshCw, Star, Trash2 } from 'lucide-react';
import { Modal } from '../ui/Modal';
import api from '../../services/api';
import { prepareProductUploadImage, validateProductImageFile } from '../../utils/product-upload-image';
import { MAX_VARIANT_IMAGES } from '../../utils/variant-gallery';

export function VariantGalleryDialog({ name, images, fallback, onChange, onClose, onClone, onDelete, canDelete, onBusy }: {
  name: string; images: string[]; fallback: string; onChange: (images: string[]) => void;
  onClose: () => void; onClone: () => void; onDelete: () => void; canDelete: boolean; onBusy: (busy: boolean) => void;
}) {
  const [selected, setSelected] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const replacement = useRef<number | null>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => { controller.current?.abort(); onBusy(false); }, [onBusy]);
  const pick = (index: number | null) => { replacement.current = index; if (input.current) { input.current.multiple = index === null; input.current.click(); } };
  const upload = async (files: File[]) => {
    if (!files.length || busy) return;
    const replace = replacement.current;
    const available = replace === null ? MAX_VARIANT_IMAGES - images.length : 1;
    if (files.length > available) { setError(replace === null ? `Mỗi phân loại tối đa ${MAX_VARIANT_IMAGES} ảnh. Có thể thêm ${available} ảnh.` : 'Chọn một ảnh để thay thế.'); return; }
    try { files.forEach(validateProductImageFile); } catch (cause) { setError((cause as Error).message); return; }
    const abort = new AbortController(); controller.current = abort;
    setBusy(true); onBusy(true); setError(''); setNotice('Đang tải ảnh…');
    const urls: (string | undefined)[] = new Array(files.length);
    const failures: string[] = [];
    try {
      for (let start = 0; start < files.length; start += 3) {
        await Promise.all(files.slice(start, start + 3).map(async (file, offset) => {
          try {
            const prepared = await prepareProductUploadImage(file);
            if (abort.signal.aborted) return;
            const body = new FormData(); body.append('file', prepared);
            const response: any = await api.post('/upload/image?folder=scanms/products/variants', body, {
              headers: { 'Content-Type': 'multipart/form-data' }, signal: abort.signal, timeout: 60000,
            });
            const data = response?.data || response;
            const url = data?.secureUrl || data?.url;
            if (typeof url !== 'string' || !/^https?:\/\//.test(url)) throw new Error('Máy chủ chưa trả về ảnh hợp lệ.');
            urls[start + offset] = url;
          } catch { if (!abort.signal.aborted) failures.push(file.name); }
        }));
      }
      if (abort.signal.aborted) return;
      const completed = urls.filter((url): url is string => Boolean(url));
      if (completed.length) {
        if (replace !== null) { const next = [...images]; next[replace] = completed[0]; onChange(next); setSelected(replace); }
        else { onChange([...images, ...completed]); setSelected(images.length); }
      }
      setNotice(completed.length ? `Đã tải ${completed.length} ảnh.` : '');
      if (failures.length) setError(`Chưa tải được: ${failures.join(', ')}. Vui lòng thử lại.`);
    } finally {
      if (!abort.signal.aborted) { setBusy(false); onBusy(false); controller.current = null; }
    }
  };
  const index = Math.min(selected, Math.max(0, images.length - 1));
  const current = images[index] || fallback;
  const remove = () => { onChange(images.filter((_, i) => i !== index)); setSelected(Math.max(0, index - 1)); setNotice('Đã gỡ ảnh khỏi phân loại.'); };
  return <Modal isOpen onClose={() => { if (!busy) onClose(); }} title={`Ảnh phân loại · ${name}`}
    subtitle="Tối đa 5 ảnh · JPG, PNG, WEBP · 5 MB/ảnh" maxWidth="lg" className="variant-gallery-dialog" overlayClassName="variant-gallery-overlay"
    footer={<div className="variant-gallery-footer"><div><button type="button" disabled={busy} onClick={onClone}><CopyPlus size={15}/>Nhân bản phân loại</button>
      <button type="button" disabled={busy || !canDelete} className="variant-gallery-delete" onClick={onDelete}><Trash2 size={15}/>Xóa phân loại</button></div>
      <button type="button" disabled={busy} className="variant-gallery-done" onClick={onClose}>Xong</button></div>}>
    <input ref={input} hidden type="file" accept="image/jpeg,image/png,image/webp" multiple={replacement.current === null}
      onChange={event => { const files = Array.from(event.target.files || []); event.target.value = ''; void upload(files); }}/>
    <div className="variant-gallery-stage">{current ? <img src={current} alt={`Ảnh ${name}`}/> : <div><ImagePlus size={34}/><span>Chưa có ảnh riêng</span></div>}
      <span>{images.length ? index === 0 ? 'Ảnh chính' : 'Ảnh bổ sung' : 'Đang dùng ảnh bìa sản phẩm'}</span>
    </div>
    <div className="variant-gallery-thumbnails">{images.map((url, i) => <button type="button" key={`${url}-${i}`} disabled={busy} aria-label={`Xem ảnh ${i + 1}`} aria-pressed={i === index} onClick={() => setSelected(i)}><img src={url} alt=""/>{i === 0 && <Star size={12}/>}</button>)}
      {images.length < MAX_VARIANT_IMAGES && <button type="button" className="variant-gallery-add" disabled={busy} onClick={() => pick(null)}><ImagePlus size={19}/><span>Thêm ảnh</span></button>}</div>
    {images.length > 0 && <div className="variant-gallery-image-actions"><button type="button" disabled={busy || index === 0} onClick={() => { onChange([images[index], ...images.filter((_, i) => i !== index)]); setSelected(0); }}><Star size={14}/>Đặt làm ảnh chính</button>
      <button type="button" disabled={busy} onClick={() => pick(index)}><RefreshCw size={14}/>Thay ảnh</button><button type="button" disabled={busy} onClick={remove}><Trash2 size={14}/>Gỡ ảnh</button></div>}
    <p className="variant-gallery-notice" role={error ? 'alert' : 'status'}>{busy && <Loader2 size={14} className="animate-spin"/>}{error || notice || 'Gỡ ảnh không xóa phân loại. Thay đổi được lưu khi bạn lưu sản phẩm.'}</p>
  </Modal>;
}
