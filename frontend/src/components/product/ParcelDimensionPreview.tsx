import { useId } from 'react';
import { parcelPreviewGeometry, positiveParcelNumber } from '../../utils/parcel-preview';
import { Select } from '../ui/Select';

interface ParcelDimensions {
  packageWeight?: number | '';
  packageLength?: number | '';
  packageWidth?: number | '';
  packageHeight?: number | '';
}

export function ParcelDimensionPreview({ parcel, variants, selectedIndex, onSelect, common }: {
  parcel: ParcelDimensions;
  variants: { name: string }[];
  selectedIndex: number;
  onSelect: (index: number) => void;
  common: boolean;
}) {
  const titleId = useId();
  const length = positiveParcelNumber(parcel.packageLength);
  const width = positiveParcelNumber(parcel.packageWidth);
  const height = positiveParcelNumber(parcel.packageHeight);
  const weight = positiveParcelNumber(parcel.packageWeight);
  const shape = parcelPreviewGeometry(length, width, height);
  const number = (value: number) => value ? value.toLocaleString('vi-VN', { maximumFractionDigits: 2 }) : '—';
  const label = (name: string, value: number, position: number[], align: 'middle' | 'start' = 'middle') => (
    <text x={position[0]} y={position[1]} textAnchor={align}>
      <tspan x={position[0]}>{name}</tspan><tspan x={position[0]} dy="13">{number(value)} cm</tspan>
    </text>
  );
  return <aside className="product-shipping-diagram product-parcel-preview" aria-label="Minh họa kiện hàng">
    {!common && <Select aria-label="Phân loại xem kiện hàng" value={variants.length ? String(selectedIndex) : ''}
      options={variants.map((variant, index) => ({ value: String(index), label: variant.name || `Phân loại ${index + 1}` }))}
      placeholder="Chọn phân loại" disabled={!variants.length}
      onChange={event => onSelect(Number(event.target.value))}/>} 
    <svg viewBox="0 0 260 165" role="img" aria-labelledby={titleId}>
      <title id={titleId}>Kiện hàng: dài {number(length)} cm, rộng {number(width)} cm, cao {number(height)} cm</title>
      <g stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
        <path data-parcel-face="top" d={shape.top} fill="#FBF5EB"/>
        <path data-parcel-face="left" d={shape.left} fill="#FFFFFF"/>
        <path data-parcel-face="right" d={shape.right} fill="#F3EFE6"/>
        <path d={shape.seam} fill="none"/>
        <path d={shape.heightLine} fill="none"/>
      </g>
      <g fill="currentColor" fontSize="11" fontFamily="inherit">
        {label('Dài', length, shape.lengthLabel)}
        {label('Rộng', width, shape.widthLabel)}
        {label('Cao', height, shape.heightLabel, 'start')}
      </g>
    </svg>
    <div className="product-parcel-preview-weight"><span>Cân nặng thực tế</span><strong>{number(weight)} g</strong></div>
    <small>Minh họa tỷ lệ kiện hàng</small>
  </aside>;
}
