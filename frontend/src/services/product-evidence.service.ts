import api from './api';

export type ProofFileMetadata = { name: string; size: number; mimeType?: string };
export const privateProofId = (url: string) => /^\/api\/products\/evidence\/images\/([0-9a-f-]{36})$/i.exec(url)?.[1];

export async function productProofMetadata(url: string): Promise<ProofFileMetadata | null> {
  if (!privateProofId(url)) return null;
  const result: any = await api.get(url.slice(4) + '/metadata', { headers: { 'x-skip-cache': 'true' } });
  return result?.data ?? result;
}

export async function productProofBlob(url: string, signal?: AbortSignal): Promise<Blob> {
  const result: any = await api.get(url.slice(4), { responseType: 'blob', timeout: 20000, signal, headers: { 'x-skip-cache': 'true' } });
  const blob = result instanceof Blob ? result : result?.data;
  if (!(blob instanceof Blob) || !blob.type.startsWith('image/')) throw new Error('Không đọc được ảnh minh chứng.');
  return blob;
}

/** No token in the URL; the request is authorized before creating a local preview. */
export async function openProductProof(url: string) {
  if (!privateProofId(url)) { window.open(url, '_blank', 'noopener,noreferrer'); return; }
  const tab = window.open('about:blank', '_blank');
  if (!tab) throw new Error('Cho phép mở cửa sổ để xem ảnh minh chứng.');
  tab.opener = null;
  try {
    const objectUrl = URL.createObjectURL(await productProofBlob(url));
    if (tab) tab.location.replace(objectUrl);
    else throw new Error('Cho phép mở cửa sổ để xem ảnh minh chứng.');
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
  } catch (error) { tab?.close(); throw error; }
}
