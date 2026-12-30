import { MapPin, Power, RotateCcw } from 'lucide-react';
import { type AdminStoreOption } from '@/services/personnel.service';
import { handleStoreImageError } from '@/utils/image-fallback.utils';
import { AccountRowActions } from './AccountRowActions';

export function StoreDirectoryTable({ stores, onDetail, onToggle, onRestore }: {
  stores: AdminStoreOption[]; onDetail: (store: AdminStoreOption) => void;
  onToggle: (store: AdminStoreOption) => void; onRestore: (store: AdminStoreOption) => void;
}) {
  return <section aria-label="Danh sách cửa hàng" className="overflow-hidden rounded-[6px]! border border-[#EAE4D7] bg-white">
    <div className="overflow-x-auto"><table className="directory-store-table w-full min-w-[1040px] table-fixed border-collapse text-left text-[13px]">
      <colgroup><col style={{width:"25%"}}/><col style={{width:"18%"}}/><col style={{width:"18%"}}/><col style={{width:"13%"}}/><col style={{width:"13%"}}/><col style={{width:"13%"}}/></colgroup>
      <thead className="bg-[#FAF8F5] text-xs font-medium text-[#7D715E]"><tr className="border-b border-[#EAE4D7]">{['Cửa hàng / Ngành hàng','Quản lý phụ trách','Kho xuất hàng','Sản phẩm','Trạng thái','Thao tác'].map((label,index)=><th scope="col" key={label} className={`h-12 whitespace-nowrap px-4 font-semibold ${index===5?'text-right':''}`}>{label}</th>)}</tr></thead>
      <tbody className="divide-y divide-[#EAE4D7]">{!stores.length ? <tr><td colSpan={6} className="py-8 text-center text-xs text-[#7D715E]">Không tìm thấy cửa hàng phù hợp với bộ lọc.</td></tr> : stores.map(store=>{
        const warehouse=store.returnWarehouse;
        const ready=Boolean(warehouse?.contactName?.trim() && warehouse.contactPhone?.trim() && (warehouse.detailAddress?.trim() || (warehouse as any).address?.trim()) && Number(warehouse.ghnDistrictId)>0 && warehouse.ghnWardCode?.trim());
        const archived=Boolean(store.isDeleted);
        const manager=store.owner?.role==='SHOP_MANAGER' ? store.owner : null;
        return <tr key={store.id} className="h-[72px] transition-colors hover:bg-[#FAF8F5]">
          <td className="px-4 py-3"><div className="flex min-w-0 items-center gap-2.5"><span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-[4px]! border border-[#EEDFC6] bg-[#F3EFE6] text-xs font-semibold text-[#8F682E]">{store.logoUrl ? <img src={store.logoUrl} alt="" onError={handleStoreImageError} className="size-full object-contain" /> : store.name.slice(0,2).toUpperCase()}</span><div className="min-w-0"><p className="m-0 truncate font-semibold leading-5" title={store.name}>{store.name}</p><p className="m-0 truncate text-xs leading-5 text-[#7D715E]" title={store.categoryName || ''}>{store.categoryName || 'Chưa cập nhật ngành hàng'}</p></div></div></td>
          <td className="px-4 py-3"><p className="m-0 truncate text-xs font-medium leading-5" title={manager?.fullName}>{manager?.fullName || 'Chưa phân công'}</p>{manager?.email && <p title={manager.email} className="m-0 truncate text-xs leading-5 text-[#7D715E]">{manager.email}</p>}</td>
          <td className="px-4 py-3"><span className={`flex items-center gap-1.5 text-xs leading-5 ${ready?'text-[#8F682E]':'text-[#7D715E]'}`}><MapPin size={13} className="shrink-0" />{ready?'Đã cấu hình':'Thiếu cấu hình kho GHN'}</span>{warehouse?.warehouseName && <p className="m-0 truncate text-xs leading-5 text-[#7D715E]" title={warehouse.warehouseName}>{warehouse.warehouseName}</p>}</td>
          <td className="px-4 py-3 text-xs tabular-nums">{store._count?.products ?? '—'}</td>
          <td className="px-4 py-3"><span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-[#655A49]"><i aria-hidden="true" className={`size-1.5 rounded-full ${archived?'bg-[#7D715E]':store.isActive?'bg-[#059669]':'bg-[#D97706]'}`} />{archived?'Đã lưu trữ':store.isActive?'Hoạt động':'Tạm ngưng'}</span></td>
          <td className="px-4 py-3 text-right"><AccountRowActions name={store.name} entityLabel="cửa hàng" profileLabel="Xem chi tiết" active={!archived && store.isActive} statusLabel={archived?'Khôi phục cửa hàng':store.isActive?'Tạm ngưng cửa hàng':'Kích hoạt cửa hàng'} statusIcon={archived?RotateCcw:Power} onProfile={()=>onDetail(store)} onStatus={()=>archived?onRestore(store):onToggle(store)} /></td>
        </tr>;
      })}</tbody>
    </table></div>
  </section>;
}
