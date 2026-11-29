import { useState, type FormEvent } from 'react';
import { Loader2, Ticket, Store } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { Select } from '../../components/ui/Select';
import { CouponProductPicker } from '../../components/coupons/CouponProductPicker';

type Partner = { id?: string; storeId?: string; name?: string; storeName?: string; logoUrl?: string | null };

function StoreChoice({ store }: { store: Partner }) {
  const [failedLogo, setFailedLogo] = useState<string | null>(null);
  const name = store.name || store.storeName || 'Cửa hàng đối tác';
  return <span className="flex min-w-0 items-center gap-2.5" title={name}>
    <span className="grid size-7 shrink-0 place-items-center overflow-hidden rounded-lg border border-[#EAE4D7] bg-[#FAF8F5] text-[#B88E4F]" aria-hidden="true">
      {store.logoUrl && store.logoUrl !== failedLogo
        ? <img src={store.logoUrl} alt="" className="size-full object-contain" onError={() => setFailedLogo(store.logoUrl ?? null)} />
        : <Store size={15} />}
    </span>
    <span className="min-w-0 [overflow-wrap:anywhere]">{name}</span>
  </span>;
}

export function CouponProposalDialog({ open, onClose, stores, storeId, setStoreId, productIds, setProductIds, code, setCode, note, setNote, valid, validationError, error, success, busy, onSubmit }: {
  open: boolean; onClose: () => void; stores: Partner[]; storeId: string; setStoreId: (id: string) => void;
  code: string; setCode: (code: string) => void;
  productIds: string[]; setProductIds: (ids: string[]) => void;
  note: string; setNote: (note: string) => void;
  valid: boolean; validationError: string; error: string | null; success: string | null; busy: boolean; onSubmit: (event: FormEvent) => void;
}) {
  const selected = stores.find(s => (s.id || s.storeId) === storeId);
  return <Modal isOpen={open} onClose={onClose} title="Đề xuất mã" icon={<Ticket size={19} />} maxWidth="2xl" stickyHeader className="kc-proposal-dialog" bodyClassName="kc-proposal-body" footer={<div className="kc-proposal-actions"><button type="button" onClick={onClose}>Hủy</button><button type="submit" form="kol-coupon-proposal-form" disabled={!valid || busy || !selected || !productIds.length}>{busy ? <><Loader2 size={16} className="animate-spin" />Đang gửi…</> : 'Gửi đề xuất'}</button></div>}>
    <form id="kol-coupon-proposal-form" onSubmit={onSubmit} className="kc-proposal-form">
      {error && <p role="alert" className="kc-proposal-error">{error}</p>}
      {success && <p role="status" className="kc-proposal-success">{success}</p>}
      <div className="min-w-0">
        <label htmlFor="coupon-partner-store">Cửa hàng <span>*</span></label>
        <Select
          id="coupon-partner-store"
          aria-label="Chọn cửa hàng đề xuất mã"
          aria-describedby={!stores.length ? 'coupon-store-help' : undefined}
          value={storeId}
          onChange={event => setStoreId(event.target.value)}
          disabled={!stores.length || busy}
          searchable={stores.length > 5}
          searchPlaceholder="Tìm cửa hàng…"
          placeholder={stores.length ? 'Chọn cửa hàng' : 'Chưa có cửa hàng phù hợp'}
          triggerContent={selected ? <StoreChoice store={selected} /> : undefined}
          options={stores.map(store => ({
            value: store.id || store.storeId || '',
            label: store.name || store.storeName || 'Cửa hàng đối tác',
            content: <StoreChoice store={store} />,
          }))}
          className="w-full min-h-11 rounded-[10px] px-3 py-2 text-sm shadow-none"
          menuClassName="rounded-xl p-1 shadow-lg [&_[role=option]]:rounded-lg [&_[role=option]]:border-0 [&_[role=option]]:text-sm [&_[aria-selected=true]]:font-semibold [&_[aria-selected=true]]:text-[#715126]"
        />
        {!stores.length && <p id="coupon-store-help" className="kc-proposal-help">Bạn cần có cửa hàng đã chấp nhận hợp tác để đề xuất mã.</p>}
      </div>
      {open && selected && <CouponProductPicker key={storeId} storeId={storeId} selected={productIds} onChange={setProductIds} disabled={busy} />}
      <div><div className="kc-proposal-label"><label htmlFor="coupon-proposal-code">Mã mong muốn <span>*</span></label><span>{code.length}/20</span></div>
        <input id="coupon-proposal-code" aria-describedby="coupon-code-feedback" aria-invalid={Boolean(code && !valid)} value={code} onChange={event => setCode(event.target.value.toUpperCase().replace(/\s/g, ''))} maxLength={20} autoComplete="off" placeholder="Ví dụ: ANNHI10" required disabled={busy} />
        <p id="coupon-code-feedback" className={code && !valid ? 'kc-proposal-error' : 'kc-proposal-help'}>{code && !valid ? validationError : '4–20 ký tự, gồm chữ và số; có ít nhất một chữ cái.'}</p>
        <div className="kc-proposal-suggestions" aria-label="Gợi ý tên mã">{['GOCREVIEW', 'CHONCUATOI', 'KENHCUATOI'].map(value => <button key={value} type="button" onClick={() => setCode(value)} disabled={busy}>{value}</button>)}</div>
      </div>
      <div><label htmlFor="coupon-proposal-note">Ghi chú <small>Không bắt buộc</small></label><textarea id="coupon-proposal-note" value={note} onChange={event => setNote(event.target.value)} placeholder="Lời nhắn đề xuất mức ưu đãi hoặc chiến dịch gửi cửa hàng…" rows={3} disabled={busy} /></div>
      <p className="kc-proposal-notice">Shop Manager sẽ thiết lập mức giảm (3%–20%), trần giảm tối đa và thời hạn hiệu lực khi duyệt mã (trên 10% sẽ qua System Admin duyệt).</p>
    </form>
  </Modal>;
}
