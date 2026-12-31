import { lazy, Suspense } from 'react';
import { Edit2, House } from 'lucide-react';
import type { CustomerAddress } from '../../services/customer.service';

const AddressPreview = lazy(() => import('./AddressPreview'));

interface CustomerAddressCardProps {
  address: CustomerAddress;
  pending: boolean;
  saving: boolean;
  onEdit: (address: CustomerAddress) => void;
  onSetDefault: (id: string) => void;
}

export function CustomerAddressCard({ address, pending, saving, onEdit, onSetDefault }: CustomerAddressCardProps) {
  const normalizePart = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/\b(thanh pho|tp|phuong|quan|tinh|huyen|xa)\b/g, '').replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
  const [street, ...rest] = (address.detailAddress || '').split(/,\s*(?=(?:phường|xã|quận|huyện|thành phố|tỉnh|thị trấn)\s)/i);
  const detail = address.detailAddress || '';
  const phone = address.phoneNumber.replace(/^(0\d{3})(\d{3})(\d{3})$/, '$1 $2 $3');
  const missingParts = [address.wardName, address.districtName, address.provinceName].filter((part): part is string => Boolean(part) && !` ${normalizePart(detail)} `.includes(` ${normalizePart(part!)} `));
  const area = [address.wardName, address.districtName, address.provinceName].filter(Boolean).join(', ');
  const lat = Number(address.latitude);
  const lng = Number(address.longitude);
  const hasPoint = !!address.latitude && !!address.longitude && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat !== 0 || lng !== 0);

  return <article className="customer-address-card" aria-label={`Địa chỉ của ${address.fullName}`}>
    <div className="account-address">
      <House size={23}/>
      <div className="min-w-0 flex-1">
        <div className="flex items-center flex-wrap gap-3">
          <h3>{address.fullName}</h3>
          <span className="border-l border-[#EAE4D7] pl-3">{phone}</span>
          {address.isDefault && <small>Mặc định</small>}
        </div>
        <p>{street}</p>
        <p>{[...rest, ...missingParts].join(', ')}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {!address.isDefault && <button type="button" className="account-outline" disabled={saving} aria-pressed={pending} onClick={() => onSetDefault(pending ? '' : address.id)}>{pending ? 'Chờ lưu mặc định' : 'Đặt làm mặc định'}</button>}
        <button type="button" className="account-outline customer-address-edit" aria-label={`Sửa địa chỉ của ${address.fullName}`} onClick={() => onEdit(address)}>
          <Edit2 size={14}/>Chỉnh sửa
        </button>
      </div>
    </div>
    <Suspense fallback={<div className="account-map"/>}>
      <AddressPreview key={[lat, lng, area].join(':')} area={area} point={hasPoint ? [lat, lng] : null} onEdit={() => onEdit(address)}/>
    </Suspense>
  </article>;
}
