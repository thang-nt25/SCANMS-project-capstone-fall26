import type { Product } from '../../services/product.service';
import { getSafeProductImageUrl } from '../../utils/marketplace.utils';
import { handleProductImageError } from '../../utils/image-fallback.utils';
import { Coins, Save } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { Modal } from '../ui/Modal';
import api from '../../services/api';

type Props = { product: Product; id: string; title: string; onClose: () => void; onSaved: () => void };

export function ProductCostDialog({ product, id, title, onClose, onSaved }: Props) {
  const url = '/shop/products/' + id + '/unit-cost';
  const form = useId();
  const [original, setOriginal] = useState<string | null>();
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    api.get(url, { headers: { 'x-skip-cache': 'true' } }).then(response => {
      if (!live) return;
      const value = (response.data?.data ?? response.data ?? response).amount;
      setOriginal(value);
      setAmount(value ?? '');
    }).catch(() => { if (live) setError('Không tải được giá vốn. Hãy đóng và thử lại.'); });
    return () => { live = false; };
  }, [url]);
  const valid = original !== undefined && /^\d{1,13}(\.\d{1,2})?$/.test(amount)
    && (original === null || Number(original) !== Number(amount));
  const variants = product.variants?.filter(v => v.isActive !== false) ?? [];
  const prices = variants.length ? variants.map(v => Number(v.price ?? product.price)) : [Number(product.price)];
  const range = (values: number[]) => [...new Set([Math.min(...values), Math.max(...values)])].map(n => n.toLocaleString('vi-VN')).join(' – ') + ' ₫';
  return <Modal isOpen stickyHeader maxWidth="5xl" className="catalog-cost" subtitle="Chi phí nhập hàng trên mỗi đơn vị" icon={<Coins size={18}/>} title="Giá vốn sản phẩm"
    onClose={() => { if (!busy) onClose(); }}
    footer={<div className="flex justify-end gap-3">
      <button type="button" className="rounded-lg border border-[#EAE4D7] px-4 py-2" disabled={busy} onClick={onClose}>Hủy</button>
      <button form={form} type="submit" className="flex items-center gap-2 rounded-lg bg-[#C59B58] px-4 py-2 font-semibold text-[#1A1612] disabled:opacity-50" disabled={busy || !valid}><Save size={16}/>{busy ? 'Đang lưu…' : 'Lưu giá vốn'}</button>
    </div>}>
    <form id={form} className="catalog-cost-layout" onSubmit={async event => {
      event.preventDefault();
      if (busy || !valid) return;
      setBusy(true);
      setError('');
      try { await api.post(url, { amount }); onSaved(); }
      catch { setError('Chưa lưu được giá vốn. Vui lòng thử lại.'); setBusy(false); }
    }}>
      <section>
        <img src={getSafeProductImageUrl(product.imageUrl)} alt="" onError={handleProductImageError}/>
        <h3>{title}</h3>
        <p>SKU: {product.sku || '—'}</p>
        <dl><dt>Giá bán</dt><dd>{range(prices)}</dd><dt>Tồn kho</dt><dd>{product.stockQuantity ?? '—'}</dd></dl>
      </section>
      <section>
      <div className="cost-current">
        <strong>Giá vốn đã lưu</strong>
        <p className="mt-1 text-sm">{original === undefined ? (error ? '' : 'Đang tải…') : original === null ? 'Chưa khai báo giá vốn' : Number(original).toLocaleString('vi-VN') + ' ₫'}</p>
      </div>
      <label className="grid gap-2 font-semibold">Giá vốn mỗi đơn vị (₫)
        <input type="number" min="0" max="9999999999999.99" step="0.01" inputMode="decimal" required
          className="rounded-lg border border-[#EAE4D7] p-3" placeholder="Nhập giá vốn" value={amount}
          disabled={busy || original === undefined} onChange={event => setAmount(event.target.value)}/>
      </label>
      {valid && <div className="cost-current" aria-live="polite"><strong>Giá bán trừ giá vốn</strong><p>{range(prices.map(price => price - Number(amount)))}</p><small>Chưa trừ thù lao và các chi phí khác.</small></div>}
      <p className="text-sm leading-6 text-[#675B48]">Áp dụng cho mọi phân loại của sản phẩm trên các đơn hoàn tất sau khi lưu. Hệ thống nhân giá vốn với số lượng từng sản phẩm trong đơn.</p>
      {error && <p role="alert" className="text-sm text-[#DC2626]">{error}</p>}
    </section></form>
  </Modal>;
}
