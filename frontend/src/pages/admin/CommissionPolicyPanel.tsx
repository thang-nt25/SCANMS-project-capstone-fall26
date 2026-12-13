import { useEffect, useState } from 'react';
import api from '../../services/api';
import { tierService, type TierPolicy } from '../../services/tier.service';

type StorePolicy = {
  id: string; name: string; categoryName?: string | null;
  defaultCommissionRate: number; shopApprovalMaxRate: number;
  adminCeilingRate: number; commissionPolicyVersion: number;
};

const field = 'w-full rounded-lg border border-[#EAE4D7] bg-white px-3 py-2 text-[#1A1612] focus:border-[#B88E4F] focus:outline-none';
const button = 'rounded-lg bg-[#C59B58] px-4 py-2 font-semibold text-[#231D15] disabled:opacity-50';

export default function CommissionPolicyPanel() {
  const [tiers, setTiers] = useState<TierPolicy[]>([]);
  const [stores, setStores] = useState<StorePolicy[]>([]);
  const [editingTier, setEditingTier] = useState<TierPolicy | null>(null);
  const [editingStore, setEditingStore] = useState<StorePolicy | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const load = async () => {
    const [tierRows, response] = await Promise.all([
      tierService.getAllTiers(true), api.get('/stores/all-admin', { headers: { 'x-skip-cache': 'true' } }),
    ]);
    setTiers(tierRows);
    const res = response as any;
    setStores(res.data ?? res);
  };
  useEffect(() => { void load().catch((e) => setError(e.message)); }, []);
  const saveTier = async () => {
    if (!editingTier) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await tierService.updatePolicy(editingTier.id, {
        minRevenueThreshold: Number(editingTier.minRevenueThreshold),
        commissionMultiplier: Number(editingTier.commissionMultiplier),
        maintenanceRatio: Number(editingTier.maintenanceRatio), version: Number(editingTier.version),
      });
      await load(); setEditingTier(null); setNotice('Đã cập nhật chính sách bậc CTV.');
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  const saveStore = async () => {
    if (!editingStore) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await api.patch(`/stores/admin/${editingStore.id}/commission-policy`, {
        shopApprovalMaxRate: Number(editingStore.shopApprovalMaxRate),
        adminCeilingRate: Number(editingStore.adminCeilingRate),
        version: Number(editingStore.commissionPolicyVersion),
      });
      await load(); setEditingStore(null); setNotice('Đã cập nhật chính sách Deal của cửa hàng.');
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  return <div className="space-y-6 rounded-xl border border-[#EAE4D7] bg-[#FAF8F5] p-5 text-[#1A1612]">
    <header><h2 className="text-xl font-bold">Chính sách hoa hồng</h2><p className="text-[#7D715E]">Thay đổi chỉ áp dụng cho đơn và quyết định Deal mới. Đơn đã ghi snapshot giữ tỷ lệ cũ.</p></header>
    {error && <p role="alert" className="rounded-lg border border-[#DC2626] bg-white p-3 text-[#DC2626]">{error}</p>}
    {notice && <p role="status" className="rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] p-3">{notice}</p>}
    <section className="space-y-3"><h3 className="font-bold">Bậc CTV</h3><p className="text-sm text-[#7D715E]">Tỷ lệ tiêu chuẩn = tỷ lệ cơ bản của sản phẩm hoặc cửa hàng × hệ số bậc.</p>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">{tiers.map(tier => <article key={tier.id} className="rounded-xl border border-[#EAE4D7] bg-white p-4">
        <h4 className="font-semibold">{tier.name}</h4><p>{Number(tier.commissionMultiplier).toFixed(2)}x</p>
        <p className="text-sm">Lên hạng: {Number(tier.minRevenueThreshold).toLocaleString('vi-VN')} ₫</p>
        <p className="text-sm">Duy trì: {(Number(tier.maintenanceRatio) * 100).toFixed(0)}%</p>
        <button className="mt-2 font-semibold text-[#B88E4F]" onClick={() => setEditingTier({ ...tier })}>Chỉnh sửa</button>
      </article>)}</div>
      {editingTier && <div className="grid gap-3 rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] p-4 md:grid-cols-4">
        <strong>{editingTier.name}</strong>
        <label>Ngưỡng lên hạng (₫)<input className={field} type="number" min="0" value={editingTier.minRevenueThreshold} onChange={e => setEditingTier({ ...editingTier, minRevenueThreshold: Number(e.target.value) })} /></label>
        <label>Hệ số<input className={field} type="number" min="1" max="2" step="0.01" value={editingTier.commissionMultiplier} onChange={e => setEditingTier({ ...editingTier, commissionMultiplier: Number(e.target.value) })} /></label>
        <label>Tỷ lệ duy trì (0–1)<input className={field} type="number" min="0" max="1" step="0.01" value={editingTier.maintenanceRatio} onChange={e => setEditingTier({ ...editingTier, maintenanceRatio: Number(e.target.value) })} /></label>
        <div className="md:col-span-4 flex gap-3"><button className={button} disabled={busy} onClick={() => void saveTier()}>Lưu bậc</button><button disabled={busy} onClick={() => setEditingTier(null)}>Hủy</button></div>
      </div>}
    </section>
    <section className="space-y-3"><h3 className="font-bold">Quyền duyệt Deal theo cửa hàng</h3><p className="text-sm text-[#7D715E]">Trên ngưỡng Shop và không vượt trần: chuyển Admin duyệt. Deal phải cao hơn tỷ lệ tiêu chuẩn của các sản phẩm áp dụng.</p>
      <div className="grid gap-3 md:grid-cols-2">{stores.map(store => <article key={store.id} className="rounded-xl border border-[#EAE4D7] bg-white p-4">
        <h4 className="font-semibold">{store.name}</h4><p className="text-sm text-[#7D715E]">{store.categoryName || 'Cửa hàng nội bộ'}</p>
        <p>Shop tự duyệt đến {Number(store.shopApprovalMaxRate)}% · Trần Admin {Number(store.adminCeilingRate)}%</p>
        <button className="mt-2 font-semibold text-[#B88E4F]" onClick={() => setEditingStore({ ...store })}>Chỉnh sửa</button>
      </article>)}</div>
      {editingStore && <div className="grid gap-3 rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] p-4 md:grid-cols-3">
        <strong>{editingStore.name}</strong>
        <label>Shop tự duyệt đến (%)<input className={field} type="number" min="0" max="25" step="0.01" value={editingStore.shopApprovalMaxRate} onChange={e => setEditingStore({ ...editingStore, shopApprovalMaxRate: Number(e.target.value) })} /></label>
        <label>Trần Admin (%)<input className={field} type="number" min="0" max="25" step="0.01" value={editingStore.adminCeilingRate} onChange={e => setEditingStore({ ...editingStore, adminCeilingRate: Number(e.target.value) })} /></label>
        <div className="md:col-span-3 flex gap-3"><button className={button} disabled={busy} onClick={() => void saveStore()}>Lưu cửa hàng</button><button disabled={busy} onClick={() => setEditingStore(null)}>Hủy</button></div>
      </div>}
    </section>
  </div>;
}
