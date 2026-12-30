import { handleProductImageError } from '@/utils/image-fallback.utils';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Users, MessageSquare, Award, UserPlus } from 'lucide-react';
import { aiRecommendationService, type KolMatchResult } from '../../services/ai-recommendation.service';
import { getSafeProductImageUrl } from '../../utils/marketplace.utils';
import type { Product } from '../../services/product.service';
import { ExclusiveOfferModal } from '../chat/ExclusiveOfferModal';
import { getKolPriceComparison } from '../../utils/ai-price.utils';
import { resolveMatchBadgeLabel } from '../ai/matching-settings';

interface Props { product: Product | null; isOpen: boolean; onClose: () => void }

/** Product context is preserved; empty/denied requests never fall back to invented rankings. */
export function ProductAiMatchDrawer({ product, isOpen, onClose }: Props) {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [recommendations, setRecommendations] = useState<KolMatchResult[]>([]);
  const [coldStartCount, setColdStartCount] = useState<number>(0);
  const [targetPrice, setTargetPrice] = useState<number>(0);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [resultPage, setResultPage] = useState(0);
  const [offering, setOffering] = useState<KolMatchResult | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isOpen || !product?.id) return;
    let active = true;
    setLoading(true); setError(''); setRecommendations([]); setOffering(null); setResultPage(0);
    aiRecommendationService.getRecommendationsForProduct(product.id, { limit: 5, mode: 'PERFORMANCE' }, true)
      .then(result => {
        if (!active) return;
        if (result.targetProduct?.productId !== product.id || !Array.isArray(result.recommendedKols)) throw new Error('Kết quả gợi ý không khớp sản phẩm.');
        setRecommendations(result.recommendedKols);
        setColdStartCount(result.summaryCounts?.coldStartCount ?? 0);
        setTargetPrice(Number(result.targetProduct?.price || 0));
      }).catch((caught: any) => { if (active) setError(caught?.response?.data?.message || caught?.message || 'Không tải được gợi ý CTV.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [isOpen, product?.id, reload]);
  useEffect(() => {
    if (!isOpen || offering) return;
    const previous = document.activeElement as HTMLElement | null;
    const scroll = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.current?.focus();
    function keydown(event: KeyboardEvent) {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); }
      if (event.key === 'Tab') {
        const nodes = dialog.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], [tabindex="0"]');
        if (!nodes?.length) return;
        const first = nodes[0], last = nodes[nodes.length - 1];
        if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    }
    window.addEventListener('keydown', keydown);
    return () => { document.body.style.overflow = scroll; window.removeEventListener('keydown', keydown); previous?.focus(); };
  }, [isOpen, offering, onClose]);
  if (!isOpen || !product) return null;
  return <>
    <div className="product-match-overlay fixed inset-0 z-50" onClick={onClose}>
      <div ref={dialog} tabIndex={-1} onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="ai-drawer-title" className="product-match-dialog">
        <header className="flex items-center justify-between border-b border-[#EAE4D7] bg-white p-4">
          <h2 id="ai-drawer-title" className="flex items-center gap-2 font-bold text-[#1A1612]"><Users size={18} strokeWidth={2} className="text-[#B88E4F]" />Gợi ý CTV cho sản phẩm</h2>
          <button type="button" onClick={onClose} aria-label="Đóng gợi ý CTV" className="rounded-[6px] p-2 text-[#7D715E] hover:bg-[#F3EFE6]"><X size={18} /></button>
        </header>
        <div className="product-match-context flex items-center gap-3 border-b border-[#EAE4D7] bg-white p-4">
          <img className="h-14 w-14 rounded-[8px] border border-[#EAE4D7] object-cover" src={getSafeProductImageUrl(product.imageUrl)} onError={handleProductImageError} alt="" />
          <div className="min-w-0"><p className="text-xs text-[#7D715E]">{product.categoryName}</p><h3 className="break-words font-semibold text-[#1A1612]">{product.title}</h3></div>
          {targetPrice > 0 && <span className="product-match-context-price">{targetPrice.toLocaleString('vi-VN')} ₫</span>}
        </div>
        <div className="product-match-body" aria-busy={loading}>
          <div className="product-match-intro"><strong>CTV phù hợp</strong><span>Điểm phù hợp /100 · Dùng để tham khảo</span></div>
          <div className="product-match-grid">
          {loading ? <p role="status" className="py-8 text-center text-sm text-[#7D715E]">Đang phân tích…</p> : error ? <div role="alert" className="text-sm text-[#DC2626]"><p>{error}</p><button type="button" onClick={() => setReload(v => v + 1)} className="mt-2 rounded-[6px] border border-[#EAE4D7] bg-white px-3 py-2 text-[#1A1612]">Thử lại</button></div> : recommendations.length === 0 ? <p className="py-8 text-center text-sm text-[#7D715E]">Chưa có CTV phù hợp với ngành hàng này.</p> : recommendations.slice(resultPage * 2, resultPage * 2 + 2).map(kol => <article key={kol.collaboratorId} className="rounded-[8px] border border-[#EAE4D7] bg-white p-4" data-kol-recommendation={kol.collaboratorId}>
            <div className="product-match-person"><span className="product-match-avatar" aria-hidden="true">{kol.fullName.trim().charAt(0)}</span><div className="min-w-0"><h4 className="break-words font-semibold text-[#1A1612]">{kol.fullName}</h4><p className="text-xs text-[#7D715E]">Hạng {kol.tierName} · {resolveMatchBadgeLabel(kol)}</p></div><span className="product-match-main-score">{kol.matchScore}<small>/100</small></span></div>
            <dl className="product-match-stats"><div><dt>Đơn đã giao</dt><dd>{kol.lifetimeStats.totalOrders.toLocaleString('vi-VN')}</dd></div><div><dt>Chuyển đổi</dt><dd>{(kol.lifetimeStats.totalClicks ?? 0) > 0 ? `${Number(kol.lifetimeStats.conversionRate).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%` : '—'}</dd></div><div><dt>Dữ liệu</dt><dd>{({ HIGH: 'Đầy đủ', MEDIUM: 'Trung bình', LOW: 'Còn ít' } as Record<string, string>)[kol.lifetimeStats.dataConfidence || 'LOW']}</dd></div></dl>
            {kol.lifetimeStats?.grossRevenue > 0 && (() => {
              const priceComp = getKolPriceComparison(kol.lifetimeStats?.avgSellingPrice, targetPrice);
              return (
                <div className="mt-2.5 flex items-center justify-between gap-2 rounded-[6px] border border-[#EAE4D7] bg-[#FAF8F5] px-3 py-1.5 text-xs">
                  <span className="text-[#7D715E]">
                    Doanh thu: <strong className="text-[#1A1612] tabular-nums">{Number(kol.lifetimeStats.grossRevenue).toLocaleString('vi-VN')} ₫</strong> · Giá TB: <strong className="text-[#1A1612] tabular-nums">{priceComp.formattedAvgPrice}</strong>
                  </span>
                  <span className={`shrink-0 rounded-[5px] px-2 py-0.5 text-[10px] font-bold ${priceComp.direction === 'MATCH' ? 'bg-[#FBF5EB] text-[#8C6226] border border-[#EEDFC6]' : 'bg-white text-[#7D715E] border border-[#EAE4D7]'}`}>
                    {priceComp.badgeText}
                  </span>
                </div>
              );
            })()}
            <section className="product-match-explanation" aria-label={`Đánh giá ${kol.fullName}`}><h5>Cơ sở gợi ý</h5><p>{kol.categoryMatchSource === 'SALES' ? `Có lịch sử bán hàng trong nhóm ${kol.matchedCategory || kol.lifetimeStats.primaryCategory || product.categoryName || 'ngành hàng của sản phẩm'}.` : kol.categoryMatchSource === 'PROFILE' ? 'Ngành trong hồ sơ phù hợp; chưa có đủ lịch sử bán hàng cùng nhóm.' : 'Chưa xác nhận độ khớp ngành từ lịch sử bán hàng; nên trao đổi trước khi hợp tác.'}</p></section>
            <div className="mt-4 flex flex-wrap gap-2"><button type="button" onClick={() => navigate('/merchant/kol-hub?kol=' + encodeURIComponent(kol.collaboratorId) + '&tab=messages')} className="inline-flex items-center gap-1 rounded-[6px] border border-[#EAE4D7] px-3 py-2 text-xs text-[#1A1612] hover:bg-[#FAF8F5]"><MessageSquare size={14} strokeWidth={2} />Trao đổi hợp tác</button><button type="button" onClick={() => setOffering(kol)} className="inline-flex items-center gap-1 rounded-[6px] bg-[#C59B58] px-3 py-2 text-xs font-semibold text-[#1A1612] hover:bg-[#B88E4F]"><Award size={14} strokeWidth={2} />Đề nghị thỏa thuận</button></div>
          </article>)}
          </div>
          {!loading && !error && recommendations.length > 2 && <nav className="product-match-pagination" aria-label="Chuyển trang gợi ý CTV"><span>{resultPage * 2 + 1}–{Math.min(resultPage * 2 + 2,recommendations.length)} / {recommendations.length} CTV</span><div><button type="button" disabled={resultPage === 0} onClick={() => setResultPage(page => page - 1)}>Trước</button><button type="button" disabled={(resultPage + 1) * 2 >= recommendations.length} onClick={() => setResultPage(page => page + 1)}>Tiếp</button></div></nav>}
        </div>
        <footer className="border-t border-[#EAE4D7] bg-white p-4 flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            onClick={() => navigate('/merchant/kol-hub?mode=ai-matching&productId=' + encodeURIComponent(product.id))}
            className="flex-1 rounded-[6px] border border-[#EAE4D7] bg-white hover:bg-[#FAF8F5] px-3.5 py-2.5 text-xs font-semibold text-[#1A1612] transition cursor-pointer"
          >
            Mở trang so sánh CTV
          </button>
          <button
            type="button"
            onClick={() => navigate('/merchant/kol-hub?mode=ai-matching&productId=' + encodeURIComponent(product.id) + '&kolTab=COLD_START')}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-[6px] border border-[#EEDFC6] bg-[#FBF5EB] hover:bg-[#F3EFE6] px-3.5 py-2.5 text-xs font-bold text-[#8C6226] transition cursor-pointer"
          >
            <UserPlus size={14} strokeWidth={2} className="text-[#C59B58]" />
            <span>Các CTV tiềm năng{coldStartCount > 0 ? ` (${coldStartCount})` : ''}</span>
          </button>
        </footer>
      </div>
    </div>
    {offering && <ExclusiveOfferModal collaborator={{ id: offering.collaboratorId, fullName: offering.fullName }} productId={product.id} onClose={() => setOffering(null)} onSuccess={() => { setOffering(null); navigate('/merchant/kol-hub?kol=' + encodeURIComponent(offering.collaboratorId) + '&tab=messages'); }} />}
  </>;
}
