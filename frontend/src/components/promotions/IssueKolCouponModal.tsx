import { useId, useRef, useState } from 'react';
import VndAmountInput from '../wallet/TopUpAmountInput';
import type { FormEvent } from 'react';
import { Check, Loader2, Search, Tag, ShieldCheck } from 'lucide-react';
import { DateTimePicker } from '../common/DateTimePicker';
import { toVietnamDateTime, vietnamPickerNow } from '../../utils/date-time.utils';
import { Modal } from '../ui/Modal';

interface Props {
  partners: { id: string; fullName: string; email?: string; avatarUrl?: string }[];
  selectedId: string; code: string; discount: number; maxDiscountPercent?: number;
  maxDiscount: number; expiresAt: string; busy: boolean;
  minimumOrder?: number; onMinimumOrder?: (value: number) => void;
  onSelect: (id: string) => void; onCode: (value: string) => void; onDiscount: (value: number) => void;
  onMaxDiscount: (value: number) => void; onExpiresAt: (value: string) => void;
  onClose: () => void; onSubmit: (event: FormEvent) => void;
}
const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase();

export function IssueKolCouponModal(props: Props) {
  const formId = useId();
  const expiryCalendar = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState('');
  const [choosing, setChoosing] = useState(!props.selectedId);
  const selected = props.partners.find(partner => partner.id === props.selectedId);
  const query = normalize(search.trim());
  const visible = props.partners
    .filter(partner => normalize(`${partner.fullName} ${partner.email ?? ''}`).includes(query))
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));
  const maxPct = Math.max(3, Math.floor(props.maxDiscountPercent ?? 10));
  const presets = [...new Set((maxPct <= 10 ? [3, 5, 8, maxPct] : [5, 10, 15, maxPct]).filter(value => value >= 3 && value <= maxPct))].sort((a, b) => a - b);
  return <Modal isOpen title="Cấp mã độc quyền" subtitle="Ưu đãi dành riêng cho CTV đang hợp tác" icon={<Tag size={22}/>} maxWidth="3xl" className="issue-kol-dialog" stickyHeader bodyClassName="issue-kol-body" onClose={() => { if (!props.busy) props.onClose(); }} footer={<div className="issue-kol-footer"><span><ShieldCheck size={16}/> Chờ duyệt trước khi áp dụng</span><div><button type="button" disabled={props.busy} onClick={props.onClose} className="issue-kol-cancel">Hủy</button><button type="submit" form={formId} disabled={props.busy || !selected || !props.code.trim()} className="issue-kol-submit">{props.busy && <Loader2 size={15} className="animate-spin"/>}{props.busy ? 'Đang gửi…' : 'Gửi cấp mã'}</button></div></div>}>
    <form id={formId} onSubmit={event => { if (!selected) { event.preventDefault(); return; } props.onSubmit(event); }} className="issue-kol-form">
      <section className="issue-kol-section"><div className="issue-kol-section-title"><span>01</span><h4>CTV thụ hưởng <b>*</b></h4>{choosing && selected && <button type="button" disabled={props.busy} onClick={() => setChoosing(false)}>Giữ CTV đã chọn</button>}</div>
        {!choosing && selected ? <div className="issue-kol-selected"><span className="issue-kol-avatar" aria-hidden="true">{selected.fullName.charAt(0).toUpperCase()}{selected.avatarUrl && <img src={selected.avatarUrl} alt="" onError={event => { event.currentTarget.hidden = true; }}/>}</span><div className="issue-kol-identity"><strong>{selected.fullName}</strong><span>{selected.email}</span></div><span className="issue-kol-partner-state"><Check size={13}/> Đang hợp tác</span><button type="button" disabled={props.busy} onClick={() => { setChoosing(true); setSearch(''); }} className="issue-kol-change">Đổi CTV</button></div> : <div className="issue-kol-picker overflow-hidden rounded-xl border border-[#EAE4D7] bg-white">
          <label className="flex items-center gap-2 border-b border-[#EAE4D7] px-3"><Search size={17} className="shrink-0 text-[#7D715E]"/><input aria-label="Tìm CTV theo tên hoặc email" placeholder="Tìm tên hoặc email CTV…" value={search} disabled={props.busy} onChange={event => setSearch(event.target.value)} className="h-11 min-w-0 flex-1 border-0 bg-white text-sm outline-none"/></label>
          <div className="max-h-[190px] divide-y divide-[#EAE4D7] overflow-y-auto overscroll-contain [scrollbar-width:thin]" role="group" aria-label="Danh sách đối tác CTV">
            {!visible.length ? <p className="px-3 py-4 text-sm text-[#7D715E]">{search ? 'Không tìm thấy CTV phù hợp.' : 'Chưa có CTV đã chấp nhận hợp tác.'}</p> : visible.map(row => (
              <button
                key={row.id}
                type="button"
                disabled={props.busy}
                aria-pressed={props.selectedId === row.id}
                onClick={() => { props.onSelect(row.id); setChoosing(false); }}
                className={`issue-kol-option grid min-h-14 w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 rounded-none px-3 py-2 text-left enabled:hover:bg-[#FBF5EB] disabled:cursor-not-allowed ${props.selectedId === row.id ? 'is-selected' : ''}`}
              >
                <span aria-hidden="true" className="relative grid size-8 shrink-0 place-items-center overflow-hidden rounded-full border border-[#EAE4D7] bg-[#FAF8F5] text-xs font-semibold text-[#715126]">
                  {row.fullName.charAt(0).toUpperCase()}
                  {row.avatarUrl && <img src={row.avatarUrl} alt="" className="absolute inset-0 size-full object-cover" onError={event => { event.currentTarget.hidden = true; }} />}
                </span>
                <span className="min-w-0">
                  <strong className="block truncate text-sm font-semibold text-[#1A1612]" title={row.fullName}>{row.fullName}</strong>
                  {row.email && <span className="block truncate text-xs text-[#7D715E]" title={row.email}>{row.email}</span>}
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-[#FBF5EB] px-2 py-1 text-xs font-medium text-[#715126]">
                  {props.selectedId === row.id && <Check size={13} aria-hidden="true" />} Đang hợp tác
                </span>
              </button>
            ))}

          </div>
        </div>}
      </section>
      <section className="issue-kol-section"><div className="issue-kol-section-title"><span>02</span><h4>Điều kiện ưu đãi</h4></div>
      <div className="grid gap-4 sm:grid-cols-2"><label className="grid gap-2 text-sm font-medium">Tên mã ưu đãi *<input required disabled={props.busy} value={props.code} onChange={event => props.onCode(event.target.value.toUpperCase().replace(/\s/g, ''))} placeholder="Ví dụ: THAONHI10" className="h-11 w-full rounded-xl border border-[#EAE4D7] bg-white px-3 text-sm font-semibold outline-none focus:border-[#C59B58]"/></label><fieldset disabled={props.busy} className="m-0 min-w-0 border-0 p-0"><legend className="mb-2 text-sm font-medium">Mức giảm giá (3% – {maxPct}% theo ngành) *</legend><div className="grid grid-cols-5 gap-1.5">{presets.map(value => <button key={value} type="button" aria-pressed={props.discount === value} onClick={() => props.onDiscount(value)} className={`h-11 rounded-xl border text-xs font-medium ${props.discount === value ? 'border-[#D7BD94] bg-[#FBF5EB] text-[#715126]' : 'border-[#EAE4D7] bg-white text-[#7D715E]'}`}>{value}%</button>)}<input type="number" min={3} max={maxPct} required value={props.discount} onChange={event => props.onDiscount(Math.min(maxPct, Math.max(3, Number(event.target.value) || 3)))} className="h-11 w-full appearance-none rounded-xl border border-[#EAE4D7] bg-white px-1 text-center text-sm font-semibold outline-none focus:border-[#C59B58] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" aria-label="Nhập phần trăm giảm"/></div></fieldset></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-2 text-sm font-medium">Giảm tối đa / đơn (₫) *<VndAmountInput required pattern="[1-9][0-9]*0000" title="Nhập bội số của 10.000 đồng, tối thiểu 10.000 đồng" disabled={props.busy} value={props.maxDiscount ? String(props.maxDiscount) : ''} onAmountChange={digits => props.onMaxDiscount(Number(digits))} className="h-11 w-full rounded-xl border border-[#EAE4D7] bg-white px-3 text-sm font-semibold outline-none focus:border-[#C59B58]"/></label>
        <div className="min-w-0">
          <DateTimePicker
            label="Hết hạn · Giờ Việt Nam *"
            popoverTitle="Chọn thời hạn mã"
            value={props.expiresAt}
            onChange={props.onExpiresAt}
            minDateTime={toVietnamDateTime(new Date())}
            getCurrentDate={vietnamPickerNow}
            inlinePopoverRef={expiryCalendar}
            disabled={props.busy}
            required
            compact
            smallCalendar
          />
        </div>
      </div>
      <div ref={expiryCalendar} className="min-w-0 empty:hidden" />
      {props.onMinimumOrder && <label className="grid gap-2 text-sm font-medium">Đơn tối thiểu (₫)<VndAmountInput value={String(props.minimumOrder ?? 0)} disabled={props.busy} onAmountChange={digits => props.onMinimumOrder?.(Number(digits))} className="h-11 rounded-xl border border-[#EAE4D7] px-3" /></label>}
      </section>
      <div className="issue-kol-notice"><ShieldCheck size={18}/><p>Mã có hiệu lực sau khi Quản lý vận hành duyệt (tối đa {maxPct}% theo chính sách ngành; hệ thống tự đối chiếu giá sàn và hoa hồng trước khi kích hoạt). Mã cũ tại cửa hàng phải hết hạn hoặc được duyệt ngừng trước khi cấp mã mới.</p></div>
    </form>
  </Modal>;
}
