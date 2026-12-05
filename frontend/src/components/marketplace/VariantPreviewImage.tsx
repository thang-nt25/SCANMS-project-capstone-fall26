import { useEffect, useState } from 'react';
import { getSafeProductImageUrl, handleProductImageError } from '@/utils/marketplace.utils';

/** Keep the decoded photo visible until the requested SKU photo is ready. */
export function VariantPreviewImage({ src, fallback, alt }: { src: string; fallback: string; alt: string }) {
  const [shown, setShown] = useState({ src: fallback, alt });
  const [settled, setSettled] = useState('');
  useEffect(() => {
    let active = true;
    const candidates = [...new Set([src, fallback, getSafeProductImageUrl()])];
    const load = async () => {
      for (const candidate of candidates) {
        try {
          const image = new Image();
          await new Promise<void>((resolve, reject) => {
            image.onload = () => resolve();
            image.onerror = () => reject(new Error('Image unavailable'));
            image.src = candidate;
          });
          await image.decode().catch(() => undefined);
          if (active) {
            setShown({ src: candidate, alt });
            setSettled(src);
          }
          return;
        } catch { /* Try the product photo, then the neutral local fallback. */ }
        if (!active) return;
      }
      if (active) setSettled(src);
    };
    void load();
    return () => { active = false; };
  }, [src, fallback, alt]);
  return <div className="relative size-[72px] shrink-0" aria-busy={settled !== src}>
    <img src={shown.src} alt={shown.alt} onError={handleProductImageError} className="size-full rounded-xl border border-[#EAE4D7] bg-white object-contain p-1" />
    {settled !== src && <span aria-hidden="true" className="absolute bottom-1 right-1 size-2 rounded-full bg-[#C59B58] motion-safe:animate-pulse" />}
  </div>;
}
