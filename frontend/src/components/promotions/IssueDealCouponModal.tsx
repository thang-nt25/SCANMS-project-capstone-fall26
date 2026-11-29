import { useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Check, Loader2, Search, UserRound } from 'lucide-react';
import { DateTimePicker } from '../common/DateTimePicker';
import { toVietnamDateTime, vietnamPickerNow } from '../../utils/date-time.utils';
import { Modal } from '../ui/Modal';

interface Props {
  partners: { status?: string; id?: string; userId?: string; collaboratorId?: string; fullName?: string; email?: string; avatarUrl?: string; collaborator?: { id: string; fullName: string; email?: string } }[];
  storeId: string; selectedId: string; code: string; discount: number;
  maxDiscount: number; expiresAt: string; busy: boolean;
  onSelect: (id: string) => void; onCode: (value: string) => void; onDiscount: (value: number) => void;
  onMaxDiscount: (value: number) => void; onExpiresAt: (value: string) => void;
  onClose: () => void; onSubmit: (event: FormEvent) => void;
}
const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase();

export function IssueDealCouponModal(props: Props) {
  const formId = useId();
  const expiryCalendar = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState('');
  const [choosing, setChoosing] = useState(!props.selectedId);
  const options = props.partners.filter(partner => partner.status === 'APPROVED').map(partner => ({
    id: partner.collaboratorId || partner.collaborator?.id || partner.id || partner.userId || '',
    name: partner.collaborator?.fullName || partner.fullName || 'KOL',
    email: partner.collaborator?.email || partner.email || '',
    avatar: partner.avatarUrl,
  })).filter(partner => partner.id).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  const selected = options.find(partner => partner.id === props.selectedId);
  const visible = options.filter(row => normalize(row.name + ' ' + row.email).includes(normalize(search.trim())));
  return <Modal isOpen title="Cấp mã độc quyền" subtitle="KOL đã xác nhận hợp tác" maxWidth="2xl" stickyHeader bodyClassName="sm:px-6 sm:py-5" onClose={() => { if (!props.busy) props.onClose(); }} footer={<div className="flex justify-end gap-2"><button type="button" disabled={props.busy} onClick={props.onClose} className="min-h-10 rounded-xl border border-[#EAE4D7] bg-white px-5 text-sm text-[#7D715E]">Hủy</button><button type="submit" form={formId} disabled={props.busy || !selected || !props.code.trim()} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] px-5 text-sm font-semibold text-[#715126] hover:bg-[#F3EFE6] disabled:opacity-40">{props.busy && <Loader2 size={15} className="animate-spin"/>}{props.busy ? 'Đang cấp…' : 'Cấp mã'}</button></div>}>
    <form id={formId} onSubmit={event => { if (!selected) { event.preventDefault(); return; } props.onSubmit(event); }} className="grid gap-4">
      <div className="grid gap-2"><span className="text-sm font-medium text-[#1A1612]">KOL thụ hưởng *</span>
        {!choosing && selected ? <div className="flex items-center gap-3 rounded-xl border border-[#EEDFC6] bg-[#FDFAF5] p-3"><span className="grid size-9 shrink-0 place-items-center rounded-lg border border-[#EAE4D7] bg-white text-[#B88E4F]"><UserRound size={18}/></span><div className="min-w-0 flex-1"><strong className="block text-sm">{selected.name}</strong><span className="block truncate text-xs text-[#7D715E]">{selected.email}</span><span className="mt-1 block text-xs text-[#8C6226]">Đã chấp thuận hợp tác</span></div><button type="button" disabled={props.busy} onClick={() => { setChoosing(true); setSearch(''); }} className="rounded-lg border border-[#EAE4D7] bg-white px-3 py-2 text-xs text-[#715126]">Đổi</button></div> : <div className="overflow-hidden rounded-xl border border-[#EAE4D7] bg-white">
          <label className="flex items-center gap-2 border-b border-[#EAE4D7] px-3"><Search size={17} className="shrink-0 text-[#7D715E]"/><input aria-label="Tìm KOL theo tên hoặc email" placeholder="Tìm tên hoặc email KOL…" value={search} disabled={props.busy} onChange={event => setSearch(event.target.value)} className="h-11 min-w-0 flex-1 border-0 bg-white text-sm outline-none"/></label>
          <div className="max-h-[190px] divide-y divide-[#EAE4D7] overflow-y-auto overscroll-contain [scrollbar-width:thin]" role="group" aria-label="Danh sách đối tác KOL">
            {!visible.length ? <p className="px-3 py-4 text-sm text-[#7D715E]">{search ? 'Không tìm thấy KOL phù hợp.' : 'Chưa có đối tác phù hợp với bộ lọc.'}</p> : visible.map(row => (
              <button
                key={row.id}
                type="button"
                disabled={props.busy}
                aria-pressed={props.selectedId === row.id}
                onClick={() => { props.onSelect(row.id); setChoosing(false); }}
                className="grid min-h-14 w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 rounded-none px-3 py-2 text-left enabled:hover:bg-[#FBF5EB] disabled:cursor-not-allowed"
              >
                <span aria-hidden="true" className="relative grid size-8 shrink-0 place-items-center overflow-hidden rounded-full border border-[#EAE4D7] bg-[#FAF8F5] text-xs font-semibold text-[#715126]">
                  {row.name.charAt(0).toUpperCase()}
                  {row.avatar && <img src={row.avatar} alt="" className="absolute inset-0 size-full object-cover" onError={event => { event.currentTarget.hidden = true; }} />}
                </span>
                <span className="min-w-0">
                  <strong className="block truncate text-sm font-semibold text-[#1A1612]" title={row.name}>{row.name}</strong>
                  {row.email && <span className="block truncate text-xs text-[#7D715E]" title={row.email}>{row.email}</span>}
                </span>
                {props.selectedId === row.id && <Check size={15} className="text-[#B88E4F]" />}
              </button>
            ))}

          </div>
        </div>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2"><label className="grid gap-2 text-sm font-medium">Tên mã ưu đãi *<input required disabled={props.busy} value={props.code} onChange={event => props.onCode(event.target.value.toUpperCase().replace(/\s/g, ''))} placeholder="Ví dụ: THAONHI10" className="h-11 w-full rounded-xl border border-[#EAE4D7] bg-white px-3 text-sm font-semibold outline-none focus:border-[#C59B58]"/></label><fieldset disabled={props.busy} className="m-0 min-w-0 border-0 p-0"><legend className="mb-2 text-sm font-medium">Mức giảm giá (3% – 20%) *</legend><div className="grid grid-cols-5 gap-1.5">{[5, 10, 15, 20].map(value => <button key={value} type="button" aria-pressed={props.discount === value} onClick={() => props.onDiscount(value)} className={`h-11 rounded-xl border text-xs font-medium ${props.discount === value ? 'border-[#D7BD94] bg-[#FBF5EB] text-[#715126]' : 'border-[#EAE4D7] bg-white text-[#7D715E]'}`}>{value}%</button>)}<input type="number" min={3} max={20} required value={props.discount} onChange={event => props.onDiscount(Math.min(20, Math.max(3, Number(event.target.value) || 3)))} className="h-11 w-full rounded-xl border border-[#EAE4D7] bg-white px-2 text-center text-sm font-semibold outline-none focus:border-[#C59B58]" aria-label="Nhập phần trăm giảm"/></div></fieldset></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-2 text-sm font-medium">Giảm tối đa / đơn (₫) *<input required type="number" min={10000} step={10000} disabled={props.busy} value={props.maxDiscount} onChange={event => props.onMaxDiscount(Math.max(10000, Number(event.target.value) || 10000))} className="h-11 w-full rounded-xl border border-[#EAE4D7] bg-white px-3 text-sm font-semibold outline-none focus:border-[#C59B58]"/></label>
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
      {props.discount > 10 && <p className="m-0 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-xs font-semibold text-[#D97706]">Mức giảm {props.discount}% (&gt; 10%): Sau khi cấp sẽ tự động chuyển System Admin duyệt ngoại lệ.</p>}
      <p className="m-0 text-xs leading-relaxed text-[#7D715E]">Mã dùng không giới hạn trong thời hạn hiệu lực. Mã mới thay thế mã hiện tại của KOL tại Shop.</p>
    </form>
  </Modal>;
}
