import api from '../../services/api';
import { useEffect, useRef, useState } from 'react';
import type { FormEventHandler } from 'react';
import { Check, ChevronDown, FlaskConical, Info, MapPin, Truck, X } from 'lucide-react';
import { handleProductImageError } from '../../utils/image-fallback.utils';
import { getSafeProductImageUrl } from '../../utils/marketplace.utils';

type Place = { id: number; name: string };

function usePlaces(provinceId?: number) {
  const [places, setPlaces] = useState<Place[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (provinceId === 0) return;
    let active = true;
    api.get('/shipping/ghn/sample-locations', {params: {provinceId}}).then(response => {
      if (!active) return;
      const rows = response.data ?? response;
      if (!Array.isArray(rows) || !rows.length) setFailed(true);
      else setPlaces(rows);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [provinceId]);
  return {places, failed};
}

function PlaceSelect({provinceId, initial, onChange}: {provinceId?:number; initial?:string; onChange?:(id:number)=>void}) {
  const {places,failed} = usePlaces(provinceId);
  const isProvince = provinceId === undefined;
  const label = isProvince ? 'Tỉnh/thành' : 'Phường/xã';
  const selected = places.find(p => p.name === initial);
  useEffect(() => { if (selected && onChange) onChange(selected.id); }, [selected,onChange]);
  return <label className="min-w-0">{label}
    <span className="relative mt-1 block">
    <select key={places.length} required name={isProvince ? 'testProvince' : 'testWard'}
      defaultValue={selected?.name ?? ''} onChange={e => onChange?.(places.find(p => p.name === e.target.value)?.id ?? 0)}
      className="flex h-10 w-full min-w-0 appearance-none items-center truncate border border-[#EAE4D7] bg-white pl-3 pr-9 focus:border-[#B88E4F] [&::picker-icon]:hidden">
      <option value="">{failed ? 'Lỗi tải danh mục GHN' : provinceId === 0 ? 'Chọn tỉnh/thành trước' : places.length ? 'Chọn ' + label.toLowerCase() : 'Đang tải…'}</option>
      {places.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}
    </select>
    <ChevronDown aria-hidden="true" size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#7D715E]" />
    </span>
  </label>;
}

function AddressPlaces({province, ward}: {province?:string; ward?:string}) {
  const [id,setId] = useState(0);
  return <>
    <PlaceSelect initial={province} onChange={setId} />
    <PlaceSelect key={id} provinceId={id} initial={ward} />
  </>;
}

interface Props {
  sample: {
    id?: string;
    recipientName?: string | null;
    recipientPhone?: string | null;
    shippingAddress?: string | null;
    status: string;
    product: { title: string; thumbnail?: string | null; imageUrl?: string | null; sku?: string | null };
  };
  manualTracking?: { value: string; onChange: (value: string) => void };
  busy: boolean;
  error: string;
  onAddressChange: () => void;
  onClose: () => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
}

export function SampleWaybillDialog({ sample, manualTracking, busy, error, onAddressChange, onClose, onSubmit }: Props) {
  const storageKey = sample.id ? 'sample-test-address:' + sample.id : null;
  type Address = { testAddress: string; testWard: string; testProvince: string; fromCatalog: boolean };
  const [saved, setSaved] = useState<Address | null>(() => {
    if (!storageKey || manualTracking) return null;
    try {
      const data = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
      if ([data?.testAddress, data?.testWard, data?.testProvince].every(v => typeof v === 'string' && v.trim())) {
        return { testAddress: data.testAddress, testWard: data.testWard, testProvince: data.testProvince, fromCatalog: data.fromCatalog === true };
      }
    } catch { /* Storage may be unavailable. */ }
    return null;
  });
  const needsReview = !!saved && !saved.fromCatalog && !manualTracking;
  const [editAddress, setEditAddress] = useState(needsReview);
  const [saveError, setSaveError] = useState('');
  function saveAddress(next: Address | null) {
    try {
      if (storageKey) {
        if (next) sessionStorage.setItem(storageKey, JSON.stringify(next));
        else sessionStorage.removeItem(storageKey);
      }
    } catch {
      setSaveError('Trình duyệt không cho phép lưu địa chỉ trong phiên này.');
      return;
    }
    setSaved(next);
    setSaveError('');
    onAddressChange();
    setEditAddress(false);
  }
  const dialogRef = useRef<HTMLDialogElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const canSubmit = manualTracking ? Boolean(manualTracking.value.trim()) : !needsReview;

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: 'nearest' });
  }, [error]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="sample-shipping-title"
      onCancel={event => { event.preventDefault(); if (editAddress) { setSaveError(''); setEditAddress(false); } else if (!busy) onClose(); }}
      className="sample-waybill-create m-auto max-h-[calc(100dvh-32px)] w-[calc(100%-24px)] max-w-[760px] overflow-hidden border border-[#EAE4D7] bg-white p-0 text-[#1A1612] shadow-xl backdrop:bg-[#231D15]/40"
    >
      <form onSubmit={event => {
        if (editAddress) {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const value = (name: string) => String(data.get(name) ?? '').trim();
          const testAddress = value('testAddress'), testWard = value('testWard'), testProvince = value('testProvince');
          if (!testAddress || !testWard || !testProvince || /,/.test(testWard + testProvince)) {
            setSaveError('Nhập đủ ba mục. Tên phường/xã và tỉnh/thành không chứa dấu phẩy.');
            return;
          }
          saveAddress({ testAddress, testWard, testProvince, fromCatalog: true });
          return;
        }
        if (busy || !canSubmit) {
          event.preventDefault();
          return;
        }
        onSubmit(event);
      }} className="flex max-h-[calc(100dvh-34px)] min-h-0 flex-col">
        <header className="sample-waybill-create-heading flex shrink-0 items-center justify-between gap-3 border-b border-[#EAE4D7] px-5 py-3">
          <div className="sample-waybill-create-title"><span><Truck size={21} aria-hidden="true" /></span><div><h3 id="sample-shipping-title">Tạo vận đơn gửi mẫu</h3><p>Giao Hàng Nhanh{sample.id ? ` · Yêu cầu #${sample.id.slice(0,8).toUpperCase()}` : ''}</p></div></div>
          <button type="button" aria-label="Đóng khung tạo vận đơn" disabled={busy} onClick={onClose}
            className="grid size-8 shrink-0 place-items-center rounded-lg text-[#7D715E] hover:bg-[#FAF8F5] disabled:opacity-50"><X size={18} aria-hidden="true" /></button>
        </header>

        <div className="sample-waybill-create-body min-h-0 overflow-y-auto overscroll-contain px-5 py-4 text-sm">
          <section className="sample-waybill-create-product" aria-label="Sản phẩm gửi mẫu">
            <img src={getSafeProductImageUrl(sample.product.thumbnail || sample.product.imageUrl || undefined, sample.product.title)} onError={handleProductImageError} alt={sample.product.title} />
            <div><span>Sản phẩm gửi mẫu</span><strong>{sample.product.title}</strong>{sample.product.sku && <small>SKU: {sample.product.sku}</small>}</div>
            <span className="sample-waybill-create-free">Mẫu miễn phí</span>
          </section>
          <section className="sample-waybill-create-recipient" aria-label="Thông tin người nhận">
            <h4><MapPin size={16} aria-hidden="true"/>Thông tin người nhận</h4>
            <div><strong>{sample.recipientName || 'Chưa cập nhật người nhận'}</strong><span>{sample.recipientPhone || 'Chưa cập nhật số điện thoại'}</span></div>
            <p>{saved && !manualTracking ? [saved.testAddress, saved.testWard, saved.testProvince].join(', ') : sample.shippingAddress || 'Chưa cập nhật địa chỉ'}</p>
            {!manualTracking && <>
              {needsReview && <p role="status" className="text-xs text-[#805B27]">Địa chỉ cũ được nhập tay. Chọn lại phường/xã từ danh sách GHN rồi lưu thay đổi.</p>}
              {editAddress ? <>
                <fieldset disabled={busy} className="mt-3 grid min-w-0 grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                <label className="sm:col-span-2">Số nhà, đường hoặc thôn
                  <input autoFocus required name="testAddress" maxLength={500} defaultValue={saved?.testAddress ?? sample.shippingAddress?.split(',').slice(0,-3).join(', ')}
                    className="mt-1 block h-10 w-full border border-[#EAE4D7] px-3 focus:border-[#B88E4F]" />
                </label>
                <AddressPlaces province={saved?.testProvince ?? sample.shippingAddress?.split(',').pop()?.trim()} ward={saved?.testWard} />
                <small className="sm:col-span-2 text-[#7D715E]">Chỉ lưu cho yêu cầu này trong tab hiện tại. GHN sẽ kiểm tra khi tạo mã.</small>
              </fieldset>
                <div className="mt-3 flex justify-end! gap-2">
                  <button type="button" className="h-9 border border-[#EAE4D7] px-4 text-xs" onClick={() => { setSaveError(''); setEditAddress(false); }}>Hủy</button>
                  <button type="submit" className="h-9 bg-[#C59B58] px-4 text-xs font-semibold text-[#231D15]">Lưu thay đổi</button>
                </div>
              </> : <>
              {saved && <>
                <input type="hidden" name="testAddress" value={saved.testAddress} />
                <input type="hidden" name="testWard" value={saved.testWard} />
                <input type="hidden" name="testProvince" value={saved.testProvince} />
                <small role="status">Đã lưu địa chỉ thử nghiệm trong tab này</small>
              </>}
              <div className="mt-2 flex gap-3 text-xs font-semibold text-[#805B27]">
                <button type="button" className="h-9 border border-[#EEDFC6] bg-[#FBF5EB] px-3" disabled={busy} onClick={() => { onAddressChange(); setSaveError(''); setEditAddress(true); }}>Sửa địa chỉ</button>
                {saved && <button type="button" disabled={busy} onClick={() => saveAddress(null)}>Dùng lại địa chỉ gốc</button>}
              </div>
              </>}
              {saveError && <p role="alert">{saveError}</p>}
            </>}
          </section>

          {error && <div ref={errorRef} role="alert" className="mt-2 text-xs text-[#991B1B]">
            {error.includes('GHN thử nghiệm chưa xác nhận được địa chỉ') ? 'GHN chưa xác nhận địa chỉ. Kiểm tra lại phường/xã và tỉnh/thành.' : error}
          </div>}
          <div className="sample-waybill-create-options">
            {manualTracking ? (
              <label className="block text-xs font-semibold">
                Mã vận đơn
                <input required disabled={busy} value={manualTracking.value} onChange={event => manualTracking.onChange(event.target.value)}
                  className="mt-2 h-10 w-full rounded-lg border border-[#EAE4D7] px-3" />
              </label>
            ) : (
              <>
                <div className="sample-waybill-create-choice border border-[#EEDFC6] bg-[#FBF5EB] text-[#231D15]" aria-label="Loại vận đơn: GHN thử nghiệm">
                  <FlaskConical size={19} aria-hidden="true"/>
                  <span><strong>GHN thử nghiệm</strong><small>Nếu GHN từ chối địa chỉ, SCANMS sẽ tạo mã mô phỏng SIM.</small></span>
                  <Check size={15} className="sample-waybill-choice-check" aria-hidden="true"/>
                </div>
                <dl className="sample-waybill-create-costs">
                  <div><dt>KOL trả khi nhận hàng</dt><dd>0 ₫<small>Không thu hộ (COD)</small></dd></div>
                  <div><dt>Cước vận chuyển</dt><dd>Chỉ thử nghiệm<small>Không tính vào phí thực tế</small></dd></div>
                </dl>
              </>
            )}
          </div>


        </div>

        {!editAddress && <footer className="sample-waybill-create-footer shrink-0 border-t border-[#EAE4D7] px-5 py-3">
          {!manualTracking && <p><Info size={14} aria-hidden="true" />Vận đơn thử nghiệm không giao hàng thật.</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" disabled={busy} onClick={onClose} className="h-10 rounded-none! border border-[#EAE4D7] px-3 text-xs font-semibold text-[#655A49] hover:bg-[#FAF8F5] disabled:opacity-50">Hủy</button>
            <button type="submit" disabled={busy || !canSubmit}
              className="min-h-10 rounded-none! bg-[#C59B58]! px-4 text-xs font-bold text-[#231D15] hover:bg-[#B88E4F]! disabled:opacity-50">
              {busy ? 'Đang xử lý…' : manualTracking ? 'Xác nhận đã gửi hàng' : 'Tạo vận đơn thử nghiệm'}
            </button>
          </div>
        </footer>}
      </form>
    </dialog>
  );
}
