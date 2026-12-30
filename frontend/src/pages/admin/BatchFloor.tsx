import { useState } from 'react';
import { Settings } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { pricingApi, requestError } from '../../services/enterprise-pricing.service';

type Product = {
  id: string;
  title: string;
  sku: string;
  price: number;
  floorPrice?: number;
  store?: { name: string };
  variants?: { floorPrice?: number }[];
};
export function BatchFloor({
  items,
  refresh,
  loading,
}: {
  items: Product[];
  refresh: () => void;
  loading: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState(false);
  const selected = items.filter((p) => p.id in prices);
  const visible = confirm
    ? selected
    : items.filter((p) =>
        [p.title, p.sku, p.store?.name].join(' ').toLowerCase().includes(search.trim().toLowerCase()),
      );
  function close() {
    if (busy) return;
    setOpen(false);
    setConfirm(false);
    setPrices({});
    setSearch('');
    setReason('');
    setResults({});
  }
  async function save() {
    if (busy) return;
    if (!confirm) {
      setConfirm(true);
      return;
    }
    setBusy(true);
    const remaining = { ...prices },
      out = { ...results };
    for (const p of selected) {
      try {
        await pricingApi.floor(p.id, {
          floorPrice: Number(prices[p.id]),
          reason: reason.trim(),
          variants: [],
        });
        delete remaining[p.id];
        out[p.id] = 'Đã lưu';
      } catch (err) {
        out[p.id] = requestError(err);
      }
    }
    setPrices(remaining);
    setResults(out);
    setBusy(false);
    setConfirm(false);
    setSearch('');
    refresh();
  }
  return (
    <>
      <button className="pm-primary" disabled={loading} onClick={() => setOpen(true)}>
        <Settings size={16} />
        Cấu hình giá sàn
      </button>
      {open && (
        <Modal
          isOpen
          title="Cấu hình giá sàn"
          subtitle="Đặt giá sàn chung cho từng sản phẩm. Giá sàn riêng của phân loại được giữ nguyên."
          onClose={close}
          maxWidth="3xl"
        >
          <div className="pm-alerts pm-batch">
            {!confirm && (
              <input
                type="search"
                placeholder="Tìm sản phẩm, mã hàng, cửa hàng…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            )}
            {Object.keys(results).length > 0 && (
              <p role="status">
                Đã lưu {Object.values(results).filter((x) => x === 'Đã lưu').length} /{' '}
                {Object.keys(results).length} sản phẩm
              </p>
            )}
            <div className="max-h-[38vh] overflow-y-auto">
              {visible.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center gap-3 border-b border-[#eae4d7] py-3">
                  <label className="flex flex-1 items-center gap-3">
                    <input
                      disabled={confirm}
                      type="checkbox"
                      checked={p.id in prices}
                      onChange={(e) => {
                        const next = { ...prices };
                        if (e.target.checked) next[p.id] = '';
                        else delete next[p.id];
                        setPrices(next);
                      }}
                    />
                    <span>
                      {p.title}
                      <small>
                        {p.store?.name} · {p.sku} · Giá bán {Number(p.price).toLocaleString('vi-VN')} ₫
                      </small>
                      <small>
                        Giá sàn hiện tại{' '}
                        {p.floorPrice
                          ? Number(p.floorPrice).toLocaleString('vi-VN') + ' ₫'
                          : 'chưa thiết lập'}
                      </small>
                      {results[p.id] && <p>{results[p.id]}</p>}
                    </span>
                  </label>
                  {p.id in prices && (
                    <input
                      type="number"
                      aria-label={'Giá sàn ' + p.title}
                      min={1}
                      max={1e12}
                      disabled={confirm}
                      placeholder="Giá sàn mới (₫)"
                      value={prices[p.id]}
                      onChange={(e) => setPrices({ ...prices, [p.id]: e.target.value })}
                    />
                  )}
                </div>
              ))}
              {!visible.length && <p>Không có sản phẩm phù hợp.</p>}
            </div>
            <textarea
              placeholder="Lý do điều chỉnh (tối thiểu 10 ký tự)"
              maxLength={1000}
              disabled={confirm}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <div className="flex justify-end">
              <button disabled={busy} onClick={() => (confirm ? setConfirm(false) : close())}>
                {confirm ? 'Quay lại' : 'Đóng'}
              </button>
              <button
                className="pm-primary"
                disabled={
                  busy ||
                  !selected.length ||
                  reason.trim().length < 10 ||
                  selected.some((p) => {
                    const n = Number(prices[p.id]);
                    return !Number.isInteger(n) || n < 1 || n > 1e12;
                  })
                }
                onClick={() => void save()}
              >
                {busy ? 'Đang lưu…' : confirm ? 'Xác nhận lưu' : 'Kiểm tra'} · {selected.length} sản phẩm
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
