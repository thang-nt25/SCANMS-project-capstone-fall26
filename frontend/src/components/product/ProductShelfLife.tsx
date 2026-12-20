import { useState } from 'react';
import { Select } from '../ui/Select';

const units = [
  { value: 'ngày', label: 'Ngày' },
  { value: 'tháng', label: 'Tháng' },
  { value: 'năm', label: 'Năm' },
  { value: 'custom', label: 'Theo nhãn' },
];

export function ProductShelfLife({value, onChange}: {value:string; onChange:(next:string)=>void}) {
  const [preferred, setPreferred] = useState('tháng');
  const parsed = value.trim().match(/^(\d+)\s*(ngày|tháng|năm)$/iu);
  const unit = value && !parsed ? 'custom' : preferred === 'custom' ? preferred : parsed?.[2].toLowerCase() ?? preferred;
  const custom = unit === 'custom';
  const amount = parsed?.[1] ?? '';
  return <>
    <label className="product-entry-shelf-life">Hạn sử dụng
      <input aria-label="Hạn sử dụng" value={custom ? value : amount}
        inputMode={custom ? 'text' : 'numeric'} maxLength={custom ? 200 : 6}
        placeholder={custom ? 'Nhập theo nhãn sản phẩm' : 'Ví dụ: 36'}
        onChange={event=>{
          const next=event.target.value;
          if (custom) onChange(next);
          else if (/^\d*$/.test(next)) onChange(next ? next+' '+unit : '');
        }}/>
    </label>
    <label className="product-spec-unit">Đơn vị thời hạn
      <Select aria-label="Đơn vị thời hạn" portal value={unit} options={units}
        onChange={event=>{
          const next=event.target.value;
          if(next!=='custom' && value && !parsed) return;
          setPreferred(next);
          if(next!=='custom' && amount) onChange(amount+' '+next);
        }}/>
      {custom && value && !parsed && <small>Xóa nội dung theo nhãn để chọn đơn vị khác.</small>}
    </label>
  </>;
}
