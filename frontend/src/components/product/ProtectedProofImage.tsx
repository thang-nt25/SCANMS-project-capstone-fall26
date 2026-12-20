import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { privateProofId, productProofBlob } from '../../services/product-evidence.service';

type Preview = { request: Promise<Blob>; controller: AbortController };
const ProofContext = createContext<Map<string, Preview> | null>(null);

export function ProofPreviewScope({ children, initial }: { children: ReactNode; initial?: Map<string, Preview> }) {
  const [cache] = useState(() => initial ?? new Map<string, Preview>());
  useEffect(() => () => {
    for (const entry of cache.values()) entry.controller.abort();
    cache.clear();
  }, [cache]);
  return <ProofContext.Provider value={cache}>{children}</ProofContext.Provider>;
}

export function ProtectedProofImage({ url, alt }: {url:string;alt:string}) {
  const cache = useContext(ProofContext);
  const [source, setSource] = useState('');
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setSource(''); setFailed(false);
    if (!privateProofId(url)) { setSource(url); return; }
    let preview = cache?.get(url);
    if (!preview || attempt > 0) {
      const controller = new AbortController();
      preview = { controller, request: productProofBlob(url, controller.signal) };
      cache?.set(url, preview);
    }
    const entry = preview;
    let live = true;
    let objectUrl = '';
    void entry.request.then(blob => {
      if (!live) return;
      objectUrl = URL.createObjectURL(blob);
      setSource(objectUrl);
    }).catch(() => {
      if (cache?.get(url) === entry) cache.delete(url);
      if (live) setFailed(true);
    });
    return () => {
      live = false;
      if (!cache) entry.controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url, attempt, cache]);
  return source && !failed ? <img src={source} alt={alt} onError={() => setFailed(true)} decoding="async"/> : failed
    ? <span role="button" tabIndex={0} onClick={event=>{event.preventDefault();event.stopPropagation();setAttempt(value=>value+1);}} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();event.stopPropagation();setAttempt(value=>value+1);}}}>Không tải được ảnh · Thử lại</span>
    : <span role="status">Đang tải ảnh…</span>;
}
