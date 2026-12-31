import { useId, useLayoutEffect, useRef, useState } from 'react';
import VndAmountInput from '../wallet/TopUpAmountInput';
import type { FormEvent } from 'react';
import { Users, Send, Loader2, Search, Tag, Package } from 'lucide-react';
import { DateTimePicker } from '../common/DateTimePicker';
import { toVietnamDateTime, vietnamPickerNow } from '../../utils/date-time.utils';
import { Modal } from '../ui/Modal';

interface Props {
  partners: { id: string; fullName: string; email?: string; avatarUrl?: string }[];
  selectedId: string; code: string; discount: number;
  maxDiscount: number; expiresAt: string; busy: boolean;
  minimumOrder?: number; onMinimumOrder?: (value: number) => void;
  onSelect: (id: string) => void; onCode: (value: string) => void; onDiscount: (value: number) => void;
  onMaxDiscount: (value: number) => void; onExpiresAt: (value: string) => void;
  onClose: () => void; onSubmit: (event: FormEvent) => void;
}
const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase();

export function IssueKolCouponModal(props: Props) {
  const formId = useId();
  const [manualDiscount, setManualDiscount] = useState(false);
  const expiryCalendar = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState('');
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    list.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({block:'nearest'});
  }, [props.selectedId]);
  const selected = props.partners.find(partner => partner.id === props.selectedId);
  const query = normalize(search.trim());
  const visible = props.partners
    .filter(partner => normalize(`${partner.fullName} ${partner.email ?? ''}`).includes(query))
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));
  const expiry = props.expiresAt ? Date.parse(props.expiresAt.slice(0,16) + ':00+07:00') : NaN;
  const days = Math.ceil((expiry - Date.now()) / 86400000);
  const summary = [
    selected ? '1 KOL' : 'Chưa chọn KOL',
    `Giảm ${props.discount}%`,
    props.maxDiscount ? `Tối đa ${props.maxDiscount.toLocaleString('vi-VN')} ₫` : '',
    props.minimumOrder ? `Đơn từ ${props.minimumOrder.toLocaleString('vi-VN')} ₫` : '',
    Number.isFinite(days) ? (days > 0 ? `${days} ngày` : 'Đã hết hạn') : 'Chưa chọn hạn',
  ].filter(Boolean).join(' · ');
  return <Modal isOpen title="Cấp mã độc quyền" icon={<Tag size={22}/>} maxWidth="4xl" className="issue-kol-dialog" stickyHeader bodyClassName="issue-kol-body" onClose={() => { if (!props.busy) props.onClose(); }} footer={<div className="issue-kol-footer"><span aria-live="polite" title="Chờ duyệt trước khi áp dụng"><Package size={17}/>{summary}</span><div><button type="button" disabled={props.busy} onClick={props.onClose} className="issue-kol-cancel">Hủy</button><button type="submit" form={formId} disabled={props.busy || !selected || !props.code.trim()} className="issue-kol-submit">{props.busy ? <Loader2 size={15} className="animate-spin"/> : <Send size={16}/>}{props.busy ? 'Đang gửi…' : 'Gửi cấp mã'}</button></div></div>}>
    <form id={formId} onSubmit={event => { if (!selected) { event.preventDefault(); return; } props.onSubmit(event); }} className="issue-kol-form">
      <section className="issue-kol-section"><div className="issue-kol-section-title"><Users size={20}/><h4>Chọn đối tác KOL</h4></div>
        <div className="issue-kol-picker">
          <label className="flex items-center gap-2 border-b border-[#EAE4D7] px-3"><Search size={17} className="shrink-0 text-[#7D715E]"/><input aria-label="Tìm KOL theo tên hoặc email" placeholder="Tìm tên hoặc email KOL…" value={search} disabled={props.busy} onChange={event => setSearch(event.target.value)} className="h-11 min-w-0 flex-1 border-0 bg-white text-sm outline-none"/></label>
          <div ref={list} className="max-h-[190px] divide-y divide-[#EAE4D7] overflow-y-auto overscroll-contain [scrollbar-width:thin]" role="group" aria-label="Danh sách đối tác KOL">
            {!visible.length ? <p className="px-3 py-4 text-sm text-[#7D715E]">{search ? 'Không tìm thấy KOL phù hợp.' : 'Chưa có KOL đã chấp nhận hợp tác.'}</p> : visible.map(row => (
              <button
                key={row.id}
                type="button"
                disabled={props.busy}
                aria-pressed={props.selectedId === row.id}
                onClick={() => { props.onSelect(row.id); }}
                className={`issue-kol-option grid min-h-14 w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 rounded-none px-3 py-2 text-left enabled:hover:bg-[#FBF5EB] disabled:cursor-not-allowed ${props.selectedId === row.id ? 'is-selected' : ''}`}
              >
                <span aria-hidden="true" className="relative grid size-8 shrink-0 place-items-center overflow-hidden rounded-full border border-[#EAE4D7] bg-[#FAF8F5] text-xs font-semibold text-[#715126]">
                  {row.fullName.trim().split(/\s+/).slice(-2).map(part => part[0]).join('').toUpperCase()}
                  {row.avatarUrl && <img src={row.avatarUrl} alt="" className="absolute inset-0 size-full object-cover" onError={event => { event.currentTarget.hidden = true; }} />}
                </span>
                <span className="min-w-0">
                  <strong className="block truncate text-sm font-semibold text-[#1A1612]" title={row.fullName}>{row.fullName}</strong>
                  {row.email && <span className="block truncate text-xs text-[#7D715E]" title={row.email}>{row.email}</span>}
                </span>
                <span aria-hidden="true" className="issue-choice" />
              </button>
            ))}

          </div>
        </div>
      </section>
      <section className="issue-kol-section"><div className="issue-kol-section-title"><Tag size={20}/><h4>Điều kiện ưu đãi</h4></div>
        <label>Mã ưu đãi *
          <input required disabled={props.busy} value={props.code} onChange={event => props.onCode(event.target.value.toUpperCase().replace(/\s/g, ''))} placeholder="Ví dụ: CAHO10"/>
        </label>
        <fieldset disabled={props.busy}>
          <legend>Mức giảm * <small>3% – 20%</small></legend>
          <div className="issue-presets">
            {[5,10,15,20].map(value => <button key={value} type="button" aria-pressed={!manualDiscount && props.discount === value} onClick={() => { setManualDiscount(false); props.onDiscount(value); }}>{value}%</button>)}
            <span className="issue-amount">
              <input type="number" inputMode="numeric" min={3} max={20} step={1}
                aria-label="Nhập phần trăm giảm" placeholder="Nhập" required={manualDiscount}
                value={manualDiscount ? props.discount || '' : ''}
                onChange={event => {
                  setManualDiscount(true);
                  props.onDiscount(Number(event.target.value));
                }}/>
              <b>%</b>
            </span>
          </div>
        </fieldset>
        <div className="issue-amounts">
          <label>Giảm tối đa / đơn *
            <span className="issue-amount">
              <VndAmountInput required disabled={props.busy} value={props.maxDiscount ? String(props.maxDiscount) : ''}
                onAmountChange={digits => props.onMaxDiscount(Number(digits))}/>
              <b>₫</b>
            </span>
          </label>
          {props.onMinimumOrder && <label>Đơn tối thiểu
            <span className="issue-amount">
              <VndAmountInput value={String(props.minimumOrder ?? 0)} disabled={props.busy} onAmountChange={digits => props.onMinimumOrder?.(Number(digits))}/>
              <b>₫</b>
            </span>
          </label>}
        </div>
        <div className="min-w-0">
          <div className="issue-expiry">Thời điểm hết hạn * <small>Giờ Việt Nam</small></div>
          <DateTimePicker
            aria-label="Thời điểm hết hạn · Giờ Việt Nam"
            popoverTitle="Chọn thời hạn mã"
            value={props.expiresAt}
            onChange={props.onExpiresAt}
            minDateTime={toVietnamDateTime(new Date())}
            getCurrentDate={vietnamPickerNow}
            popoverPortalRef={expiryCalendar}
            popoverWidth={304}
            disabled={props.busy}
            required
            compact
            smallCalendar
          />
        </div>
      </section>
    </form>
    <div ref={expiryCalendar} />
  </Modal>;
}
