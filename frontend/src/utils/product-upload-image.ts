const MAX_BYTES = 5 * 1024 * 1024;
const MAX_EDGE = 1920;

export function validateProductImageFile(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Chỉ nhận ảnh JPG, PNG hoặc WEBP.');
  if (!file.size || file.size > MAX_BYTES) throw new Error('Mỗi ảnh cần có dung lượng lớn hơn 0 và không quá 5 MB.');
}

// Preserve animated originals so the server's cover policy still rejects them.
async function animated(file: File) {
  if (file.type === 'image/jpeg') return false;
  const data = new Uint8Array(await file.arrayBuffer());
  if (file.type === 'image/webp') return data.length > 20 && String.fromCharCode(...data.slice(12, 16)) === 'VP8X' && (data[20] & 2) !== 0;
  const view = new DataView(data.buffer);
  for (let offset = 8; offset + 12 <= data.length;) {
    const length = view.getUint32(offset);
    if (String.fromCharCode(...data.slice(offset + 4, offset + 8)) === 'acTL') return true;
    if (length > data.length - offset - 12) break;
    offset += length + 12;
  }
  return false;
}

/** Optimise catalogue photos only. Receipts and evidence retain their originals. */
export async function prepareProductUploadImage(file: File): Promise<File> {
  validateProductImageFile(file);
  if (await animated(file)) return file;
  let source: ImageBitmap | HTMLImageElement;
  let objectUrl: string | undefined;
  if (typeof createImageBitmap === 'function') {
    try { source = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch { throw new Error('Không đọc được ảnh. Vui lòng chọn lại file ảnh hợp lệ.'); }
  }
  else {
    objectUrl = URL.createObjectURL(file);
    try {
      source = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        const timer = window.setTimeout(() => { image.onload = null; image.onerror = null; reject(new Error('Quá thời gian đọc ảnh. Vui lòng chọn lại.')); }, 15000);
        image.onload = () => { window.clearTimeout(timer); resolve(image); };
        image.onerror = () => { window.clearTimeout(timer); reject(new Error('Không đọc được ảnh.')); };
        image.src = objectUrl!;
      });
    } catch (error) { URL.revokeObjectURL(objectUrl); throw error; }
  }
  try {
    const width = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
    const height = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
    if (!width || !height || width * height > 40_000_000) throw new Error('Ảnh không hợp lệ hoặc có độ phân giải quá lớn.');
    if (file.size <= 512 * 1024 && Math.max(width, height) <= MAX_EDGE) return file;
    const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
    const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(width * scale)); canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', 0.9));
    if (!blob || blob.type !== 'image/webp' || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.webp', { type: 'image/webp', lastModified: file.lastModified });
  } finally {
    if ('close' in source) source.close();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}
