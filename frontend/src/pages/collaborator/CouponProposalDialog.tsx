import './coupon-design.css';
import { useState, type FormEvent } from 'react';
import { Loader2, Ticket, Store, CirclePlus, Send } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { Select } from '../../components/ui/Select';
import { COUPON_PROPOSAL_NOTE_LIMIT, COUPON_PROPOSAL_NOTICE } from '../../components/coupons/coupon-proposal';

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

export function CouponProposalDialog({ open, onClose, stores, storeId, setStoreId, code, setCode, note, setNote, valid, validationError, error, success, busy, onSubmit, fixedStore = false }: {
  open: boolean; onClose: () => void; stores: Partner[]; storeId: string; setStoreId: (id: string) => void;
  code: string; setCode: (code: string) => void;
  note: string; setNote: (note: string) => void;
  valid: boolean; validationError: string; error: string | null; success: string | null; busy: boolean; onSubmit: (event: FormEvent) => void;
  fixedStore?: boolean;
}) {
  const selected = stores.find(s => (s.id || s.storeId) === storeId);
  const close = () => { if (!busy) onClose(); };
  const storeName = selected?.name || selected?.storeName || '';
  const suggestions = /greenbio/i.test(storeName) ? ['GREEN15', 'BIOGREEN', 'GOXANH'] : ['GOCREVIEW', 'CHONCUATOI', 'KENHCUATOI'];
  return <Modal isOpen={open} onClose={close} title="Đề xuất mã ưu đãi KOL" icon={<Ticket size={19} />} maxWidth="2xl" stickyHeader overlayClassName="z-[120]" className="kc-proposal-dialog" bodyClassName="kc-proposal-body" footer={<div className="kc-proposal-actions"><button type="button" onClick={close} disabled={busy}>Hủy</button><button type="submit" form="kol-coupon-proposal-form" disabled={!valid || busy || !selected || note.length > COUPON_PROPOSAL_NOTE_LIMIT}>{busy ? <><Loader2 size={16} className="animate-spin" />Đang gửi…</> :  <><Send size={17}/>Gửi đề xuất</>}</button></div>}>
    <div className="kc-compose">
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
          disabled={fixedStore || !stores.length || busy}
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

      <div><div className="kc-proposal-label"><label htmlFor="coupon-proposal-code">Mã mong muốn <span>*</span></label><span>{code.length}/20</span></div>
        <input id="coupon-proposal-code" aria-describedby="coupon-code-feedback" aria-invalid={Boolean(code && !valid)} value={code} onChange={event => setCode(event.target.value.toUpperCase().replace(/\s/g, ''))} maxLength={20} autoComplete="off" placeholder="Ví dụ: ANNHI10" required disabled={busy} />
        <p id="coupon-code-feedback" className={code && !valid ? 'kc-proposal-error' : 'kc-proposal-help'}>{code && !valid ? validationError : '4–20 ký tự, gồm chữ và số; có ít nhất một chữ cái.'}</p>
        <div className="kc-proposal-suggestions" aria-label="Gợi ý tên mã">{suggestions.map(value => <button key={value} type="button" onClick={() => setCode(value)} disabled={busy}><CirclePlus size={16}/>{value}</button>)}</div>
      </div>
      <div><div className="kc-proposal-label"><label htmlFor="coupon-proposal-note">Ghi chú <small>(tùy chọn)</small></label><span>{note.length}/{COUPON_PROPOSAL_NOTE_LIMIT}</span></div><textarea id="coupon-proposal-note" value={note} onChange={event => setNote(event.target.value)} maxLength={COUPON_PROPOSAL_NOTE_LIMIT} placeholder="Nhập lời nhắn cho cửa hàng…" rows={3} disabled={busy} /></div>
    </form>
    <aside className="kc-preview">
      <h3>Xem trước mã</h3>
      <div className="kc-voucher">
        <svg aria-hidden="true" viewBox="0 0 160 160" preserveAspectRatio="none">
          {Array.from({ length: 18 }, (_, i) => <path key={i} d={`M ${50+i*7} -5 Q ${54+i*3} 95 170 ${108+i*3} M ${i*6} 170 Q 80 ${80+i*3} 170 ${30+i*4}`}/>)}
        </svg>
        <Ticket size={24}/><strong data-long={code.length>10}>{code || 'MÃ ƯU ĐÃI'}</strong>
        <span>{storeName || 'Chưa chọn cửa hàng'}</span>
      </div>
      <dl className="kc-pairs">
        <div><dt>Phạm vi</dt><dd>Toàn cửa hàng</dd></div>
        <div><dt>Mức giảm</dt><dd>Cửa hàng thiết lập</dd></div>
      </dl>
      <p>{COUPON_PROPOSAL_NOTICE}</p>
    </aside>
    </div>
  </Modal>;
}
