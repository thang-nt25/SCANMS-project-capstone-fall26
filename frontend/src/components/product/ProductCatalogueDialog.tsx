import { useEffect, useState } from 'react';
import api from '../../services/api';
import { Modal } from '../ui/Modal';
import { getSafeProductImageUrl } from '../../utils/marketplace.utils';
import { handleProductImageError } from '../../utils/image-fallback.utils';

export interface CatalogueProduct {id:string;storeId:string;title:string;sku:string;categoryName:string;productGroup?:string;description?:string;origin?:string;ingredients?:string;labelInfo?:string;imageUrl?:string;store:{id:string;name:string}}
export function ProductCatalogueDialog({storeId,onClose,onChoose}:{storeId?:string;onClose:()=>void;onChoose:(product:CatalogueProduct)=>Promise<void>|void}) {
  const [search,setSearch]=useState(''),[page,setPage]=useState(1),[pages,setPages]=useState(1);
  const [items,setItems]=useState<CatalogueProduct[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[choosing,setChoosing]=useState(''),[retry,setRetry]=useState(0);
  useEffect(()=>{setPage(1);},[search]);
  useEffect(()=>{const abort=new AbortController();setBusy(true);setError('');const timer=setTimeout(()=>{
    api.get('/products/internal-catalogue',{params:{storeId,search:search.trim(),page},signal:abort.signal,headers:{'x-skip-cache':'true'}}).then(res=>{if(abort.signal.aborted)return;const data=res.data?.data||res.data;if(!Array.isArray(data?.items))throw new Error();setItems(data.items);setPages(data.totalPages||1);}).catch(()=>{if(!abort.signal.aborted)setError('Không tải được danh mục nội bộ.');}).finally(()=>{if(!abort.signal.aborted)setBusy(false);});
  },250);return()=>{clearTimeout(timer);abort.abort();};},[storeId,search,page,retry]);
  return <Modal isOpen onClose={onClose} title="Chọn từ danh mục nội bộ" subtitle="Sản phẩm đã duyệt, cùng ngành hàng. Giá, tồn kho và minh chứng không được sao chép." stickyHeader maxWidth="3xl" overlayClassName="!z-[80]" className="product-catalogue-dialog product-dialog-v2">
    <input className="product-assist-search" aria-label="Tìm trong danh mục nội bộ" placeholder="Tìm tên sản phẩm hoặc SKU…" value={search} onChange={event=>setSearch(event.target.value)}/>
    {busy?<p role="status" className="product-assist-empty">Đang tải danh mục…</p>:error?<div className="product-assist-error" role="alert">{error}<button type="button" onClick={()=>setRetry(v=>v+1)}>Thử lại</button></div>:!items.length?<p className="product-assist-empty">Chưa có sản phẩm phù hợp trong danh mục đã duyệt.</p>:<div className="product-catalogue-list">{items.map(item=><div key={item.id}><img src={getSafeProductImageUrl(item.imageUrl)} onError={handleProductImageError} alt=""/><div><strong>{item.title}</strong><small>{item.sku} · {item.store.name}</small></div><button type="button" disabled={Boolean(choosing)} onClick={async()=>{setChoosing(item.id);try{await onChoose(item);}catch{setError('Không lấy được thông tin sản phẩm. Hãy thử lại.');}finally{setChoosing('');}}}>{choosing===item.id?'Đang lấy…':item.storeId===storeId?'Mở chỉnh sửa':'Dùng thông tin'}</button></div>)}</div>}
    <div className="product-assist-footer"><button type="button" disabled={page<=1||busy} onClick={()=>setPage(v=>v-1)}>Trước</button><span>{page} / {pages}</span><button type="button" disabled={page>=pages||busy} onClick={()=>setPage(v=>v+1)}>Sau</button><button type="button" onClick={onClose}>Đóng</button></div>
  </Modal>;
}
