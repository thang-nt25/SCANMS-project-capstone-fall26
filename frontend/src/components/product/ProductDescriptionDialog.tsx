import { useState } from 'react';
import { Modal } from '../ui/Modal';
import { productDescriptionFromFacts } from '../../utils/product-label';

export function ProductDescriptionDialog({facts,onClose,onApply}:{facts:{title:string;origin:string;ingredients:string;labelInfo:string};onClose:()=>void;onApply:(text:string)=>void}) {
  const [text,setText]=useState(()=>productDescriptionFromFacts(facts)),[confirmed,setConfirmed]=useState(false);
  return <Modal isOpen onClose={onClose} title="Soạn mô tả từ thông tin đã xác nhận" subtitle="Chỉ ghép thông tin hiện có, không tự thêm công dụng hoặc thành phần." stickyHeader maxWidth="xl" className="product-description-dialog product-dialog-v2" overlayClassName="!z-[80]"
    footer={<div className="product-assist-footer"><button type="button" onClick={onClose}>Hủy</button><button type="button" className="product-primary" disabled={!confirmed||!text.trim()} onClick={()=>onApply(text.trim())}>Dùng mô tả này</button></div>}>
    <textarea className="product-description-preview" aria-label="Mô tả gợi ý" value={text} onChange={event=>setText(event.target.value)}/>
    <label className="product-description-confirm"><input type="checkbox" checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/>Tôi đã kiểm tra các thông tin dùng trong mô tả.</label>
  </Modal>;
}
