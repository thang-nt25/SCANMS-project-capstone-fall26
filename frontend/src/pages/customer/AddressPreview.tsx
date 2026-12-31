import { useState } from 'react';
import { useAddressArea } from './useAddressArea';
import L from 'leaflet';
import { MapContainer, Marker } from 'react-leaflet';
import { MapTiles } from '../../components/customer/AddressLocationPicker';
import { addressMapClassName, addressMarkerHtml } from '../../components/customer/address-map.presentation';

const icon = L.divIcon({ html: addressMarkerHtml, className: '', iconSize: [34, 34], iconAnchor: [17, 34] });

type Point = [number, number];
export default function AddressPreview({ point, area, onEdit }: { point: Point | null; area: string; onEdit: () => void }) {
  const [failed, setFailed] = useState(false);
  const [revision, retry] = useState(0);
  const lookup = useAddressArea(area, !point);
  const center = point ?? lookup.data;
  if (!center) return <div className="account-map grid place-content-center justify-items-center gap-2 text-sm">
    <span role="status">{lookup.isFetching ? 'Đang tìm khu vực…' : 'Chưa xác định được khu vực'}</span>
    <button type="button" className="account-primary" onClick={onEdit}>Chọn vị trí</button>
  </div>;
  return <div className="account-map">
    <MapContainer center={center} zoom={16} className={addressMapClassName}
      scrollWheelZoom={false} zoomControl={false} dragging={false} doubleClickZoom={false}
      touchZoom={false} keyboard={false} boxZoom={false}>
      <MapTiles key={revision} revision={revision} onError={setFailed}/>
      {point && <Marker position={point} icon={icon} interactive={false} keyboard={false}/>}
    </MapContainer>
    {!point && !failed && <button type="button" onClick={onEdit}
      className="absolute top-2 left-2 z-10 rounded-md border border-[#EEDFC6] bg-white px-3 py-2 text-xs font-semibold text-[#805720] shadow-sm">
      Khu vực ước tính · Chọn vị trí
    </button>}
    {failed && <div className="absolute inset-0 z-10 grid place-content-center justify-items-center gap-2 bg-white/75 text-sm">
      <span>Chưa tải được bản đồ</span>
      <button type="button" className="account-primary" onClick={() => retry(n => n + 1)}>Tải lại bản đồ</button>
    </div>}
  </div>;
}
