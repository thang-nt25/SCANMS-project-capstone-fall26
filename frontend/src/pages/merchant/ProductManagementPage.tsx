import { Layers as CatalogLayers, Store as CatalogStore, Clock3 as CatalogClock, CircleX as CatalogRejected, Check as CatalogCheck, Eye as CatalogEye, Star as CatalogStar } from 'lucide-react';
import { ProductCostDialog } from '../../components/product/ProductCostDialog';
import { getStoreEntryPolicy, checkStoreEntryPrices, type StoreEntryPolicy } from '../../services/product-entry-policy.service';
import { parcelIssues, productEntryAttributes, compareLabelValues } from '../../utils/product-entry-check';
import { extractProductLabel } from '../../utils/product-label';
import { ProductLabelReaderDialog } from '../../components/product/ProductLabelReaderDialog';
import { ProductCatalogueDialog, type CatalogueProduct } from '../../components/product/ProductCatalogueDialog';
import { ProductDescriptionDialog } from '../../components/product/ProductDescriptionDialog';
import { productEditorDraftKey, readProductEditorDraft } from '../../utils/product-editor-draft';
import { KolReviewPlayer } from '../../components/product/KolReviewPlayer';
import { openProductProof, productProofMetadata, privateProofId } from '../../services/product-evidence.service';
import { storeDispatchWarehouse } from '../../utils/store-dispatch-warehouse';
import { VariantGalleryDialog } from '../../components/product/VariantGalleryDialog';
import { variantGalleryImages, variantGalleryUpdate, VARIANT_GALLERY_KEY } from '../../utils/variant-gallery';
import { ParcelDimensionPreview } from '../../components/product/ParcelDimensionPreview';
import { ProductKeyActivesInput } from '../../components/product/ProductKeyActivesInput';
import { VndPriceInput } from '../../components/product/VndPriceInput';
import { useCommissionPolicy } from '../../services/commission-policy.service';
import { prepareProductUploadImage, validateProductImageFile } from '../../utils/product-upload-image';
import { CategoryWarning, useCategoryCheck } from '../../components/product/ProductCategoryCheck';
import { useVisibleRefresh } from '../../hooks/useVisibleRefresh';
import { ProductPriceEstimate, type ProductPricingPolicy } from '../../components/product/ProductPriceEstimate';
import { ProductHelp } from '../../components/product/ProductHelp';
import { ProductShelfLife } from '../../components/product/ProductShelfLife';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import '../../components/product/product-workspace.css';
import { ProductPagination } from '../../components/product/ProductPagination';
import { ProductRowActions } from '../../components/product/ProductRowActions';
import { normalizeVariantAttributes } from '../../utils/product-variant-attributes';
import { mergeSampleVideoRecords } from '../../utils/sample-video-records';
import { ProductPreviewDialog } from '../../components/product/ProductPreviewDialog';
import { ProductAiMatchDrawer } from '../../components/product/ProductAiMatchDrawer';
import { productGroupsForCategory } from '../../utils/product-groups';
import { productAttributeOptions } from '../../utils/product-attribute-options';
import { ProductIdentityWarning, type SimilarProduct } from '../../components/product/ProductIdentityWarning';
import { ReviewManagementDialog } from '../../components/product/ReviewManagementPanel';
import { ProposePromotionModal } from '../../components/promotions/ProposePromotionModal';
import { calculateMinSafePrice } from '../../utils/pricing-math';
import { useState, useEffect, useLayoutEffect, useId, useRef, useMemo, Fragment, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Plus,
  PlusCircle,
  Eye,
  FileImage,
  CopyPlus,
  Search,
  Link2,
  Package,
  PackageOpen,
  Pause,
  Info,
  SlidersHorizontal,
  Trash2,
  CheckCircle2,
  ImagePlus,
  X,
  FolderTree,
  Coins,
  Percent,
  Boxes,
  Camera,
  UploadCloud,
  AlertCircle,
  Video,
  Star,
  ExternalLink,
  MessageSquareText,
  Clock3,
  ShieldCheck,
  Ban,
  RefreshCw,
  Truck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
  FileText,
  Layers,
  LockKeyhole,
} from 'lucide-react';
import api from '../../services/api';
import { productService, shopCatalogQuery, type Product } from '../../services/product.service';
import { useQueryClient } from '@tanstack/react-query';
import { storeService } from '../../services/store.service';
import { productPackageInput } from '../../utils/product-package.utils';
import { isOwnProductSubmission } from '../../utils/product-moderation.policy';
import { MAX_PRODUCT_GALLERY_IMAGES, validateProductCoverUrl } from '../../utils/product-image.policy';
import { authService } from '../../services/auth.service';
import { toast } from '../../utils/toast';
import { getSafeProductImageUrl, handleProductImageError } from '@/utils/marketplace.utils';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Select, type SelectOption } from '../../components/ui/Select';
import { PageHeader } from '../../components/ui/PageHeader';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '../../components/ui/Table';

type VariantAttributes = Record<string, string>;
type VariantField = { key: string; label: string; placeholder: string };
type ProductVariantItem = {
  id?: string;
  sku: string;
  name: string;
  barcode?: string;
  packageWeight?: number | '';
  packageLength?: number | '';
  packageWidth?: number | '';
  packageHeight?: number | '';
  origin?: string;
  ingredients?: string;
  labelInfo?: string;
  attributes: VariantAttributes;
  price: number | '';
  floorPrice?: number | '';
  stockQuantity: number | '';
  imageUrl: string;
  tier1Value?: string;
  tier2Value?: string;
};

type ProofJob = {id:string;section:'origin'|'label';file:File;error?:string};

type ProductEvidenceEditorProps = {
  title: string;
  description: string;
  required?: boolean;
  inputId: string;
  links: string[];
  images: string[];
  uploading: boolean;
  disabled?: boolean;
  progress?: { completed: number; total: number; name: string };
  uploadLabel: string;
  failures?: ProofJob[];
  onRetry: (job:ProofJob) => void;
  onDiscard: (id:string) => void;
  fileDetails?: Record<string, { name: string; size: number }>;
  onLinksChange: (links: string[]) => void;
  onImagesChange: (images: string[]) => void;
  onUpload: (files: FileList | null) => void;
};

function AttributeNamePicker({ group, options, name, onChange }: {
  group: 1 | 2;
  options: SelectOption[];
  name: string;
  onChange: (name: string) => void;
}) {
  const [editingCustom, setEditingCustom] = useState(false);
  const custom = editingCustom || !options.some(option => option.value === name);
  return (
    <div className="product-attribute-picker">
      <Select
        id={`product-attribute-${group}`}
        aria-label={`Thuộc tính nhóm phân loại ${group}`}
        options={options}
        value={custom ? '__custom__' : name}
        onChange={({ target }) => {
          const manual = target.value === '__custom__';
          setEditingCustom(manual);
          onChange(manual ? (custom ? name : '') : target.value);
        }}
      />
      {custom && (
        <input
          aria-label={`Tên thuộc tính nhóm ${group}`}
          placeholder="Nhập tên nhóm"
          title={name || 'Nhập tên nhóm phân loại'}
          value={name}
          maxLength={50}
          onChange={event => {
            setEditingCustom(true);
            onChange(event.target.value);
          }}
        />
      )}
    </div>
  );
}

function InfoTooltip({ text, title = 'Thông tin chi tiết', infoIcon }: { text: string; title?: string; infoIcon?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const panelRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const id = useId();

  useLayoutEffect(() => {
    if (!open || !panelRef.current || !buttonRef.current) return;
    const panel = panelRef.current;
    panel.showPopover?.();
    const position = () => {
      const anchor = buttonRef.current?.getBoundingClientRect();
      if (!anchor) return;
      const viewport = window.visualViewport;
      const top = viewport?.offsetTop || 0;
      const left = viewport?.offsetLeft || 0;
      const width = viewport?.width || window.innerWidth;
      const bottom = top + (viewport?.height || window.innerHeight);
      panel.style.width = `${Math.min(320, width - 24)}px`;
      panel.style.maxHeight = `${Math.max(80, Math.max(anchor.top - top, bottom - anchor.bottom) - 20)}px`;
      const height = panel.getBoundingClientRect().height;
      const above = anchor.top - top > height + 12;
      panel.style.left = `${Math.max(left + 12, Math.min(anchor.left - 10, left + width - panel.offsetWidth - 12))}px`;
      panel.style.top = `${above ? anchor.top - height - 8 : anchor.bottom + 8}px`;
      if (anchor.bottom < top || anchor.top > bottom) setOpen(false);
    };
    position();
    const scroll = (event: Event) => { if (!panel.contains(event.target as Node)) position(); };
    window.addEventListener('scroll', scroll, true);
    window.addEventListener('resize', position);
    window.visualViewport?.addEventListener('resize', position);
    window.visualViewport?.addEventListener('scroll', position);
    const observer = new ResizeObserver(position);
    observer.observe(panel);
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', scroll, true);
      window.removeEventListener('resize', position);
      window.visualViewport?.removeEventListener('resize', position);
      window.visualViewport?.removeEventListener('scroll', position);
      if (panel.matches(':popover-open')) panel.hidePopover?.();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    const keydown = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setOpen(false); buttonRef.current?.focus(); } };
    document.addEventListener('keydown', keydown, true);
    return () => { document.removeEventListener('mousedown', handleClickOutside); document.removeEventListener('keydown', keydown, true); };
  }, [open]);

  return (
    <span
      ref={ref}
      className="product-help inline-flex items-center align-middle"
    >
      <button
        type="button"
        ref={buttonRef}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className="product-help-trigger"
        aria-label={title}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-describedby={open ? id : undefined}
      >
        {infoIcon ? <Info size={16}/> : '?'}
      </button>
      {open && (
        <span
          ref={panelRef}
          id={id}
          popover="manual"
          role="note"
          className="product-help-panel"
          style={{ position: 'fixed', inset: 'auto', margin: 0 }}
        >
          <span className="product-help-heading"><strong>{title}</strong><button type="button" aria-label="Đóng hướng dẫn" onClick={() => { setOpen(false); buttonRef.current?.focus(); }}><X size={14} /></button></span>
          <span className="product-help-description">{text}</span>
        </span>
      )}
    </span>
  );
}

function ProductEvidenceEditor({
  title, description, required = false, inputId, links, images, uploading, uploadLabel, disabled = false, progress,
  onLinksChange, onImagesChange, onUpload, fileDetails = {}, failures = [], onRetry, onDiscard,
}: ProductEvidenceEditorProps) {
  return <section data-proof={inputId} className="product-evidence-editor product-evidence-compact">
    <header><h3 title={description}>{title}</h3>{images.length > 0 && images.length < 10 && <button className="product-proof-add-file" type="button" disabled={disabled || uploading} aria-label={`Thêm ảnh ${title.toLowerCase()}`} onClick={() => document.getElementById(inputId)?.click()}><Plus size={14}/>Thêm ảnh</button>}</header>
    <div className="product-evidence-body">
      <input id={inputId} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" disabled={disabled || uploading || images.length >= 10} onChange={event => { onUpload(event.target.files); event.target.value = ''; }}/>
      {images.map((url, index) => <div className="product-proof-file" key={url}><span className="product-proof-file-icon"><FileImage size={24}/></span><div><strong>{fileDetails[url]?.name || `Ảnh minh chứng ${index + 1}`}</strong><small>{fileDetails[url] ? `${fileDetails[url].name.split('.').pop()?.toUpperCase()} · ${(fileDetails[url].size / (fileDetails[url].size >= 1024 * 1024 ? 1024 * 1024 : 1024)).toLocaleString('vi-VN', {maximumFractionDigits:1})} ${fileDetails[url].size >= 1024 * 1024 ? 'MB' : 'KB'}` : 'Ảnh đã tải lên'}</small></div><a href={url} onClick={event=>{event.preventDefault();void openProductProof(url).catch(()=>toast.error('Không mở được ảnh minh chứng. Vui lòng thử lại.'));}} aria-label={`Mở ảnh minh chứng ${index + 1}`}><Eye size={17}/></a><button type="button" onClick={() => onImagesChange(images.filter((_, itemIndex) => itemIndex !== index))} aria-label={`Xóa ảnh minh chứng ${index + 1}`}><X size={17}/></button></div>)}
      {(images.length === 0 || uploading) && <button className={`product-proof-upload${uploading ? ' product-proof-uploading' : ''}`} type="button" disabled={disabled || uploading} aria-busy={uploading} aria-live="polite" onClick={() => document.getElementById(inputId)?.click()}>
        {uploading ? <Loader2 size={22} className="animate-spin"/> : <FileImage size={24}/>}
        <span><strong>{uploading ? `Đang tải ${Math.min((progress?.completed ?? 0) + 1, progress?.total ?? 1)}/${progress?.total ?? 1} ảnh` : uploadLabel}</strong><small>{uploading ? progress?.name || 'Đang gửi ảnh lên máy chủ' : 'JPG, PNG, WEBP · Tối đa 5 MB/ảnh'}</small></span>
        {!uploading && <Plus size={17}/>}
      </button>}
      {failures.map(job=><div className="product-proof-file product-proof-failed" key={job.id}><FileImage size={22}/><div><strong>{job.file.name}</strong><small>{Math.ceil(job.file.size/1024)} KB · {job.error}</small></div><button type="button" disabled={disabled} onClick={()=>onRetry(job)}>Thử lại</button><button type="button" disabled={disabled} onClick={()=>onDiscard(job.id)} aria-label="Gỡ ảnh lỗi"><X size={16}/></button></div>)}
      {links.map((link, index) => <div key={`${inputId}-link-${index}`} className="product-evidence-link-row"><Link2 size={16}/><input type="url" aria-label={`${title} — liên kết ${index + 1}`} value={link} maxLength={2048} onChange={event => onLinksChange(links.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} placeholder="Dán liên kết https://..."/><button type="button" onClick={() => onLinksChange(links.filter((_, itemIndex) => itemIndex !== index))} aria-label="Xóa liên kết minh chứng"><X size={16}/></button></div>)}

    </div>{required && <span className="sr-only">Thêm ít nhất một ảnh hoặc liên kết trong một trong hai nhóm minh chứng.</span>}
  </section>;

}

const VARIANT_FIELDS: Record<string, VariantField[]> = {
  'Mỹ phẩm & Chăm sóc da': [
    { key: 'volume', label: 'Dung tích / khối lượng', placeholder: '30 ml, 50 ml, 100 g...' },
    { key: 'formula', label: 'Dạng / công thức', placeholder: 'Serum lỏng, dạng gel, kem...' },
    { key: 'package', label: 'Quy cách', placeholder: 'Chai nhỏ giọt, tuýp, hũ...' },
  ],
  'Trang điểm & Làm đẹp': [
    { key: 'shade', label: 'Màu / tông', placeholder: 'Đỏ đất, 01 Natural...' },
    { key: 'finish', label: 'Chất / hiệu ứng', placeholder: 'Lì, bóng, satin...' },
    { key: 'volume', label: 'Dung tích / khối lượng', placeholder: '3 g, 30 ml...' },
  ],
  'Chăm sóc cơ thể & Tóc': [
    { key: 'volume', label: 'Dung tích / khối lượng', placeholder: '250 ml, 500 ml...' },
    { key: 'scent', label: 'Mùi hương', placeholder: 'Hoa hồng, không mùi...' },
    { key: 'formula', label: 'Dạng sản phẩm', placeholder: 'Gel, dầu, kem...' },
  ],
  'Thực phẩm chức năng & Sức khỏe': [
    { key: 'weight', label: 'Khối lượng / số lượng', placeholder: '250 g, 60 viên...' },
    { key: 'flavor', label: 'Vị / hương', placeholder: 'Cam, tự nhiên...' },
    { key: 'package', label: 'Quy cách đóng gói', placeholder: 'Hộp, túi, lọ...' },
  ],
  'Thiết bị điện tử & Phụ kiện': [
    { key: 'model', label: 'Mẫu / phiên bản', placeholder: 'Pro, Gen 2...' },
    { key: 'color', label: 'Màu sắc', placeholder: 'Đen, trắng...' },
    { key: 'capacity', label: 'Cấu hình / dung lượng', placeholder: '128 GB, 20 W...' },
  ],
  'Thời trang & Phụ kiện': [
    { key: 'color', label: 'Màu sắc', placeholder: 'Đen, be, xanh...' },
    { key: 'size', label: 'Size', placeholder: 'S, M, L, XL...' },
    { key: 'style', label: 'Kiểu / mẫu', placeholder: 'Cổ tròn, tay dài...' },
  ],
};
const OTHER_VARIANT_FIELDS: VariantField[] = [
  { key: 'type', label: 'Loại / mẫu', placeholder: 'Tên kiểu sản phẩm...' },
  { key: 'specification', label: 'Kích thước / quy cách', placeholder: '20 cm, 500 g...' },
  { key: 'color', label: 'Màu / phiên bản', placeholder: 'Màu hoặc phiên bản...' },
];
const getVariantFields = (category: string) => {
  if (!category) return OTHER_VARIANT_FIELDS;
  if (VARIANT_FIELDS[category]) return VARIANT_FIELDS[category];
  const lower = category.toLowerCase();
  if (lower.includes('mỹ phẩm') || lower.includes('skincare') || lower.includes('da') || lower.includes('serum') || lower.includes('cosmetic')) {
    return VARIANT_FIELDS['Mỹ phẩm & Chăm sóc da'];
  }
  if (lower.includes('trang điểm') || lower.includes('làm đẹp') || lower.includes('makeup') || lower.includes('son')) {
    return VARIANT_FIELDS['Trang điểm & Làm đẹp'];
  }
  if (lower.includes('cơ thể') || lower.includes('tóc') || lower.includes('body') || lower.includes('tắm') || lower.includes('gội')) {
    return VARIANT_FIELDS['Chăm sóc cơ thể & Tóc'];
  }
  if (lower.includes('thực phẩm') || lower.includes('dinh dưỡng') || lower.includes('sức khỏe') || lower.includes('thảo mộc') || lower.includes('health') || lower.includes('nutrition')) {
    return VARIANT_FIELDS['Thực phẩm chức năng & Sức khỏe'];
  }
  if (lower.includes('thời trang') || lower.includes('may mặc') || lower.includes('áo') || lower.includes('quần') || lower.includes('thể thao') || lower.includes('activewear') || lower.includes('apparel')) {
    return VARIANT_FIELDS['Thời trang & Phụ kiện'];
  }
  if (lower.includes('gia dụng') || lower.includes('đồ bếp') || lower.includes('thiết bị') || lower.includes('điện tử') || lower.includes('living') || lower.includes('smart')) {
    return VARIANT_FIELDS['Thiết bị điện tử & Phụ kiện'];
  }
  return OTHER_VARIANT_FIELDS;
};
const variantDisplayName = (attributes: VariantAttributes, fields: VariantField[]) =>
  fields.map((field) => attributes[field.key]?.trim()).filter(Boolean).join(' · ');
const inferCategoryFromTitle = (title: string) => {
  const text = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase();
  if (/\b(ao|quan|vay|dam|giay|dep|tui xach|hoodie|polo|shirt|dress|jeans|sneaker)\b/.test(text)) return 'Thời trang & Phụ kiện';
  if (/\b(son|phan trang diem|kem nen|mascara|makeup)\b/.test(text)) return 'Trang điểm & Làm đẹp';
  if (/\b(serum|tinh chat|kem duong|sua rua mat|chong nang|toner|duong da)\b/.test(text)) return 'Mỹ phẩm & Chăm sóc da';
  if (/\b(dau goi|sua tam|dau xa|duong toc)\b/.test(text)) return 'Chăm sóc cơ thể & Tóc';
  if (/\b(vitamin|thuc pham chuc nang|collagen|vien uong)\b/.test(text)) return 'Thực phẩm chức năng & Sức khỏe';
  if (/\b(tai nghe|dien thoai|may tinh|loa bluetooth|sac du phong)\b/.test(text)) return 'Thiết bị điện tử & Phụ kiện';
  return '';
};

interface CategoryContextInfo {
  titlePlaceholder: string;
  descriptionPlaceholder: string;
  group1Name: string;
  group1Presets: string[];
  group2Name: string;
  group2Presets: string[];
  suitableForLabel: string;
  suitableForPlaceholder: string;
  ingredientsLabel: string;
  ingredientsPlaceholder: string;
  keyActivesLabel: string;
  keyActivesPlaceholder: string;
  shelfLifePlaceholder: string;
  responsibleEntityPlaceholder: string;
}

const getCategoryContextPlaceholders = (cat: string): CategoryContextInfo => {
  const lower = (cat || '').toLowerCase();
  if (
    lower.includes('thời trang') ||
    lower.includes('may mặc') ||
    lower.includes('thể thao') ||
    lower.includes('activewear') ||
    lower.includes('áo') ||
    lower.includes('quần') ||
    lower.includes('apparel')
  ) {
    return {
      titlePlaceholder: 'VD: Áo Thun Thể Thao Dry-Fit Thoáng Khí Chạy Bộ',
      descriptionPlaceholder: 'VD: Chất vải dệt kim cao cấp co giãn 4 chiều, công nghệ dệt thoáng khí kháng khuẩn Silver-Ion, form dáng thể thao năng động...',
      group1Name: 'Màu sắc',
      group1Presets: ['Đen', 'Trắng', 'Xanh Navy', 'Xám Tiêu', 'Đỏ Đô'],
      group2Name: 'Kích cỡ (Size)',
      group2Presets: ['Size S', 'Size M', 'Size L', 'Size XL'],
      suitableForLabel: 'Đặc tính / Vóc dáng phù hợp',
      suitableForPlaceholder: 'VD: Dáng Slim-fit, Oversize, Thể thao...',
      ingredientsLabel: 'Chất liệu vải / Thành phần cấu tạo',
      ingredientsPlaceholder: 'VD: 92% Polyester compact, 8% Spandex, 220 GSM...',
      keyActivesLabel: 'Công nghệ dệt & Tính năng nổi bật',
      keyActivesPlaceholder: 'VD: Thấm hút Quick-Dry, Kháng khuẩn Silver-Ion, Co giãn 4 chiều...',
      shelfLifePlaceholder: 'VD: Không áp dụng thời hạn sử dụng',
      responsibleEntityPlaceholder: 'VD: Công ty TNHH Aura Activewear',
    };
  }
  if (
    lower.includes('thực phẩm') ||
    lower.includes('dinh dưỡng') ||
    lower.includes('sức khỏe') ||
    lower.includes('thảo mộc') ||
    lower.includes('nutrition') ||
    lower.includes('health')
  ) {
    return {
      titlePlaceholder: 'VD: Bột Protein Hữu Cơ Dinh Dưỡng Thực Vật Hạt Bí & Đậu Hà Lan',
      descriptionPlaceholder: 'VD: Cung cấp 24g đạm thực vật nguyên chất mỗi muỗng, giàu BCAA tự nhiên hỗ trợ phục hồi cơ bắp và duy trì vóc dáng săn chắc...',
      group1Name: 'Hương vị',
      group1Presets: ['Socola', 'Vani', 'Trà Xanh Matcha', 'Tự Nhiên'],
      group2Name: 'Quy cách đóng gói',
      group2Presets: ['Hũ 500g', 'Hũ 900g', 'Túi 1kg', 'Hộp 30 gói'],
      suitableForLabel: 'Đối tượng sử dụng phù hợp',
      suitableForPlaceholder: 'VD: Người tập gym, người ăn kiêng, người lớn tuổi...',
      ingredientsLabel: 'Bảng thành phần định lượng chi tiết',
      ingredientsPlaceholder: 'VD: Trong mỗi liều dùng: Whey Isolate 25g, BCAA 5.5g, Glutamine 4g...',
      keyActivesLabel: 'Hoạt chất dinh dưỡng chính & Công dụng',
      keyActivesPlaceholder: 'VD: Hỗ trợ phục hồi cơ bắp, Tăng cường đề kháng tự nhiên...',
      shelfLifePlaceholder: 'VD: 24 tháng kể từ ngày sản xuất',
      responsibleEntityPlaceholder: 'VD: Công ty Cổ phần Dược phẩm GreenBio Health',
    };
  }
  if (
    lower.includes('thiết bị') ||
    lower.includes('điện tử') ||
    lower.includes('gia dụng') ||
    lower.includes('đồ bếp') ||
    lower.includes('smart') ||
    lower.includes('living')
  ) {
    return {
      titlePlaceholder: 'VD: Nồi Chiên Không Dầu Điện Tử Cảm Ứng Đa Năng 6.5L',
      descriptionPlaceholder: 'VD: Công nghệ tuần hoàn khí nóng 360 độ Rapid Air giảm 85% lượng dầu mỡ, màn hình LED cảm ứng thông minh 12 chế độ cài đặt sẵn...',
      group1Name: 'Màu sắc / Phiên bản',
      group1Presets: ['Trắng Ceramic', 'Đen Nhám', 'Xám Titan'],
      group2Name: 'Công suất / Dung tích',
      group2Presets: ['Bản 4.5L (1500W)', 'Bản 6.5L (1800W)', 'Bản Pro 8.0L (2000W)'],
      suitableForLabel: 'Đặc tính / Không gian sử dụng',
      suitableForPlaceholder: 'VD: Căn hộ, phòng ngủ, phòng khách, văn phòng...',
      ingredientsLabel: 'Vật liệu cấu tạo & Linh kiện chính',
      ingredientsPlaceholder: 'VD: Hợp kim nhôm Anodized, Nhựa ABS chống cháy, Lõi đồng...',
      keyActivesLabel: 'Thông số kỹ thuật & Công nghệ cốt lõi',
      keyActivesPlaceholder: 'VD: Động cơ BLDC không chổi than 45W, Cảm biến nhiệt độ NTC...',
      shelfLifePlaceholder: 'VD: Bảo hành 24 tháng chính hãng',
      responsibleEntityPlaceholder: 'VD: Công ty TNHH Lumière Smart Living',
    };
  }
  if (
    lower.includes('mỹ phẩm') ||
    lower.includes('skincare') ||
    lower.includes('da') ||
    lower.includes('serum') ||
    lower.includes('trang điểm') ||
    lower.includes('cosmetic')
  ) {
    return {
      titlePlaceholder: 'VD: Serum Dưỡng Trắng Mờ Thâm Vitamin C 15%',
      descriptionPlaceholder: 'VD: Tinh chất dưỡng sáng mờ thâm chứa 15% Vitamin C tinh khiết kết hợp Hyaluronic Acid đa phân tử giúp phục hồi và làm đều màu da...',
      group1Name: 'Mùi hương / Dòng',
      group1Presets: ['Bản Dịu Nhẹ', 'Hương Đào', 'Hương Trà Xanh', 'Hương Hoa Hồng'],
      group2Name: 'Dung tích',
      group2Presets: ['30ml', '50ml', '100ml', 'Tuýp 150ml'],
      suitableForLabel: 'Đặc tính / Loại da phù hợp',
      suitableForPlaceholder: 'VD: Da dầu mụn, da khô, da nhạy cảm...',
      ingredientsLabel: 'Bảng thành phần công thức đầy đủ (INCI List)',
      ingredientsPlaceholder: 'VD: Water/Aqua, Glycerin, Niacinamide, Butylene Glycol, Panthenol, Hyaluronic Acid, Phenoxyethanol...',
      keyActivesLabel: 'Thành phần hoạt chất nổi bật & Nồng độ',
      keyActivesPlaceholder: 'VD: Niacinamide 10%, Vitamin B5 2%, Zinc PCA 1%...',
      shelfLifePlaceholder: 'VD: 36 tháng kể từ ngày sản xuất',
      responsibleEntityPlaceholder: 'VD: Công ty Cổ phần Thương mại Sora Skincare',
    };
  }
  return {
    titlePlaceholder: 'VD: Tên sản phẩm chính hãng',
    descriptionPlaceholder: 'Nhập mô tả chi tiết công dụng nổi bật, giải pháp mang lại cho khách hàng, hướng dẫn sử dụng và bảo quản...',
    group1Name: 'Phân loại',
    group1Presets: ['Bản Tiêu chuẩn', 'Bản Nâng cấp Pro'],
    group2Name: 'Quy cách',
    group2Presets: ['Mặc định'],
    suitableForLabel: 'Đặc tính / Đối tượng phù hợp',
    suitableForPlaceholder: 'VD: Phù hợp đối tượng hoặc mục đích sử dụng riêng...',
    ingredientsLabel: 'Thành phần / Chất liệu cấu tạo',
    ingredientsPlaceholder: 'VD: Bảng thành phần nguyên liệu sản phẩm...',
    keyActivesLabel: 'Đặc tính kỹ thuật / Hoạt chất nổi bật',
    keyActivesPlaceholder: 'VD: Các tính năng cốt lõi hoặc hoạt chất chính...',
    shelfLifePlaceholder: 'VD: Theo quy chuẩn nhà sản xuất',
    responsibleEntityPlaceholder: 'VD: Doanh nghiệp chịu trách nhiệm phân phối',
  };
};

const cachedProductsMap = new Map<string, Product[]>();

export default function ProductManagementPage() {
  const productQueryClient = useQueryClient();
  const { data: commissionPolicy } = useCommissionPolicy();
  const currentBaseRate = commissionPolicy?.baseRate;
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [returnToDashboard, setReturnToDashboard] = useState(
    () => searchParams.get('returnTo') === 'dashboard',
  );
  const currentUser = authService.getCurrentUser();
  const isKol = !currentUser?.role || currentUser?.role === 'COLLABORATOR';
  const isAdminOrManager =
    currentUser?.role === 'SYSTEM_ADMIN' ||
    currentUser?.role === 'SYSTEM_MANAGER' ||
    (currentUser?.role as string) === 'ADMIN';
  const currentStoreId = localStorage.getItem('current_store_id') || undefined;

  const [products, setProducts] = useState<Product[]>(() => {
    const key = JSON.stringify([currentUser?.id, currentStoreId]);
    const prefetched = productQueryClient.getQueryData<{items: Product[]}>(shopCatalogQuery(currentUser?.id, currentStoreId).queryKey);
    return prefetched?.items ?? cachedProductsMap.get(key) ?? [];
  });
  const [loadedProductScope, setLoadedProductScope] = useState<string | null>(null);
  const [storeCategory, setStoreCategory] = useState<string | null>(null);
  const [editorStore, setEditorStore] = useState<{id?:string; name?: string; warehouseAddress?: string; businessAddress?: string; returnWarehouse?: unknown; onboardingData?: unknown} | null>(null);
  const dispatchWarehouse = storeDispatchWarehouse(editorStore);
  const [search, setSearch] = useState('');
  const shopCatalog = currentUser?.role === 'SHOP_MANAGER';
  const [categoryFilter,setCategoryFilter] = useState('');
  const [stockFilter,setStockFilter] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [productPage, setProductPage] = useState(1);
  useEffect(() => { setProductPage(1); }, [search, filterStatus,categoryFilter,stockFilter]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [showCatalogue,setShowCatalogue]=useState(false);
  const [showLabelReader,setShowLabelReader]=useState(false);
  const [showDescriptionComposer,setShowDescriptionComposer]=useState(false);
  const [showProductHelp,setShowProductHelp]=useState(false);
  const [draftRevision,setDraftRevision]=useState(0);

  const [showEntryPolicy,setShowEntryPolicy] = useState(false);
  const [showLabelComparison,setShowLabelComparison] = useState(false);
  const [entryPolicy, setEntryPolicy] = useState<StoreEntryPolicy|null>(null);
  const entryPolicyLoad = useRef(0);
  const [pricingPolicy, setPricingPolicy] = useState<ProductPricingPolicy | null>(null);
  const [pricingPolicyError, setPricingPolicyError] = useState(false);
  const loadPricingPolicy = async () => {
    const request=++entryPolicyLoad.current;
    setPricingPolicyError(false);
    try {
      const entry=await getStoreEntryPolicy(currentStoreId || editorStore?.id);
      if(request!==entryPolicyLoad.current)return;
      if(!entry?.storeId||entry.scope!=='PRODUCT_CATEGORY_POLICY_V1')throw new Error('Chưa tải được chính sách cửa hàng.');
      const value=entry.pricing;
      if (!Number.isFinite(value?.voucherPercent) || !Number.isFinite(value?.commissionPercent) ||
          value.voucherPercent < 0 || value.commissionPercent < 0 || value.voucherPercent + value.commissionPercent >= 100)
        throw new Error('Chính sách giá không hợp lệ');
      setEntryPolicy(entry);setPricingPolicy(value);
    } catch { if(request===entryPolicyLoad.current){setEntryPolicy(null);setPricingPolicy(null); setPricingPolicyError(true);} }
  };
  useVisibleRefresh(loadPricingPolicy, showModal, true);
  useEffect(() => {
    if (shopCatalog && (currentStoreId || editorStore?.id)) {
      void loadPricingPolicy();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shopCatalog, currentStoreId, editorStore?.id]);
  const [costProduct, setCostProduct] = useState<Product | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [previewProduct, setPreviewProduct] = useState<Product | null>(null);
  const [deleteConfirmProduct, setDeleteConfirmProduct] = useState<any | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (toastTimerRef.current) clearTimeout(toastTimerRef.current); }, []);
  const [toastType, setToastType] = useState<'success' | 'error'>('success');
  const [savingProduct, setSavingProduct] = useState(false);
  const saveLocked = useRef(false);
  const submittedForm = useRef<HTMLFormElement | null>(null);
  const confirmedIdentity = useRef('');
  const hasHandledParamsRef = useRef(false);
  const [identityWarning, setIdentityWarning] = useState<{ items: SimilarProduct[]; fingerprint: string } | null>(null);
  const [saveError, setSaveError] = useState<string | {step:number} | null>(null);

  const [moderatingProduct, setModeratingProduct] = useState<any | null>(null);
  const [moderatingAction, setModeratingAction] = useState<'APPROVED' | 'REJECTED' | null>(null);
  const [moderationReason, setModerationReason] = useState('');
  const [moderationSubmitting, setModerationSubmitting] = useState(false);
  const [aiDrawerProduct, setAiDrawerProduct] = useState<Product | null>(null);

  const pendingApprovalCount = useMemo(() => {
    return products.filter((p: any) => (p.moderationStatus || 'APPROVED') === 'DRAFT').length;
  }, [products]);

  const handleApproveProduct = async (product: any) => {
    if (isOwnProductSubmission(product, currentUser?.id)) {
      toast.error('Hồ sơ do bạn tạo hoặc gửi. Cần người kiểm duyệt độc lập.'); return;
    }
    setModerationSubmitting(true);
    try {
      await productService.moderateProduct(product.id, 'APPROVED');
      toast.success(`Đã phê duyệt sản phẩm "${product.title || product.name}"!`, {
        description: 'Sản phẩm đã được mở bán công khai trên hệ thống SCANMS cho khách hàng và CTV.',
      });
      setProducts((prev) =>
        prev.map((item) =>
          item.id === product.id
            ? { ...item, moderationStatus: 'APPROVED', status: 'active', isActive: true }
            : item
        )
      );
      setModeratingProduct(null);
      setModeratingAction(null);
      void loadProducts();
    } catch (err: any) {
      toast.error('Không thể phê duyệt sản phẩm', {
        description: err?.response?.data?.message || err?.message || 'Lỗi hệ thống.',
      });
    } finally {
      setModerationSubmitting(false);
    }
  };

  const handleRejectProduct = async () => {
    if (!moderatingProduct) return;
    if (isOwnProductSubmission(moderatingProduct, currentUser?.id)) {
      toast.error('Hồ sơ do bạn tạo hoặc gửi. Cần người kiểm duyệt độc lập.'); return;
    }
    if (!moderationReason.trim() || moderationReason.trim().length < 3) {
      toast.warning('Vui lòng nhập lý do từ chối kiểm duyệt (tối thiểu 3 ký tự).');
      return;
    }
    setModerationSubmitting(true);
    try {
      await productService.moderateProduct(moderatingProduct.id, 'REJECTED', moderationReason.trim());
      toast.error(`Đã từ chối kiểm duyệt "${moderatingProduct.title || moderatingProduct.name}"`, {
        description: `Lý do: "${moderationReason.trim()}". Cửa hàng sẽ nhận được thông báo phản hồi.`,
      });
      setProducts((prev) =>
        prev.map((item) =>
          item.id === moderatingProduct.id
            ? { ...item, moderationStatus: 'REJECTED', moderationReason: moderationReason.trim() }
            : item
        )
      );
      setModeratingProduct(null);
      setModeratingAction(null);
      setModerationReason('');
      void loadProducts();
    } catch (err: any) {
      toast.error('Không thể từ chối sản phẩm', {
        description: err?.response?.data?.message || err?.message || 'Lỗi hệ thống.',
      });
    } finally {
      setModerationSubmitting(false);
    }
  };


  const [selectedVideoProduct, setSelectedVideoProduct] = useState<Product | null>(null);
  const [productVideos, setProductVideos] = useState<any[]>([]);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [videoFilter,setVideoFilter] = useState('ALL');
  const [videoSearch,setVideoSearch] = useState('');
  const [videoProductFilter,setVideoProductFilter] = useState('ALL');
  const [videoPickerPage,setVideoPickerPage] = useState(0);
  useEffect(()=>{setVideoPickerPage(0);},[videoFilter,videoSearch,videoProductFilter,selectedVideoProduct?.id]);
  const [videoLoadError,setVideoLoadError] = useState('');
  useEffect(() => { setActiveVideoId(null);setVideoFilter('ALL');setVideoSearch('');setVideoProductFilter('ALL'); }, [selectedVideoProduct?.id]);
  const shownVideos = productVideos.filter(video => (videoFilter === 'ALL' || video.status === videoFilter) && (videoProductFilter === 'ALL' || (video.productId || video.product?.id) === videoProductFilter) && `${video.title || ''} ${video.collaborator?.fullName || ''} ${video.product?.title || ''}`.toLocaleLowerCase('vi-VN').includes(videoSearch.toLocaleLowerCase('vi-VN')));
  const videoPickerPages=Math.max(1,Math.ceil(shownVideos.length/3));
  const visibleVideoPage=Math.min(videoPickerPage,videoPickerPages-1);
  const pagedVideos=shownVideos.slice(visibleVideoPage*3,visibleVideoPage*3+3);
  const changeVideoPage=(page:number)=>{setVideoPickerPage(page);setActiveVideoId(shownVideos[page*3]?.id||null);};
  const videoProducts = Array.from(new Map(productVideos.filter(video => video.productId || video.product?.id).map(video => [video.productId || video.product.id,{id:video.productId || video.product.id,title:video.product?.title || 'Sản phẩm'}])).values());
  const activeReviewVideo = shownVideos.find(video => video.id === activeVideoId) || shownVideos[0];
  const [loadingVideos, setLoadingVideos] = useState(false);
  const [reviewingMediaId, setReviewingMediaId] = useState<string | null>(null);
  const [rejectionModalMedia, setRejectionModalMedia] = useState<any | null>(null);
  const [rejectionReasonInput, setRejectionReasonInput] = useState('');
  const [rejectionActionType, setRejectionActionType] = useState<'REJECTED' | 'HIDDEN'>('REJECTED');

  const videoDialog = useDialogFocus(Boolean(selectedVideoProduct), () => setSelectedVideoProduct(null));

  const pendingKolVideoCount = productVideos.filter((video: any) => video.status === 'PENDING').length;


  const [showReviewModeration, setShowReviewModeration] = useState(false);
  const fetchReviews = useMemo(() => {
    let pending: Promise<unknown> | undefined;
    return () => {
      pending ??= api.get('/products/reviews/moderation').finally(() => { pending = undefined; });
      return pending;
    };
  }, [currentUser?.id, currentStoreId, isAdminOrManager]);
  const preloadReviews = () => { void fetchReviews().catch(() => undefined); };
  const openReviewModeration = () => {
    preloadReviews();
    setShowReviewModeration(true);
  };

  const STANDARD_CATEGORIES = [
    { id: 'skincare', name: 'Mỹ phẩm & Chăm sóc da', prefix: 'SKIN' },
    { id: 'makeup', name: 'Trang điểm & Làm đẹp', prefix: 'MAKEUP' },
    { id: 'bodycare', name: 'Chăm sóc cơ thể & Tóc', prefix: 'BODY' },
    { id: 'health', name: 'Thực phẩm chức năng & Sức khỏe', prefix: 'HEALTH' },
    { id: 'tech', name: 'Thiết bị điện tử & Phụ kiện', prefix: 'TECH' },
    { id: 'fashion', name: 'Thời trang & Phụ kiện', prefix: 'FASHION' },
    { id: 'other', name: 'Danh mục khác (Tự nhập)', prefix: 'PROD' },
  ];

  const generateMainSku = (category: string, fallback = 'SP') => {
    const prefix = STANDARD_CATEGORIES.find(c => c.name === category)?.prefix || fallback;
    return `${prefix}-${Math.random().toString(36).slice(2, 7).toUpperCase().padEnd(5, '0')}`;
  };
  const [formSku, setFormSku] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState('');
  const [formProductGroup, setFormProductGroup] = useState('');
  const [customProductGroup, setCustomProductGroup] = useState(false);
  const productGroupOptions = productGroupsForCategory(storeCategory || formCategory);
  const [formCustomCategory, setFormCustomCategory] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formIngredients, setFormIngredients] = useState('');
  const [formKeyActives, setFormKeyActives] = useState('');
  const [formShelfLife, setFormShelfLife] = useState('');
  const [labelReadText, setLabelReadText] = useState('');
  const [labelReadImage, setLabelReadImage] = useState('');
  const [labelReadName, setLabelReadName] = useState('');
  const [labelReviewNote, setLabelReviewNote] = useState('');
  const [formNotificationNumber, setFormNotificationNumber] = useState('');
  const registrationInput = useRef<HTMLInputElement>(null);
  const [useCommonShipping, setUseCommonShipping] = useState<boolean>(true);
  const [shippingPreviewIndex, setShippingPreviewIndex] = useState(0);
  const [formOrigin, setFormOrigin] = useState('');
  const [customOrigin, setCustomOrigin] = useState(false);
  const [formLabelInfo, setFormLabelInfo] = useState('');
  const [formOriginProofLinks, setFormOriginProofLinks] = useState<string[]>([]);
  const [formOriginProofImages, setFormOriginProofImages] = useState<string[]>([]);
  const [proofFailures, setProofFailures] = useState<ProofJob[]>([]);
  const proofUploadRef = useRef<AbortController | null>(null);
  const [proofFileDetails, setProofFileDetails] = useState<Record<string, {name:string; size:number}>>({});
  const [proofUploadProgress, setProofUploadProgress] = useState<{section:'origin'|'label';completed:number;total:number;name:string}|null>(null);
  const [formLabelProofLinks, setFormLabelProofLinks] = useState<string[]>([]);
  const [formLabelProofImages, setFormLabelProofImages] = useState<string[]>([]);
  const [formPrice, setFormPrice] = useState<number | ''>('');
  const [formFloorPrice, setFormFloorPrice] = useState<number | ''>('');
  const [discountModalProduct, setDiscountModalProduct] = useState<any>(null);
  const [bulkDiscountProducts, setBulkDiscountProducts] = useState<any[] | null>(null);
  const [formAffiliateEnabled, setFormAffiliateEnabled] = useState(true);
  const [formStock, setFormStock] = useState<number | ''>('');
  const [formPackageWeight, setFormPackageWeight] = useState<number | ''>('');
  const [formPackageLength, setFormPackageLength] = useState<number | ''>('');
  const [formPackageWidth, setFormPackageWidth] = useState<number | ''>('');
  const [formPackageHeight, setFormPackageHeight] = useState<number | ''>('');
  const [formSampleEnabled, setFormSampleEnabled] = useState(true);
  const [formSampleQuota, setFormSampleQuota] = useState<number | ''>('');
  const missingSampleQuota = formSampleEnabled && (!Number.isInteger(formSampleQuota) || Number(formSampleQuota) < 1);
  const [formImage, setFormImage] = useState('');
  const [formSubImages, setFormSubImages] = useState<string[]>([]);
  const [formVariants, setFormVariants] = useState<ProductVariantItem[]>([]);
  const [variantGalleryIndex, setVariantGalleryIndex] = useState<number | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const galleryUploadRef = useRef<AbortController | null>(null);
  const [galleryPreview, setGalleryPreview] = useState<{ main?: string; subs: Record<number, string> }>({ subs: {} });
  const [galleryUploadNotice, setGalleryUploadNotice] = useState<string | null>(null);
  const [galleryFeedback, setGalleryFeedback] = useState<{ error: boolean; message: string } | null>(null);
  useEffect(() => {
    if (!showModal) {
      setVariantGalleryIndex(null);
      setShowCatalogue(false);setShowLabelReader(false);setShowDescriptionComposer(false);setShowProductHelp(false);
    galleryUploadRef.current?.abort(); galleryUploadRef.current = null;
      setGalleryPreview({ subs: {} }); setGalleryFeedback(null); setGalleryUploadNotice(null);
      setUploadingImage(false); setUploadingSlot(null);
    }
  }, [showModal]);
  useEffect(() => () => { galleryUploadRef.current?.abort(); }, []);

  const [modalStep, setModalStep] = useState<1 | 2 | 3>(1);
  const [configurationTab, setConfigurationTab] = useState<'variants' | 'specs' | 'shipping'>('variants');
  const configurationTabForError = (message = ''): 'variants' | 'specs' | 'shipping' =>
    /^(Thông số sản phẩm:|Hạn dùng tối đa|Đặc điểm nổi bật tối đa)/.test(message) ? 'specs' : /Đóng gói GHN:|kiện hàng riêng|kích thước kiện riêng/.test(message) ? 'shipping' : 'variants';
  useEffect(() => {
    if (!saveError || modalStep !== 2 || configurationTab !== 'shipping') return;
    const timer = window.setTimeout(() => {
      const input = document.querySelector<HTMLInputElement>('#product-shipping-panel input[aria-invalid=true]');
      input?.focus();
      input?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [saveError, modalStep, configurationTab]);
  useEffect(() => { if (modalStep === 1) setConfigurationTab('variants'); }, [modalStep]);

  useEffect(() => {
    if (!showModal) { proofUploadRef.current?.abort(); proofUploadRef.current=null; setProofFailures([]); }
    return () => { proofUploadRef.current?.abort(); };
  }, [showModal]);
  useEffect(() => {
    if (!showModal) return;
    let active=true;
    const urls=[...new Set([...formOriginProofImages,...formLabelProofImages])].filter(url=>privateProofId(url)&&!proofFileDetails[url]);
    void Promise.allSettled(urls.map(async url=>({url,details:await productProofMetadata(url)}))).then(results=>{
      if (!active) return;
      setProofFileDetails(current=>{const next={...current}; for(const result of results) if(result.status==='fulfilled'&&result.value.details) next[result.value.url]=result.value.details; return next;});
    });
    return ()=>{active=false;};
  }, [showModal,formOriginProofImages,formLabelProofImages]);

  // 2-Tier Attribute Matrix States
  const [attrGroup1Name, setAttrGroup1Name] = useState('Phân loại 1');
  const [attrGroup1Values, setAttrGroup1Values] = useState<string[]>(['Bản Tiêu chuẩn']);
  const [attrGroup1Input, setAttrGroup1Input] = useState('');

  const [hasTier2, setHasTier2] = useState(false);
  const [attrGroup2Name, setAttrGroup2Name] = useState('Kích cỡ (Size)');
  const [attrGroup2Values, setAttrGroup2Values] = useState<string[]>([]);
  const [attrGroup2Input, setAttrGroup2Input] = useState('');

  // Batch Fill Bar States
  const [batchFloorPrice, setBatchFloorPrice] = useState<string>('');
  const [batchPrice, setBatchPrice] = useState<string>('');
  const [batchStock, setBatchStock] = useState<string>('');

  // OCR and the review note belong to the exact source file, even in restored drafts.
  useEffect(() => {
    if (!showModal || (!labelReadText && !labelReadImage)) return;
    if (labelReadImage && formLabelProofImages.includes(labelReadImage)) return;
    setLabelReadText('');
    setLabelReadImage('');
    setLabelReadName('');
    setLabelReviewNote('');
    setShowLabelComparison(false);
    showToast('Đã bỏ đối chiếu với ảnh nhãn cũ. Thông tin sản phẩm vẫn được giữ nguyên.');
  }, [showModal, labelReadImage, labelReadText, formLabelProofImages]);

  const labelComparison = compareLabelValues(extractProductLabel(labelReadText), {
    title: formTitle, origin: formOrigin, ingredients: formIngredients, labelInfo: formLabelInfo,
    notificationNumber: formNotificationNumber, shelfLife: formShelfLife,
  });
  const labelDifferences = labelComparison.filter(item => item.status === 'DIFFERENT'||item.status === 'MISSING');
  const editorDraftKey = productEditorDraftKey(currentUser?.id,currentStoreId || editorStore?.id,editingProduct?.id);
  const editorDraftValue = {labelReadText,labelReadImage,labelReadName,labelReviewNote,formSku,formTitle,formCategory,formProductGroup,customProductGroup,formCustomCategory,formDescription,formIngredients,formKeyActives,formShelfLife,formNotificationNumber,useCommonShipping,formOrigin,customOrigin,formLabelInfo,formOriginProofLinks,formOriginProofImages,formLabelProofLinks,formLabelProofImages,formPrice,formFloorPrice,formAffiliateEnabled,formStock,formPackageWeight,formPackageLength,formPackageWidth,formPackageHeight,formSampleEnabled,formSampleQuota,formImage,formSubImages,formVariants,attrGroup1Name,attrGroup1Values,hasTier2,attrGroup2Name,attrGroup2Values};
  const editorDraft = useMemo(()=>readProductEditorDraft(localStorage,editorDraftKey,editorDraftValue),[showModal,editorDraftKey,draftRevision]);
  const saveLocalProductDraft=()=>{
    if(!editorDraftKey){showToast('Chọn cửa hàng trước khi lưu nháp.','error');return;}
    try {localStorage.setItem(editorDraftKey,JSON.stringify({version:1,savedAt:new Date().toISOString(),value:editorDraftValue}));setDraftRevision(v=>v+1);showToast('Đã lưu nháp trên trình duyệt này. Chưa gửi duyệt.');}
    catch {showToast('Không lưu được nháp trên trình duyệt. Hãy kiểm tra dung lượng lưu trữ.','error');}
  };
  const restoreLocalProductDraft=()=>{
    if(!editorDraft)return;
    const d=editorDraft.value;
    setLabelReadText(d.labelReadText);setLabelReadImage(d.labelReadImage);setLabelReadName(d.labelReadName);setLabelReviewNote(d.labelReviewNote);
    setFormSku(d.formSku?.trim() || generateMainSku(storeCategory || d.formCategory));
    setFormTitle(d.formTitle);
    setFormCategory(d.formCategory);
    setFormProductGroup(d.formProductGroup);
    setCustomProductGroup(d.customProductGroup);
    setFormCustomCategory(d.formCustomCategory);
    setFormDescription(d.formDescription);
    setFormIngredients(d.formIngredients);
    setFormKeyActives(d.formKeyActives);
    setFormShelfLife(d.formShelfLife);
    setFormNotificationNumber(d.formNotificationNumber);
    setUseCommonShipping(d.useCommonShipping);
    setFormOrigin(d.formOrigin);
    setCustomOrigin(d.customOrigin);
    setFormLabelInfo(d.formLabelInfo);
    setFormOriginProofLinks(d.formOriginProofLinks);
    setFormOriginProofImages(d.formOriginProofImages);
    setFormLabelProofLinks(d.formLabelProofLinks);
    setFormLabelProofImages(d.formLabelProofImages);
    setFormPrice(d.formPrice);
    setFormFloorPrice(d.formFloorPrice);
    setFormAffiliateEnabled(d.formAffiliateEnabled);
    setFormStock(d.formStock);
    setFormPackageWeight(d.formPackageWeight);
    setFormPackageLength(d.formPackageLength);
    setFormPackageWidth(d.formPackageWidth);
    setFormPackageHeight(d.formPackageHeight);
    setFormSampleEnabled(d.formSampleEnabled ?? true);
    setFormSampleQuota(d.formSampleQuota);
    setFormImage(d.formImage);
    setFormSubImages(d.formSubImages);
    setFormVariants(d.formVariants);
    setAttrGroup1Name(d.attrGroup1Name);
    setAttrGroup1Values(d.attrGroup1Values);
    setHasTier2(d.hasTier2);
    setAttrGroup2Name(d.attrGroup2Name);
    setAttrGroup2Values(d.attrGroup2Values);
    setModalStep(1);setConfigurationTab('variants');setSaveError(null);setGalleryFeedback(null);
    showToast('Đã khôi phục nháp. Hãy kiểm tra lại trước khi gửi duyệt.');
  };
  const chooseCatalogueProduct=async(source:CatalogueProduct)=>{
    if(source.storeId===(currentStoreId || editorStore?.id)) {
      const existing=await productService.getProduct(source.id);
      setShowCatalogue(false);openEditModal(existing);return;
    }
    setLabelReadText('');setLabelReadImage('');setLabelReadName('');setLabelReviewNote('');setFormShelfLife('');setFormNotificationNumber('');
    setFormTitle(source.title);setFormDescription(source.description||'');setFormProductGroup(source.productGroup||'');
    setCustomProductGroup(Boolean(source.productGroup&&!productGroupOptions.includes(source.productGroup)));
    setFormOrigin(source.origin||'');setFormIngredients(source.ingredients||'');setFormLabelInfo(source.labelInfo||'');
    setFormImage(source.imageUrl||'');setFormSubImages([]);setFormPrice('');setFormFloorPrice('');setFormStock('');
    setBatchPrice('');setBatchFloorPrice('');setBatchStock('');
    setFormVariants(generateCartesianVariants([],[],false,[],formSku));
    setAttrGroup1Name('');setAttrGroup1Values([]);setHasTier2(false);setAttrGroup2Name('');setAttrGroup2Values([]);
    setFormOriginProofLinks([]);setFormOriginProofImages([]);setFormLabelProofLinks([]);setFormLabelProofImages([]);
    setShowCatalogue(false);setSaveError(null);showToast('Đã lấy thông tin sản phẩm. Nhập giá, tồn kho và bổ sung minh chứng cho cửa hàng này.');
  };

  const categoryPreview=useCategoryCheck(showModal ? formTitle : '',storeCategory || formCategory,formProductGroup,formDescription);
  const wrongCategory=categoryPreview.result?.status==='BLOCK';
  const validateStep1 = (): { valid: boolean; errors: string[] } => {
    const errors: string[] = [];
    if (!formTitle.trim()) errors.push('Vui lòng nhập tên sản phẩm.');
    if (wrongCategory) errors.push(categoryPreview.result!.message);
    if (!formSku.trim()) errors.push('Chưa tạo được mã sản phẩm. Vui lòng mở lại biểu mẫu.');
    if (!formCategory.trim()) {
      errors.push('Vui lòng chọn ngành hàng sản phẩm.');
    }
    if (formCategory === 'Danh mục khác (Tự nhập)' && !formCustomCategory.trim()) {
      errors.push('Vui lòng nhập tên danh mục tùy chỉnh.');
    }
    if (!formImage.trim()) errors.push('Vui lòng tải ảnh bìa chính.');
    if (!formDescription.trim()) errors.push('Vui lòng nhập mô tả chi tiết sản phẩm.');
    if (formTitle.trim().length > 255 || formSku.trim().length > 100) errors.push('Tên sản phẩm tối đa 255 ký tự và mã sản phẩm tối đa 100 ký tự.');
    if (formSubImages.length > MAX_PRODUCT_GALLERY_IMAGES) errors.push('Sản phẩm có tối đa 4 ảnh phụ.');
    return { valid: errors.length === 0, errors };
  };

  const productBaseRate=entryPolicy?.actual.baseRate;
  const productTierRates=entryPolicy?.actual.tierRates;
  const validateStep2 = (): { valid: boolean; errors: string[] } => {
    const errors: string[] = [];
    if (attrGroup1Name.trim() && attrGroup1Values.length === 0) errors.push('Vui lòng thêm giá trị cho nhóm phân loại đã chọn.');
    if (attrGroup1Values.length > 0 && !attrGroup1Name.trim()) errors.push('Vui lòng chọn thuộc tính cho nhóm phân loại 1.');
    if (hasTier2 && (!attrGroup1Name.trim() || attrGroup1Values.length === 0 || !attrGroup2Name.trim() || attrGroup2Values.length === 0)) {
      errors.push('Vui lòng chọn thuộc tính và thêm giá trị cho cả hai nhóm phân loại.');
    }
    if (formVariants.length === 0) {
      errors.push('Sản phẩm cần có ít nhất 1 phân loại hàng.');
      return { valid: false, errors };
    }
    formVariants.forEach((v, idx) => {
      const vLabel = formVariants.length === 1 ? 'Phân loại hàng' : `Phân loại #${idx + 1} (${v.name || 'chưa đặt tên'})`;
      if (!v.name.trim()) errors.push(`${vLabel}: Vui lòng nhập tên phân loại.`);
      if (!v.sku.trim()) errors.push(`${vLabel}: Vui lòng nhập mã phân loại.`);
      if (v.floorPrice === '' || v.floorPrice === undefined || Number(v.floorPrice) <= 0) {
        errors.push(`${vLabel}: Nhập giá sàn bảo vệ biên lợi nhuận > 0.`);
      }
      if (v.price === '' || v.price === undefined || Number(v.price) <= 0) {
        errors.push(`${vLabel}: Nhập giá bán lớn hơn 0.`);
      }
      if (Number(v.floorPrice) > 0 && Number(v.price) > 0) {
        if (Number(v.price) < Number(v.floorPrice)) {
          errors.push(`${vLabel}: Giá bán (${Number(v.price).toLocaleString('vi-VN')} ₫) không được thấp hơn giá sàn (${Number(v.floorPrice).toLocaleString('vi-VN')} ₫).`);
        }
      }
      if(pricingPolicy&&Number(v.price)>0&&Number(v.floorPrice)>0) {
        const minimum=calculateMinSafePrice(Number(v.floorPrice),pricingPolicy.voucherPercent/100,(pricingPolicy.commissionPercent+(pricingPolicy.monthlyBonusPercent||0))/100);
        if(Number(v.price)>=Number(v.floorPrice)&&Number(v.price)<minimum)errors.push(`${vLabel}: Giá bán chưa đủ giữ sàn sau dự phòng; nhập ít nhất ${minimum.toLocaleString('vi-VN')} ₫.`);
      }
      if (v.stockQuantity === '' || v.stockQuantity === undefined || Number(v.stockQuantity) < 0 || !Number.isInteger(Number(v.stockQuantity))) {
        errors.push(`${vLabel}: Nhập tồn kho mở bán là số nguyên >= 0.`);
      }
      if (v.name.trim().length > 150 || v.sku.trim().length > 100) errors.push(`${vLabel}: tên tối đa 150 ký tự, mã phân loại tối đa 100 ký tự.`);
      if (!Number.isFinite(Number(v.price)) || !Number.isFinite(Number(v.floorPrice))) errors.push(`${vLabel}: Giá không hợp lệ.`);
      if (!useCommonShipping) errors.push(...parcelIssues(v as unknown as Record<string, unknown>, `${vLabel} · Đóng gói GHN`));
    });

    const skus = formVariants.map((v) => v.sku.trim().toUpperCase()).filter(Boolean);
    if (new Set(skus).size !== skus.length) {
      errors.push('Mã phân loại không được trùng nhau.');
    }

    // Thông số kỹ thuật sản phẩm (cấp sản phẩm)
    if (!formOrigin.trim()) {
      errors.push('Thông số sản phẩm: Vui lòng nhập nguồn gốc xuất xứ.');
    }
    if (/mỹ phẩm|chăm sóc|trang điểm|sức khỏe/i.test(storeCategory || formCategory) && !formIngredients.trim()) {
      errors.push('Thông số sản phẩm: Vui lòng nhập thành phần theo nhãn sản phẩm.');
    }
    if (!formLabelInfo.trim()) errors.push('Thông số sản phẩm: Vui lòng nhập hướng dẫn và bảo quản theo nhãn.');

    if (useCommonShipping) errors.push(...parcelIssues({packageWeight:formPackageWeight,packageLength:formPackageLength,packageWidth:formPackageWidth,packageHeight:formPackageHeight}, 'Đóng gói GHN'));
    const optionKeys = formVariants.map(v => [v.tier1Value || v.attributes?.[getVariantFields(formCategory)[0]?.key] || v.name, hasTier2 ? v.tier2Value || v.attributes?.[getVariantFields(formCategory)[1]?.key] : ''].map(x => (x || '').trim().toLocaleLowerCase('vi-VN')).join('|'));
    if (new Set(optionKeys).size !== optionKeys.length) errors.push('Có phân loại trùng tổ hợp thuộc tính.');
    if (formShelfLife.length > 200) errors.push('Hạn dùng tối đa 200 ký tự.');
    if (formKeyActives.length > 4000) errors.push('Đặc điểm nổi bật tối đa 4.000 ký tự.');

    return { valid: errors.length === 0, errors };
  };

  const validateStep3 = (): { valid: boolean; errors: string[] } => {
    const errors: string[] = [];
    const hasAnyProof = [...formOriginProofLinks, ...formOriginProofImages, ...formLabelProofLinks, ...formLabelProofImages].some((v) => v.trim());
    if (!hasAnyProof) {
      errors.push('Thêm ít nhất một ảnh nhãn, tài liệu sản phẩm hoặc liên kết hồ sơ nội bộ.');
    }
    if (missingSampleQuota) {
      errors.push('Nhập số suất mẫu là số nguyên từ 1 trở lên hoặc tắt Hàng mẫu CTV.');
    }
    if (formNotificationNumber.length > 100) errors.push('Số công bố tối đa 100 ký tự.');
    const proofLinks = [...formOriginProofLinks, ...formLabelProofLinks].filter(url => url.trim());
    if (proofLinks.some(url => {try {return !['http:', 'https:'].includes(new URL(url).protocol);} catch {return true;}})) errors.push('Liên kết minh chứng cần bắt đầu bằng http:// hoặc https://.');
    if (labelReadImage && !formLabelProofImages.includes(labelReadImage)) errors.push('Ảnh nguồn đọc nhãn đã bị xóa. Thêm lại ảnh hoặc đọc một ảnh nhãn khác.');
    if (labelDifferences.length && !labelReviewNote.trim()) errors.push('Có thông tin khác ảnh nhãn: bổ sung giải thích đối chiếu trước khi gửi.');
    if (labelReviewNote.length > 2000) errors.push('Giải thích đối chiếu tối đa 2.000 ký tự.');
    if (entryPolicy && (currentStoreId || editorStore?.id) && entryPolicy.storeId !== (currentStoreId || editorStore?.id)) errors.push('Chính sách chưa khớp cửa hàng đang chọn. Hãy tải lại.');
    if (!commissionPolicy || !entryPolicy || !pricingPolicy) errors.push('Chưa tải được chính sách của cửa hàng. Hãy thử lại ở phần giá.');
    if (uploadingImage || proofFailures.length) errors.push('Hoàn tất hoặc bỏ các ảnh tải lỗi trước khi gửi.');
    return { valid: errors.length === 0, errors };
  };

  const goToIssue = (index:number, error:string) => {
    const variant = Number(error.match(/^Phân loại #(\d+)/)?.[1] || 1);
    let selector: string;
    if (index === 0) {
      setModalStep(1);
      selector = /ảnh/i.test(error) ? '#product-section-media button'
        : /mô tả/.test(error) ? '#product-description-field' : '#product-title-field';
    } else if (index === 1 || /chính sách/.test(error)) {
      const tab = configurationTabForError(error);
      setModalStep(2);
      setConfigurationTab(tab);
      if (tab === 'shipping') {
        if (!useCommonShipping) setShippingPreviewIndex(variant-1);
        const key = error.includes(': Dài') ? 'packageLength' : error.includes(': Rộng') ? 'packageWidth'
          : error.includes(': Cao') ? 'packageHeight' : 'packageWeight';
        selector = '#product-shipping-panel input[id$="-'+key+'"]';
      } else if (tab === 'specs') {
        selector = error.includes('thành phần') ? '.product-spec-ingredients textarea'
          : error.includes('hướng dẫn') ? '.product-spec-label-info textarea'
          : error.includes('Hạn dùng') ? '.product-entry-shelf-life input'
          : error.includes('Đặc điểm') ? '.product-actives-control'
          : '.product-spec-origin';
      } else {
        const field = /giá bán/i.test(error) ? 'price' : /sàn|giá|chính sách/i.test(error) ? 'floor'
          : /tồn kho/.test(error) ? 'stock' : /SKU/.test(error) ? 'sku' : 'name';
        selector = '[data-variant-field="'+field+'-'+variant+'"]';
      }
    } else if (/khác ảnh nhãn|Giải thích đối chiếu/.test(error)) {
      setShowLabelComparison(true);
      selector = '.product-label-comparison-dialog textarea';
    } else {
      setModalStep(3);
      const label = /nhãn/.test(error) || proofFailures[0]?.section === 'label';
      selector = error.includes('suất mẫu') ? '#product-sample-quota'
        : error.includes('công bố') ? '#product-notification-number'
        : error.startsWith('Link') ? '.product-evidence-link-row input:invalid'
        : error.includes('ảnh tải lỗi') && proofFailures.length ? '.product-proof-failed'
        : label ? '[data-proof="label-proof-images"]' : '[data-proof="origin-proof-images"]';
    }
    requestAnimationFrame(()=>{
      const target = document.querySelector<HTMLElement>(selector)
        ?? document.querySelector<HTMLElement>('#product-editor-form [role="tabpanel"]:not([hidden]), #product-section-legal, #product-section-media');
      if (!target) return;
      const control = target.matches('input,textarea,button') ? target :
        target.querySelector<HTMLElement>('.product-proof-upload,.product-proof-add-file,input:not([type=file]),button,[role=combobox]');
      control?.focus({preventScroll:true});
      target.scrollIntoView({block:'center',inline:'nearest',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
      target.animate([{outline:'3px solid #d97706'},{outline:'3px solid transparent'}],{duration:2200});
    });
  };

  const stepChecks = [validateStep1(), validateStep2(), validateStep3()];
  const visibleErrors = typeof saveError === 'string' ? saveError.split('\n').filter(Boolean)
    : saveError?.step === modalStep ? stepChecks[modalStep-1].errors
      .filter(message=>modalStep!==2 || configurationTabForError(message)===configurationTab)
      .map(message=>message
        .replace(/^Phân loại #(\d+) \((.*)\): /,'#$1 · $2: ')
        .replace(/^Phân loại hàng: |^Thông số sản phẩm: |^Đóng gói GHN: /,'')
        .replace('Giá bán chưa đủ giữ sàn sau dự phòng; nhập ít nhất ','Giá bán tối thiểu ')
        .replace('Vui lòng nhập hướng dẫn và bảo quản theo nhãn.', 'Thiếu hướng dẫn sử dụng và bảo quản.')
        .replace('Vui lòng ','')) : [];
  const [isStep1Complete, isStep2Complete, isStep3Complete] = stepChecks.map(check => check.valid);

  const goToNextStep = () => {
    if (uploadingImage) return;
    setSaveError(null);
    if (modalStep === 1) {
      const v1 = validateStep1();
      if (!v1.valid) {
        setSaveError({step:1});
        return;
      }
      // Đảm bảo Phân loại 1 có SKU từ formSku nếu chưa có
      if (formVariants.length > 0 && !formVariants[0].sku) {
        setFormVariants((curr) => curr.map((v, i) => (i === 0 ? { ...v, sku: formSku } : v)));
      }
      setModalStep(2);
    } else if (modalStep === 2) {
      const v2 = validateStep2();
      const firstErrorTab = configurationTabForError(v2.errors[0]);
      if (configurationTab === 'variants' && (v2.valid || firstErrorTab !== 'variants')) {
        setConfigurationTab('specs');
        return;
      }
      if (configurationTab === 'specs' && (v2.valid || firstErrorTab === 'shipping')) {
        setConfigurationTab('shipping');
        return;
      }
      if (!v2.valid) {
        setConfigurationTab(firstErrorTab);
        setSaveError({step:2});
        return;
      }
      // Tự động gán fallback nếu trống để đồng bộ
      const syncIngredients = formIngredients.trim();
      const syncLabelInfo = formLabelInfo.trim();
      if (!formIngredients.trim()) setFormIngredients(syncIngredients);
      if (!formLabelInfo.trim()) setFormLabelInfo(syncLabelInfo);

      // Đồng bộ thông số từ Loại chính ra cấp sản phẩm
      const primary = formVariants[0];
      if (primary) {
        setFormPrice(primary.price);
        setFormFloorPrice(primary.floorPrice ?? '');
      }
      // Đồng bộ thông số sản phẩm và kiện GHN
      if (useCommonShipping) {
        setFormVariants((curr) =>
          curr.map((v) => ({
            ...v,
            origin: formOrigin || v.origin || '',
            ingredients: syncIngredients,
            labelInfo: syncLabelInfo,
            packageWeight: formPackageWeight,
            packageLength: formPackageLength,
            packageWidth: formPackageWidth,
            packageHeight: formPackageHeight,
          }))
        );
      } else {
        if (primary) {
          setFormPackageWeight(primary.packageWeight ?? '');
          setFormPackageLength(primary.packageLength ?? '');
          setFormPackageWidth(primary.packageWidth ?? '');
          setFormPackageHeight(primary.packageHeight ?? '');
        }
        setFormVariants((curr) =>
          curr.map((v) => ({
            ...v,
            origin: formOrigin || v.origin || '',
            ingredients: syncIngredients,
            labelInfo: syncLabelInfo,
          }))
        );
      }
      setModalStep(3);
    }
  };

  const goToPreviousStep = () => {
    setSaveError(null);
    if (modalStep === 2 && configurationTab !== 'variants') {
      setConfigurationTab(configurationTab === 'shipping' ? 'specs' : 'variants');
      return;
    }
    if (modalStep > 1) {
      setModalStep((prev) => (prev - 1) as 1 | 2 | 3);
    }
  };

  const activeCategory = useMemo(() => {
    const explicit = (formCategory && formCategory !== 'Danh mục khác (Tự nhập)' ? formCategory : formCustomCategory) || storeCategory;
    if (explicit) return explicit;
    // Infer from SKU prefix if explicit category is not yet set
    const upperSku = (formSku || '').toUpperCase();
    if (upperSku.startsWith('FASHION-') || upperSku.startsWith('APP-') || upperSku.startsWith('AURA-')) return 'Thời trang & Phụ kiện';
    if (upperSku.startsWith('HEALTH-') || upperSku.startsWith('BIO-') || upperSku.startsWith('GREEN-')) return 'Thực phẩm chức năng & Sức khỏe';
    if (upperSku.startsWith('TECH-') || upperSku.startsWith('LUM-') || upperSku.startsWith('SMART-')) return 'Thiết bị điện tử & Phụ kiện';
    if (upperSku.startsWith('SKIN-') || upperSku.startsWith('COS-') || upperSku.startsWith('SORA-')) return 'Mỹ phẩm & Chăm sóc da';
    return '';
  }, [storeCategory, formCategory, formCustomCategory, formSku]);

  const contextPlaceholders = useMemo(
    () => getCategoryContextPlaceholders(activeCategory),
    [activeCategory],
  );
  const registrationCategory = entryPolicy?.categoryCode === 'COSMETICS' || entryPolicy?.categoryCode === 'HEALTH'
    ? entryPolicy.categoryCode
    : /mỹ phẩm|chăm sóc da|cosmetic|skincare/i.test(activeCategory) ? 'COSMETICS'
      : /dinh dưỡng|thực phẩm|sức khỏe|health|nutrition/i.test(activeCategory) ? 'HEALTH' : '';
  const showProductRegistration = ['COSMETICS','HEALTH'].includes(registrationCategory) || Boolean(formNotificationNumber.trim());
  const registrationExample = registrationCategory === 'COSMETICS' ? '12345/24/CBMP-QLD'
    : registrationCategory === 'HEALTH' ? '1234/2026/ĐKSP' : '12/26/HCM';
  const showProductShelfLife = !/thời trang|may mặc|đồ tập|activewear|apparel|thiết bị|điện tử|gia dụng|smart|living/i.test(activeCategory)
    || Boolean(formShelfLife.trim());
  const attributeOptions = useMemo(() => productAttributeOptions(activeCategory, [
    { name: contextPlaceholders.group1Name, presets: contextPlaceholders.group1Presets },
    { name: contextPlaceholders.group2Name, presets: contextPlaceholders.group2Presets },
  ]), [activeCategory, contextPlaceholders]);
  const group1Suggestions = attributeOptions.find((item) => item.name === attrGroup1Name)?.presets || [];
  const group2Suggestions = attributeOptions.find((item) => item.name === attrGroup2Name)?.presets || [];
  const attributeSelectOptions = (excludedName = '') => [
    { value: '', label: 'Chọn cách phân loại' },
    ...attributeOptions.filter((item) => item.name !== excludedName).map((item) => ({
      value: item.name, label: item.displayName || item.name,
      content: <span className="product-attribute-option"><span>{item.displayName || item.name}</span><small>Ví dụ: {item.example || item.presets.slice(0, 3).join(', ')}</small></span>,
    })),
    { value: '__custom__', label: 'Khác — tự đặt tên' },
  ];

  const totalVariantStock = useMemo(() => {
    return formVariants.reduce((sum, v) => sum + (Number(v.stockQuantity) || 0), 0);
  }, [formVariants]);

  const variantPriceRange = useMemo(() => {
    const prices = formVariants.map((v) => Number(v.price) || 0).filter((p) => p > 0);
    if (prices.length === 0) return { min: Number(formPrice) || 0, max: Number(formPrice) || 0, isRange: false };
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    return { min, max, isRange: min !== max };
  }, [formVariants, formPrice]);


  const loadProductsRef = useRef<(background?: boolean, initial?: boolean) => Promise<void>>(() => Promise.resolve());
  const productRequestSequence = useRef(0);
  const productRequestInFlight = useRef<string | null>(null);
  const productScope = `${currentUser?.id || ''}:${currentStoreId || 'all'}`;
  const currentProductScope = useRef(productScope);
  currentProductScope.current = productScope;

  useEffect(() => {
    void loadProductsRef.current(false, true);
    return () => { productRequestSequence.current += 1; productRequestInFlight.current = null; };
  }, [productScope]);

  const viewProduct = (product: Product) => {
    setPreviewProduct(product);
  };

  const openAllVideoModeration = async (scope?: Product) => {
    setProductVideos([]);
    setSelectedVideoProduct(scope ?? {
      id: '__ALL__',
      sku: 'TẤT CẢ',
      title: 'Tất cả sản phẩm trong gian hàng',
    } as Product);
    setLoadingVideos(true);
    setVideoLoadError('');

    try {
      const res = await api.get('/media', {
        params: { assetType: 'VIDEO', limit: 100, storeId:currentStoreId || undefined },
        headers: { 'x-skip-cache': 'true' },
      });
      const body = res.data?.data ?? res.data ?? res;
      if (!Array.isArray(body.items)) throw new Error('Không đọc được danh sách video.');
      const assets = [...body.items];
      for (let page = 2; page <= Number(body.pagination?.totalPages || 1); page++) {
        const response = await api.get('/media', {params:{assetType:'VIDEO',limit:100,page,storeId:currentStoreId || undefined},headers:{'x-skip-cache':'true'}});
        const next = response.data?.data ?? response.data ?? response;
        if (!Array.isArray(next.items)) throw new Error('Chưa tải đủ danh sách video.');
        assets.push(...next.items);
      }
      let samples: any[] = [];
      if (!isAdminOrManager && !isKol) {
        const response = await api.get('/sample-requests/shop',{params:{storeId:currentStoreId || undefined},headers:{'x-skip-cache':'true'}});
        const rows = response.data?.data ?? response.data ?? response;
        if (!Array.isArray(rows)) throw new Error('Chưa tải được video từ hồ sơ hàng mẫu.');
        samples = rows;
      }
      const merged = mergeSampleVideoRecords(assets,samples);
      merged.sort((a: any, b: any) => {
        if (a.status === 'PENDING' && b.status !== 'PENDING') return -1;
        if (a.status !== 'PENDING' && b.status === 'PENDING') return 1;
        return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
      });
      setProductVideos(scope ? merged.filter(v=>(v.productId || v.product?.id) === scope.id) : merged);
    } catch (err) {
      setVideoLoadError(err instanceof Error ? err.message : 'Không tải được video CTV.');
    } finally {
      setLoadingVideos(false);
    }
  };

  const handleApproveVideo = async (mediaId: string, isFeatured: boolean) => {
    setReviewingMediaId(mediaId);
    try {
      await api.patch(`/media/${mediaId}/review`, {
        status: 'APPROVED',
        isFeatured,
      });
      showToast(
        isFeatured
          ? 'Đã duyệt và ghim video làm nổi bật trang sản phẩm!'
          : 'Đã phê duyệt video đánh giá thành công!',
      );
      setProductVideos((prev) =>
        prev.map((v) => {
          const target = prev.find((item) => item.id === mediaId);
          const targetProductId = target?.product?.id || target?.productId;
          if (v.id === mediaId) {
            return {
              ...v,
              status: 'APPROVED',
              isFeatured,
              rejectionReason: null,
            };
          }
          if (isFeatured && (v.product?.id || v.productId) === targetProductId) {
            return { ...v, isFeatured: false };
          }
          return v;
        }),
      );
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Không thể phê duyệt video');
    } finally {
      setReviewingMediaId(null);
    }
  };

  const openRejectionModal = (media: any, actionType: 'REJECTED' | 'HIDDEN') => {
    setRejectionModalMedia(media);
    setRejectionActionType(actionType);
    setRejectionReasonInput('');
  };

  const handleConfirmRejection = async () => {
    if (!rejectionModalMedia) return;
    if (!rejectionReasonInput.trim()) {
      toast.warning('Bắt buộc phải nhập lý do khi từ chối hoặc ẩn video đánh giá!');
      return;
    }

    const mediaId = rejectionModalMedia.id;
    setReviewingMediaId(mediaId);
    try {
      await api.patch(`/media/${mediaId}/review`, {
        status: rejectionActionType,
        rejectionReason: rejectionReasonInput.trim(),
      });
      showToast(
        rejectionActionType === 'REJECTED'
          ? 'Đã từ chối video đánh giá và lưu lý do kiểm duyệt.'
          : 'Đã ẩn video khỏi trang sản phẩm thành công.',
      );
      setProductVideos((prev) =>
        prev.map((v) =>
          v.id === mediaId
            ? {
                ...v,
                status: rejectionActionType,
                rejectionReason: rejectionReasonInput.trim(),
                isFeatured: false,
              }
            : v,
        ),
      );
      setRejectionModalMedia(null);
      setRejectionReasonInput('');
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Thao tác kiểm duyệt thất bại');
    } finally {
      setReviewingMediaId(null);
    }
  };


  useEffect(() => {
    if (typeof window === 'undefined' || window.self === window.top) return;

    window.parent.postMessage(
      { type: 'SCANMS_PRODUCT_MODAL_STATE', open: showModal },
      window.location.origin,
    );

    return () => {
      if (showModal) {
        window.parent.postMessage(
          { type: 'SCANMS_PRODUCT_MODAL_STATE', open: false },
          window.location.origin,
        );
      }
    };
  }, [showModal]);

  const loadProducts = async (background = false, initial = false) => {
    const scope = productScope;
    if (background && productRequestInFlight.current === scope) return;
    productRequestInFlight.current = scope;
    const sequence = ++productRequestSequence.current;
    try {
      const query = shopCatalogQuery(currentUser?.id, currentStoreId);
      const res: any = shopCatalog && initial
        ? await productQueryClient.fetchQuery(query)
        : await productService.getProducts({ storeId: currentStoreId }, true);
      if (sequence !== productRequestSequence.current || currentProductScope.current !== scope) return;
      const items = res.items || [];
      if (currentStoreId && res.pagination?.total != null) {
        productQueryClient.setQueryData(['shop-product-count', currentStoreId], res.pagination.total);
      }
      const key = JSON.stringify([currentUser?.id, currentStoreId]);
      if (shopCatalog && !initial) productQueryClient.setQueryData(query.queryKey, res);
      cachedProductsMap.set(key, items);
      setProducts(items);
      setLoadedProductScope(scope);
    } catch (err) {
      console.error('Lỗi tải sản phẩm:', err);
    } finally {
      if (sequence === productRequestSequence.current) productRequestInFlight.current = null;
    }
  };
  loadProductsRef.current = loadProducts;

  useEffect(() => {
    if (isKol || isAdminOrManager) return;
    const refresh = () => { if (document.visibilityState === 'visible') void loadProductsRef.current(true); };
    const interval = pendingApprovalCount > 0 ? window.setInterval(refresh, 3000) : undefined;
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      if (interval !== undefined) window.clearInterval(interval);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [isKol, isAdminOrManager, pendingApprovalCount, productScope]);

  useEffect(() => {
    if (isKol) return;
    let disposed = false;
    let running = false;
    const refreshWarehouse = async () => {
      if (disposed || running || document.visibilityState === 'hidden') return;
      running = true;
      try {
        const store = !isAdminOrManager
          ? await storeService.getMyStore(true)
          : currentStoreId ? await api.get(`/stores/public/id/${currentStoreId}`).then((response: any) => response?.data || response) : null;
        if (disposed || !store) return;
        setEditorStore(store);
        if (store.categoryName) setStoreCategory(store.categoryName);
      } catch {
        // Keep the last confirmed warehouse and all unsaved product fields on a transient failure.
      } finally { running = false; }
    };
    void refreshWarehouse();
    if (!showModal || isAdminOrManager) return () => { disposed = true; };
    const refreshVisible = () => { void refreshWarehouse(); };
    const interval = window.setInterval(refreshVisible, 5000);
    window.addEventListener('focus', refreshVisible);
    window.addEventListener('pageshow', refreshVisible);
    document.addEventListener('visibilitychange', refreshVisible);
    return () => {
      disposed = true;
      window.clearInterval(interval);
      window.removeEventListener('focus', refreshVisible);
      window.removeEventListener('pageshow', refreshVisible);
      document.removeEventListener('visibilitychange', refreshVisible);
    };
  }, [isAdminOrManager, isKol, currentStoreId, showModal]);

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastType(type);
    setToastMsg(msg);
    toastTimerRef.current = setTimeout(() => setToastMsg(null), 3000);
  };

  useEffect(() => {
    if (typeof saveError === 'string') setSaveError(null);
  }, [formTitle, formPrice, formFloorPrice, formVariants]);

  const handleSelectAll = (checked: boolean) => {
    const ids = pageProducts.map(product => product.id);
    setSelectedIds(current => checked ? [...new Set([...current, ...ids])] : current.filter(id => !ids.includes(id)));
  };

  const handleSelectOne = (id: string, checked: boolean) => {
    if (checked) {
      setSelectedIds([...selectedIds, id]);
    } else {
      setSelectedIds(selectedIds.filter((item) => item !== id));
    }
  };

  const handleCategoryChange = (categoryName: string) => {
    setFormCategory(categoryName);
    const nextFields = getVariantFields(categoryName);
    setFormVariants((current) => current.map((variant) => {
      const attributes = Object.fromEntries(nextFields
        .filter((field) => variant.attributes[field.key])
        .map((field) => [field.key, variant.attributes[field.key]]));
      return { ...variant, attributes, name: variantDisplayName(attributes, nextFields) || variant.name };
    }));
    if (!editingProduct && (!formSku || STANDARD_CATEGORIES.some((c) => formSku.startsWith(c.prefix)))) {
      setFormSku(generateMainSku(categoryName, 'PROD'));
    }
  };

  const addVariant = () => {
    setFormVariants((current) => {
      const primary = current[0];
      const count = current.length + 1;
      const baseSku = formSku ? `${formSku}-V${count}` : `SKU-V${count}`;
      let uniqueSku = baseSku;
      let counter = 1;
      while (current.some((item) => item.sku === uniqueSku)) {
        counter++;
        uniqueSku = `${baseSku}-${counter}`;
      }
      return [
        ...current,
        {
          sku: uniqueSku,
          name: `Phân loại ${count}`,
          price: primary?.price || Number(formPrice) || 0,
          floorPrice: primary?.floorPrice || Number(formFloorPrice) || '',
          stockQuantity: '' as const,
          imageUrl: '',
          // Kế thừa thông minh từ Loại 1 để không phải gõ lại
          origin: primary?.origin || formOrigin || '',
          ingredients: primary?.ingredients || formIngredients || '',
          labelInfo: primary?.labelInfo || formLabelInfo || '',
          packageWeight: primary?.packageWeight || formPackageWeight,
          packageLength: primary?.packageLength || formPackageLength,
          packageWidth: primary?.packageWidth || formPackageWidth,
          packageHeight: primary?.packageHeight || formPackageHeight,
          attributes: { type: `Phân loại ${count}` },
        },
      ];
    });
    showToast(`Đã thêm Phân loại #${formVariants.length + 1}`);
  };

  const removeVariant = (index: number) => {
    if (formVariants.length <= 1) {
      showToast('Sản phẩm cần ít nhất một phân loại, không thể xóa phân loại cuối cùng.');
      return;
    }
    setFormVariants((current) => current.filter((_, idx) => idx !== index));
    showToast(`Đã xóa phân loại #${index + 1}`);
  };

  const cloneVariant = (index: number) => {
    const target = formVariants[index];
    if (!target) return;
    const baseSku = target.sku ? `${target.sku.replace(/-COPY\d*$/, '')}-COPY` : `${formSku || 'SKU'}-COPY`;
    let uniqueSku = baseSku;
    let counter = 1;
    while (formVariants.some((v) => v.sku === uniqueSku)) {
      counter++;
      uniqueSku = `${baseSku}${counter}`;
    }
    const cloned: ProductVariantItem = {
      ...target,
      id: undefined,
      sku: uniqueSku,
      name: `${target.name || 'Phân loại'} (Bản sao)`,
      attributes: { ...target.attributes },
    };
    setFormVariants((current) => {
      const next = [...current];
      next.splice(index + 1, 0, cloned);
      return next;
    });
    showToast(`Đã nhân bản phân loại "${target.name || 'SKU'}".`);
  };

  const copyShippingFromPrimary = (index: number) => {
    const primary = formVariants[0];
    if (!primary) return;
    setFormVariants((curr) =>
      curr.map((v, i) =>
        i === index
          ? {
              ...v,
              packageWeight: primary.packageWeight ?? formPackageWeight,
              packageLength: primary.packageLength ?? formPackageLength,
              packageWidth: primary.packageWidth ?? formPackageWidth,
              packageHeight: primary.packageHeight ?? formPackageHeight,
            }
          : v
      )
    );
    showToast(`Đã sao chép kích thước kiện GHN từ Phân loại 1 sang Phân loại #${index + 1}`);
  };

  const generateCartesianVariants = (
    g1Values: string[],
    g2Values: string[],
    useTier2: boolean,
    existingVariants: ProductVariantItem[],
    baseSku: string,
  ): ProductVariantItem[] => {
    const fields = getVariantFields(formCategory);
    const primaryAttrKey = fields[0]?.key || 'type';
    const secondaryAttrKey = fields[1]?.key || 'specification';
    const cleanG1 = g1Values.map((v) => v.trim()).filter(Boolean);
    const cleanG2 = g2Values.map((v) => v.trim()).filter(Boolean);

    if (cleanG1.length === 0) {
      return [{
        ...existingVariants[0],
        name: 'Phân loại tiêu chuẩn',
        tier1Value: 'Phân loại tiêu chuẩn',
        tier2Value: undefined,
        sku: existingVariants[0]?.sku || baseSku || 'SKU-01',
        price: existingVariants[0]?.price ?? 0,
        floorPrice: existingVariants[0]?.floorPrice ?? 0,
        stockQuantity: existingVariants[0]?.stockQuantity ?? '',
        imageUrl: existingVariants[0]?.imageUrl || '',
        attributes: { [primaryAttrKey]: 'Phân loại tiêu chuẩn' },
      }];
    }

    if (!useTier2 || cleanG2.length === 0) {
      return cleanG1.map((v1, idx) => {
        const found = existingVariants.find(
          (v) => (v.tier1Value && v.tier1Value === v1 && (!v.tier2Value || cleanG2.length === 0)) || v.name === v1
        );
        if (found) {
          return { ...found, tier1Value: v1, tier2Value: undefined, name: v1 };
        }
        const cleanSlug = v1.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
        return {
          name: v1,
          tier1Value: v1,
          sku: `${baseSku || 'SKU'}-${cleanSlug || String(idx + 1).padStart(2, '0')}`,
          price: 0,
          floorPrice: 0,
          stockQuantity: '',
          imageUrl: '',
          attributes: { [primaryAttrKey]: v1 },
        };
      });
    }

    // Nhân tổ hợp Đề-các (Cartesian Product)
    const result: ProductVariantItem[] = [];
    cleanG1.forEach((v1, i1) => {
      cleanG2.forEach((v2, i2) => {
        const combinedName = `${v1}, ${v2}`;
        const found = existingVariants.find(
          (v) => (v.tier1Value === v1 && v.tier2Value === v2) || v.name === combinedName
        );
        if (found) {
          result.push({ ...found, tier1Value: v1, tier2Value: v2, name: combinedName });
        } else {
          const s1 = v1.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || `V${i1 + 1}`;
          const s2 = v2.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || `S${i2 + 1}`;
          const secKey = secondaryAttrKey && secondaryAttrKey !== primaryAttrKey ? secondaryAttrKey : 'specification';
          result.push({
            name: combinedName,
            tier1Value: v1,
            tier2Value: v2,
            sku: `${baseSku || 'SKU'}-${s1}-${s2}`,
            price: 0,
            floorPrice: 0,
            stockQuantity: '',
            imageUrl: '',
            attributes: { [primaryAttrKey]: v1, [secKey]: v2 },
          });
        }
      });
    });
    return result;
  };

  const handleAddGroup1Value = (val: string) => {
    if (!attrGroup1Name.trim()) { showToast('Vui lòng chọn thuộc tính nhóm phân loại 1 trước.', 'error'); return; }
    const trimmed = val.trim();
    if (!trimmed || attrGroup1Values.includes(trimmed)) return;
    const newValues = [...attrGroup1Values, trimmed];
    setAttrGroup1Values(newValues);
    setAttrGroup1Input('');
    setFormVariants((curr) =>
      generateCartesianVariants(newValues, attrGroup2Values, hasTier2,
        attrGroup1Values.length === 0 && curr.length === 1
          ? [{ ...curr[0], name: trimmed, tier1Value: trimmed }]
          : curr, formSku)
    );
  };

  const handleRemoveGroup1Value = (val: string) => {
    const newValues = attrGroup1Values.filter((v) => v !== val);
    setAttrGroup1Values(newValues);
    setFormVariants((curr) =>
      generateCartesianVariants(newValues, attrGroup2Values, hasTier2, curr, formSku)
    );
  };

  const handleAddGroup2Value = (val: string) => {
    if (!attrGroup2Name.trim()) { showToast('Vui lòng chọn thuộc tính nhóm phân loại 2 trước.', 'error'); return; }
    const trimmed = val.trim();
    if (!trimmed || attrGroup2Values.includes(trimmed)) return;
    const newValues = [...attrGroup2Values, trimmed];
    setAttrGroup2Values(newValues);
    setAttrGroup2Input('');
    setFormVariants((curr) =>
      generateCartesianVariants(attrGroup1Values, newValues, true, curr, formSku)
    );
  };

  const handleRemoveGroup2Value = (val: string) => {
    const newValues = attrGroup2Values.filter((v) => v !== val);
    setAttrGroup2Values(newValues);
    setFormVariants((curr) =>
      generateCartesianVariants(attrGroup1Values, newValues, true, curr, formSku)
    );
  };

  const handleEnableTier2 = () => {
    setHasTier2(true);
    setAttrGroup2Name('');
    setAttrGroup2Values([]);
  };

  const handleDisableTier2 = () => {
    setHasTier2(false);
    setAttrGroup2Values([]);
    setFormVariants((curr) =>
      generateCartesianVariants(attrGroup1Values, [], false, curr, formSku)
    );
  };

  const applyBatchValues = () => {
    const bPrice = batchPrice === '' ? null : Math.max(0, Number(batchPrice));
    const bFloorPrice = batchFloorPrice === '' ? null : Math.max(0, Number(batchFloorPrice));
    const bStock = batchStock === '' ? null : Math.max(0, Number(batchStock));

    if (bPrice === null && bFloorPrice === null && bStock === null) {
      showToast('Vui lòng nhập ít nhất một chỉ số (Giá sàn, Giá bán hoặc Tồn kho) để áp dụng.');
      return;
    }
    setFormVariants((curr) =>
      curr.map((v) => ({
        ...v,
        ...(bFloorPrice !== null ? { floorPrice: bFloorPrice } : {}),
        ...(bPrice !== null ? { price: bPrice } : {}),
        ...(bStock !== null ? { stockQuantity: bStock } : {}),
      }))
    );
    showToast(`Đã áp dụng hàng loạt cho tất cả ${formVariants.length} phân loại!`);
  };

  const applySuggestedPrices = (reserve: number) => {
    if (!pricingPolicy) { showToast('Chưa tải được chính sách giá. Vui lòng thử lại.', 'error'); return; }
    const commonFloor = batchFloorPrice.trim() ? Number(batchFloorPrice) : null;
    const floors = formVariants.map((variant) => commonFloor ?? Number(variant.floorPrice));
    if (!floors.length || floors.some((floor) => !Number.isFinite(floor) || floor <= 0)) {
      showToast('Nhập giá sàn chung hoặc giá sàn cho từng phân loại trước khi tính giá gợi ý.', 'error');
      document.querySelector<HTMLInputElement>('.product-batch-field input')?.focus();
      return;
    }
    const prices = floors.map((floor) => calculateMinSafePrice(floor, pricingPolicy.voucherPercent / 100, (pricingPolicy.commissionPercent + (pricingPolicy.monthlyBonusPercent || 0)) / 100, reserve));
    setBatchPrice(prices.every((price) => price === prices[0]) ? String(prices[0]) : '');
    setFormVariants((current) => current.map((variant, index) => ({ ...variant, floorPrice: floors[index], price: prices[index] })));
    showToast(`Đã áp dụng giá gợi ý ${reserve === 0 ? 'cơ bản' : `dự phòng ${Math.round(reserve * 100)}%`} cho ${formVariants.length} phân loại.`);
  };

  const openCreateModal = () => {
    setSaveError(null);
    setModalStep(1);

    setEditingProduct(null);
    const initialCategory = storeCategory || STANDARD_CATEGORIES[0].name;
    setFormCategory(initialCategory);
    setFormProductGroup('');
    setCustomProductGroup(false);
    setFormCustomCategory('');
    const defaultSku = generateMainSku(initialCategory);
    setFormSku(defaultSku);
    setFormTitle('');
    setFormDescription('');
    setFormIngredients('');
    setFormKeyActives('');
    setFormShelfLife('');
    setLabelReadText('');setLabelReadImage('');setLabelReadName('');setLabelReviewNote('');
    setFormNotificationNumber('');
    setUseCommonShipping(true);
    setFormOrigin('');
    setFormLabelInfo('');
    setFormOriginProofLinks([]);
    setFormOriginProofImages([]);
    setFormLabelProofLinks([]);
    setFormLabelProofImages([]);
    setFormPrice('');
    setFormFloorPrice('');
    setBatchFloorPrice('');
    setBatchPrice('');
    setBatchStock('');
    setFormAffiliateEnabled(true);
    setFormStock('');
    setFormPackageWeight('');
    setFormPackageLength('');
    setFormPackageWidth('');
    setFormPackageHeight('');
    setFormSampleEnabled(true);
    setFormSampleQuota('');
    setFormImage('');
    setFormSubImages([]);

    setAttrGroup1Name('');
    setAttrGroup1Values([]);
    setHasTier2(false);
    setAttrGroup2Name('');
    setAttrGroup2Values([]);

    const initialVariants = generateCartesianVariants(
      [],
      [],
      false,
      [],
      defaultSku,
    );
    setFormVariants(initialVariants);
    setCustomOrigin(false);
    setShowModal(true);
  };

  const closeProductModal = () => {
    galleryUploadRef.current?.abort(); galleryUploadRef.current = null;
    setGalleryPreview({ subs: {} }); setGalleryFeedback(null); setGalleryUploadNotice(null); setUploadingImage(false); setUploadingSlot(null);
    setIdentityWarning(null);
    confirmedIdentity.current = '';
    setModalStep(1);
    setShowModal(false);
    if (returnToDashboard) {
      setReturnToDashboard(false);
      navigate('/merchant/dashboard', { replace: true });
    }
  };

  useEffect(() => {
    if (hasHandledParamsRef.current) return;
    const shouldReturnToDashboard = searchParams.get('returnTo') === 'dashboard';
    const shouldOpenCreate = searchParams.get('create') === '1' && !isKol;
    if (shouldReturnToDashboard) setReturnToDashboard(true);
    if (shouldOpenCreate) openCreateModal();
    if (searchParams.has('create') || searchParams.has('returnTo')) {
      hasHandledParamsRef.current = true;
      setSearchParams((previous) => {
        const next = new URLSearchParams(previous);
        next.delete('create');
        next.delete('returnTo');
        return next;
      }, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, isKol, setSearchParams]);

  const openEditModal = (p: any) => {
    setSaveError(null);
    setModalStep(1);
    setEditingProduct(p);
    setFormProductGroup(p.productGroup || '');
    setCustomProductGroup(Boolean(p.productGroup && !productGroupsForCategory(storeCategory || p.categoryName || '').includes(p.productGroup)));
    setFormSku(p.sku?.trim() || generateMainSku(storeCategory || p.categoryName || p.category || ''));
    setFormTitle(p.title || p.name);
    const variantEntryAttrs = p.variants?.[0]?.attributes;
    const pAttrs = {
      ...(variantEntryAttrs && typeof variantEntryAttrs === 'object' && !Array.isArray(variantEntryAttrs) ? variantEntryAttrs : {}),
      ...(p.attributes && typeof p.attributes === 'object' && !Array.isArray(p.attributes) ? p.attributes : {}),
    };
    const matchedCat = STANDARD_CATEGORIES.find((c) => c.name === (p.categoryName || p.category));
    if (matchedCat) {
      setFormCategory(matchedCat.name);
      setFormCustomCategory('');
    } else {
      setFormCategory('Danh mục khác (Tự nhập)');
      setFormCustomCategory(p.categoryName || p.category || '');
    }
    let initialDesc = p.description || '';
    const specsMatch = initialDesc.match(/📌 THÔNG SỐ KỸ THUẬT(?: SẢN PHẨM)?:\n([\s\S]*?)(?:\n\n|$)/);
    if (specsMatch) {
      initialDesc = initialDesc.replace(specsMatch[0], '').trim();
    }
    setFormDescription(initialDesc);
    setFormIngredients(p.ingredients || '');
    setFormKeyActives(pAttrs.keyActives || p.keyActives || p.variants?.[0]?.attributes?.keyActives || '');
    setFormShelfLife(pAttrs.shelfLife || p.shelfLife || '');
    setLabelReadText(pAttrs.labelReadText || '');setLabelReadImage(pAttrs.labelReadImage || '');setLabelReadName(pAttrs.labelReadName || '');setLabelReviewNote(pAttrs.labelReviewNote || '');
    setFormNotificationNumber(pAttrs.notificationNumber || p.notificationNumber || '');
    setFormOrigin(p.origin || '');
    setFormLabelInfo(p.labelInfo || '');
    setFormOriginProofLinks(Array.isArray(p.originProofLinks) ? p.originProofLinks : []);
    setFormOriginProofImages(Array.isArray(p.originProofImages) ? p.originProofImages : []);
    setFormLabelProofLinks(Array.isArray(p.labelProofLinks) ? p.labelProofLinks : []);
    setFormLabelProofImages(Array.isArray(p.labelProofImages) ? p.labelProofImages : []);
    const currentPrice = Number(p.price) || 0;
    setFormPrice(currentPrice);
    setFormAffiliateEnabled(p.isAffiliateEnabled !== false);
    setFormStock(p.stockQuantity ?? p.stock ?? 0);
    setFormPackageWeight(p.packageWeight ?? '');
    setFormPackageLength(p.packageLength ?? '');
    setFormPackageWidth(p.packageWidth ?? '');
    setFormPackageHeight(p.packageHeight ?? '');
    setFormSampleEnabled(p.sampleEnabled === true);
    setFormSampleQuota(Number(p.sampleQuota) || '');
    setFormImage(p.imageUrl || '');
    const existingVariants = Array.isArray(p.variants) ? p.variants : [];
    const mappedVariants: ProductVariantItem[] = existingVariants.map((variant: any) => ({
      id: variant.id,
      sku: variant.sku || '',
      packageWeight: variant.packageWeight ?? (variant.attributes?.packageWeight ? Number(variant.attributes.packageWeight) : (p.packageWeight ?? '')),
      packageLength: variant.packageLength ?? (variant.attributes?.packageLength ? Number(variant.attributes.packageLength) : (p.packageLength ?? '')),
      packageWidth: variant.packageWidth ?? (variant.attributes?.packageWidth ? Number(variant.attributes.packageWidth) : (p.packageWidth ?? '')),
      packageHeight: variant.packageHeight ?? (variant.attributes?.packageHeight ? Number(variant.attributes.packageHeight) : (p.packageHeight ?? '')),
      origin: variant.origin ?? variant.attributes?.origin ?? (p.origin || ''),
      ingredients: variant.ingredients ?? variant.attributes?.ingredients ?? (p.ingredients || ''),
      labelInfo: variant.labelInfo ?? variant.attributes?.labelInfo ?? (p.labelInfo || ''),
      name: variant.name || 'Phân loại tiêu chuẩn',
      attributes: variant.attributes && typeof variant.attributes === 'object' && !Array.isArray(variant.attributes) ? variant.attributes : {},
      price: Number(variant.price ?? p.price) || 0,
      floorPrice: Number(variant.floorPrice ?? (p as any).floorPrice ?? 0) || 0,
      stockQuantity: Number(variant.stockQuantity ?? p.stockQuantity ?? 0),
      imageUrl: variant.imageUrl || '',
    }));

    if (mappedVariants.length === 0) {
      mappedVariants.push({
        name: 'Phân loại tiêu chuẩn',
        sku: p.sku || '',
        imageUrl: p.imageUrl || '',
        price: Number(p.price) || 0,
        floorPrice: Number((p as any).floorPrice ?? 0) || 0,
        stockQuantity: Number(p.stockQuantity ?? 0),
        origin: p.origin || 'Việt Nam',
        ingredients: p.ingredients || '',
        labelInfo: p.labelInfo || '',
        packageWeight: p.packageWeight ?? '',
        packageLength: p.packageLength ?? '',
        packageWidth: p.packageWidth ?? '',
        packageHeight: p.packageHeight ?? '',
        attributes: {},
      });
    }

    setFormFloorPrice(mappedVariants[0]?.floorPrice ?? (p as any).floorPrice ?? '');
    setBatchFloorPrice('');

    const catInfo = getCategoryContextPlaceholders(p.category || storeCategory || '');
    const hasComma = mappedVariants.some((v) => v.name.includes(','));
    if (hasComma) {
      setHasTier2(true);
      setAttrGroup1Name(mappedVariants[0]?.attributes?.attributeGroup1Name || catInfo.group1Name || 'Màu sắc');
      setAttrGroup2Name(mappedVariants[0]?.attributes?.attributeGroup2Name || catInfo.group2Name || 'Kích cỡ (Size)');
      const g1Vals = Array.from(new Set(mappedVariants.map((v) => v.name.split(',')[0].trim()))).filter(Boolean);
      const g2Vals = Array.from(new Set(mappedVariants.map((v) => v.name.split(',')[1]?.trim()))).filter(Boolean);
      setAttrGroup1Values(g1Vals.length ? g1Vals : ['Mặc định']);
      setAttrGroup2Values(g2Vals);
      mappedVariants.forEach((v) => {
        const parts = v.name.split(',');
        v.tier1Value = parts[0]?.trim();
        v.tier2Value = parts[1]?.trim();
      });
    } else {
      setHasTier2(false);
      setAttrGroup1Name(mappedVariants[0]?.attributes?.attributeGroup1Name || catInfo.group1Name || 'Phân loại');
      const g1Vals = Array.from(new Set(mappedVariants.map((v) => v.name.trim()))).filter(Boolean);
      setAttrGroup1Values(g1Vals.length ? g1Vals : ['Mặc định']);
      setAttrGroup2Values([]);
      mappedVariants.forEach((v) => {
        v.tier1Value = v.name;
      });
    }
    setFormVariants(mappedVariants);
    const hasDifferentShipping = mappedVariants.length > 1 && mappedVariants.some((v) =>
      Number(v.packageWeight || 0) !== Number(mappedVariants[0].packageWeight || 0) ||
      Number(v.packageLength || 0) !== Number(mappedVariants[0].packageLength || 0) ||
      Number(v.packageWidth || 0) !== Number(mappedVariants[0].packageWidth || 0) ||
      Number(v.packageHeight || 0) !== Number(mappedVariants[0].packageHeight || 0)
    );
    setUseCommonShipping(pAttrs.shippingMode ? pAttrs.shippingMode === 'COMMON' : !hasDifferentShipping);

    // Thu thập danh sách ảnh phụ từ mediaAssets hoặc images
    const subs: string[] = [];
    if (Array.isArray(p.mediaAssets) && p.mediaAssets.length > 0) {
      p.mediaAssets.forEach((m: any) => {
        const u = m.urlOrContent || m.url;
        if (u && u !== p.imageUrl && !subs.includes(u)) {
          subs.push(u);
        }
      });
    } else if (Array.isArray(p.images) && p.images.length > 0) {
      p.images.forEach((u: string) => {
        if (u && u !== p.imageUrl && !subs.includes(u)) {
          subs.push(u);
        }
      });
    }
    setFormSubImages(subs);
    setCustomOrigin(false);
    setShowModal(true);
  };

  const uploadGalleryImages = async (jobs: Array<{ file: File; main: boolean; subIndex?: number }>) => {
    if (uploadingImage || galleryUploadRef.current || !jobs.length) return;
    try { jobs.forEach(job => validateProductImageFile(job.file)); }
    catch (error) { const message = error instanceof Error ? error.message : 'Ảnh không hợp lệ.'; setGalleryFeedback({ error:true, message }); showToast(message, 'error'); return; }
    const controller = new AbortController(); galleryUploadRef.current = controller;
    const previews = jobs.map(job => URL.createObjectURL(job.file));
    const pending: { main?: string; subs: Record<number, string> } = { subs: {} };
    jobs.forEach((job, index) => { if (job.main) pending.main = previews[index]; else pending.subs[job.subIndex!] = previews[index]; });
    setGalleryPreview(pending); setGalleryFeedback(null); setToastMsg(null); setGalleryUploadNotice(`Đang chuẩn bị ${jobs.length} ảnh…`);
    setUploadingImage(true); setUploadingSlot(jobs.length > 1 ? 'bulk' : jobs[0].main ? 'main' : `sub-${jobs[0].subIndex}`);
    const results: Array<string | null> = Array(jobs.length).fill(null);
    const failures: string[] = [];
    let cursor = 0;
    let completed = 0;
    const transferred = new Set<number>();
    const updateUploadNotice = () => {
      if (galleryUploadRef.current !== controller || controller.signal.aborted) return;
      setGalleryUploadNotice(transferred.size + completed === jobs.length && completed < jobs.length
        ? 'Đang hoàn tất tải ảnh…'
        : `Đang tải ảnh… ${completed}/${jobs.length}`);
    };
    const worker = async () => {
      while (!controller.signal.aborted && cursor < jobs.length) {
        const index = cursor++; const job = jobs[index];
        try {
          const file = await prepareProductUploadImage(job.file);
          if (controller.signal.aborted) return;
          const body = new FormData(); body.append('file', file);
          updateUploadNotice();
          const response: any = await api.post(job.main ? '/upload/product-cover' : '/upload/image?folder=scanms/products', body, {
            headers: { 'Content-Type': 'multipart/form-data' }, timeout: 60000, signal: controller.signal,
            onUploadProgress: event => {
              if (event.total && event.loaded >= event.total) { transferred.add(index); updateUploadNotice(); }
            },
          });
          const result = response?.data ?? response;
          const imageUrl = result?.secureUrl || result?.url;
          if (!imageUrl) throw new Error('Máy chủ chưa trả về ảnh.');
          results[index] = imageUrl;
        } catch (error: any) {
          if (!controller.signal.aborted) failures.push(`${job.file.name}: ${error?.message || 'Không tải được ảnh.'}`);
        } finally {
          transferred.delete(index); completed++;
          updateUploadNotice();
        }
      }
    };
    try {
      await Promise.all(Array.from({ length: Math.min(3, jobs.length) }, () => worker()));
      if (controller.signal.aborted || galleryUploadRef.current !== controller) return;
      // Commit in selection order, regardless of the order parallel uploads finish.
      const nextSubs = [...formSubImages];
      jobs.forEach((job, index) => {
        const url = results[index]; if (!url) return;
        if (job.main) setFormImage(url); else nextSubs[job.subIndex!] = url;
      });
      setFormSubImages(nextSubs.filter(Boolean));
      const count = results.filter(Boolean).length;
      const message = failures.length ? `Đã tải ${count}/${jobs.length} ảnh. ${failures[0]}${failures.length > 1 ? ` Còn ${failures.length - 1} ảnh khác chưa tải được.` : ''}` : `Đã tải ${count} ảnh thành công.`;
      setGalleryFeedback({ error: failures.length > 0, message });
      showToast(message, failures.length ? 'error' : 'success');
    } finally {
      previews.forEach(url => URL.revokeObjectURL(url));
      if (galleryUploadRef.current === controller) {
        galleryUploadRef.current = null; setGalleryPreview({ subs: {} }); setGalleryUploadNotice(null); setUploadingImage(false); setUploadingSlot(null);
      }
    }
  };

  const handleUploadSingleImage = async (file: File, isMain: boolean, subIndex?: number) => {
    if (!file || uploadingImage || galleryUploadRef.current) return;
    const target = subIndex ?? formSubImages.length;
    if (!isMain && target >= MAX_PRODUCT_GALLERY_IMAGES) { setGalleryFeedback({error:true,message:'Tối đa 4 ảnh bổ sung. Hãy xóa hoặc thay ảnh hiện có.'}); return; }
    if (isMain && !formCategory) {
      const suggestedCategory = inferCategoryFromTitle(file.name.replace(/[_-]/g, ' '));
      if (suggestedCategory) handleCategoryChange(suggestedCategory);
    }
    await uploadGalleryImages([{ file, main: isMain, subIndex: isMain ? undefined : target }]);
  };

  const uploadProofJobs = async (jobs:ProofJob[]) => {
    if (!jobs.length || uploadingImage || proofUploadRef.current) return;
    const storeId=editingProduct?.storeId || currentStoreId || editorStore?.id;
    if(!storeId){showToast('Chưa xác định được cửa hàng. Vui lòng thử lại.');return;}
    const controller=new AbortController(); proofUploadRef.current=controller;
    const section=jobs[0].section;
    setUploadingImage(true);setUploadingSlot(`${section}-proof`);
    let completed=0;
    try {
      for(const job of jobs){
        if(controller.signal.aborted) break;
        setProofUploadProgress({section,completed,total:jobs.length,name:job.file.name});
        try {
          const body=new FormData();body.append('file',job.file);
          const response:any=await api.post(`/products/evidence/images?storeId=${encodeURIComponent(storeId)}&kind=${section}`,body,{
            headers:{'Content-Type':'multipart/form-data'},timeout:60000,signal:controller.signal
          });
          if(controller.signal.aborted) break;
          const result=response?.data||response;
          if(!privateProofId(result?.secureUrl||''))throw new Error('Máy chủ chưa xác nhận ảnh. Hãy thử lại.');
          const url=result.secureUrl;
          setProofFileDetails(current=>({...current,[url]:{name:result.name||job.file.name,size:result.size||job.file.size}}));
          const append=(current:string[])=>[...new Set([...current,url])].slice(0,10);
          if(section==='origin')setFormOriginProofImages(append);else setFormLabelProofImages(append);
          setProofFailures(current=>current.filter(item=>item.id!==job.id));
          completed++;
        }catch(error:any){
          if(controller.signal.aborted) break;
          setProofFailures(current=>[...current.filter(item=>item.id!==job.id),{...job,error:typeof error?.response?.data?.message==='string'?error.response.data.message:'Tải chưa thành công. Vui lòng thử lại.'}]);
        }
      }
      if(!controller.signal.aborted&&completed)showToast(`Đã tải ${completed}/${jobs.length} ảnh minh chứng thành công.`);
    }finally{
      if(proofUploadRef.current===controller){proofUploadRef.current=null;setUploadingImage(false);setUploadingSlot(null);setProofUploadProgress(null);}
    }
  };
  const handleUploadProofImages = async (files:FileList|null,section:'origin'|'label') => {
    if(!files?.length||uploadingImage)return;
    const current=section==='origin'?formOriginProofImages:formLabelProofImages;
    const remaining=Math.max(0,10-current.length-proofFailures.filter(job=>job.section===section).length);
    if(!remaining){showToast('Mỗi mục có tối đa 10 ảnh. Hãy gỡ ảnh không cần dùng.');return;}
    const jobs:ProofJob[]=[];
    for(const file of Array.from(files).slice(0,remaining)){
      if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size<=0||file.size>5*1024*1024){
        showToast(`Bỏ qua ${file.name}: chỉ nhận JPG, PNG, WEBP, tối đa 5 MB/ảnh.`);continue;
      }
      jobs.push({id:crypto.randomUUID(),section,file});
    }
    await uploadProofJobs(jobs);
  };

  const handleBulkUpload = async (files: FileList | null) => {
    if (!files?.length || uploadingImage || galleryUploadRef.current) return;
    const fileList = Array.from(files);
    const needsCover = !formImage;
    const capacity = MAX_PRODUCT_GALLERY_IMAGES - formSubImages.length + (needsCover ? 1 : 0);
    if (fileList.length > capacity) { setGalleryFeedback({ error:true,message:`Chỉ có thể thêm ${Math.max(0, capacity)} ảnh nữa.` }); return; }
    await uploadGalleryImages(fileList.map((file, index) => ({ file, main: needsCover && index === 0,
      subIndex: needsCover && index === 0 ? undefined : formSubImages.length + index - (needsCover ? 1 : 0) })));
  };

  const handleSetAsMain = async (subIndex: number) => {
    const targetSub = formSubImages[subIndex];
    if (!targetSub) return;
    try { await validateProductCoverUrl(targetSub); }
    catch (error) { showToast(error instanceof Error ? error.message : 'Ảnh chưa đạt chuẩn ảnh bìa.'); return; }
    const nextSubs = [...formSubImages];
    if (formImage) {
      nextSubs[subIndex] = formImage;
    } else {
      nextSubs.splice(subIndex, 1);
    }
    setFormImage(targetSub);
    setFormSubImages(nextSubs);
    setGalleryFeedback({ error:false, message:'Đã cập nhật ảnh bìa.' });
  };

  const handleRemoveSubImage = (subIndex: number) => {
    setFormSubImages(formSubImages.filter((_, idx) => idx !== subIndex));
    setGalleryFeedback(null);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (savingProduct || saveLocked.current) return;
    if (formSubImages.length > MAX_PRODUCT_GALLERY_IMAGES) {
      setSaveError('Sản phẩm có tối đa 4 ảnh phụ. Vui lòng xóa ảnh vượt giới hạn trước khi lưu.'); return;
    }
    submittedForm.current = e.currentTarget as HTMLFormElement;
    setSaveError(null);

    // Đồng bộ thông số từ Phân loại 1 (Loại chính) ra cấp sản phẩm
    const primary = formVariants[0];
    const effectivePackageWeight = useCommonShipping
      ? formPackageWeight
      : (primary?.packageWeight ?? '');
    const effectivePackageLength = useCommonShipping
      ? formPackageLength
      : (primary?.packageLength ?? '');
    const effectivePackageWidth = useCommonShipping
      ? formPackageWidth
      : (primary?.packageWidth ?? '');
    const effectivePackageHeight = useCommonShipping
      ? formPackageHeight
      : (primary?.packageHeight ?? '');
    const effectiveStock = formVariants.length > 0 ? totalVariantStock : Number(formStock || 0);
    const effectivePrice = formVariants.length > 0 && variantPriceRange.min > 0 ? variantPriceRange.min : Number(formPrice || 0);

    // Chuẩn hóa danh sách phân loại gửi lên API
    const fields = getVariantFields(formCategory);
    const primaryAttrKey = fields[0]?.key || 'type';
    const secondaryAttrKey = fields[1]?.key || 'specification';
    const normalizedVariants = formVariants.map((v) => {
      const cleanAttrs = productEntryAttributes({keyActives:formKeyActives,shelfLife:formShelfLife,notificationNumber:formNotificationNumber,labelReadText,labelReadImage,labelReadName,labelReviewNote},
        useCommonShipping ? {packageWeight:formPackageWeight,packageLength:formPackageLength,packageWidth:formPackageWidth,packageHeight:formPackageHeight} : v as unknown as Record<string, unknown>, useCommonShipping);
      if (attrGroup1Name.trim()) cleanAttrs.attributeGroup1Name = attrGroup1Name.trim();
      if (hasTier2 && attrGroup2Name.trim()) cleanAttrs.attributeGroup2Name = attrGroup2Name.trim();
      if (v.tier1Value?.trim()) {
        cleanAttrs[primaryAttrKey] = v.tier1Value.trim();
      } else if (v.attributes?.[primaryAttrKey]?.trim()) {
        cleanAttrs[primaryAttrKey] = v.attributes[primaryAttrKey].trim();
      } else {
        cleanAttrs[primaryAttrKey] = v.name.trim();
      }
      if (v.tier2Value?.trim()) {
        const secKey = secondaryAttrKey && secondaryAttrKey !== primaryAttrKey ? secondaryAttrKey : 'specification';
        cleanAttrs[secKey] = v.tier2Value.trim();
      }

      const vFloorPrice = Number(v.floorPrice);

      return {
        ...(editingProduct && v.id && !v.id.startsWith('var-') ? { id: v.id } : {}),
        sku: v.sku.trim().toUpperCase() || formSku.trim().toUpperCase(),
        name: v.name.trim(),
        imageUrl: v.imageUrl?.trim() || formImage,
        price: Number(v.price) || effectivePrice,
        floorPrice: vFloorPrice,
        stockQuantity: Number(v.stockQuantity) || 0,
        attributes: { ...normalizeVariantAttributes(v, primaryAttrKey, secondaryAttrKey), ...cleanAttrs },
      };
    });

    let packageData: ReturnType<typeof productPackageInput>;
    try {
      packageData = productPackageInput({
        packageWeight: effectivePackageWeight,
        packageLength: effectivePackageLength,
        packageWidth: effectivePackageWidth,
        packageHeight: effectivePackageHeight,
      }, editingProduct);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Thông số đóng gói không hợp lệ.');
      return;
    }

    {
      const v1 = validateStep1();
      const v2 = validateStep2();
      const v3 = validateStep3();
      const allErrors = [...v1.errors, ...v2.errors, ...v3.errors];

      if (allErrors.length) {
        const stepToFocus = !v1.valid ? 1 : (!v2.valid ? 2 : 3);
        const stepErrors = !v1.valid ? v1.errors : (!v2.valid ? v2.errors : v3.errors);
        setSaveError({step:stepToFocus});
        setModalStep(stepToFocus);
        if (stepToFocus === 2) setConfigurationTab(configurationTabForError(stepErrors[0]));
        return;
      }
    }

    if (!formImage) {
      const message = 'Vui lòng tải lên ảnh chính (ảnh bìa) cho sản phẩm.';
      setSaveError(message);
      return;
    }

    if (!formTitle.trim()) {
      const message = 'Vui lòng nhập tên sản phẩm.';
      setSaveError(message);
      return;
    }

    if (!formCategory) {
      const message = 'Chọn loại sản phẩm để hiện đúng màu, size, dung tích hoặc quy cách phân loại.';
      setSaveError(message); return;
    }

    if (!formSku.trim()) {
      const message = 'Chưa tạo được mã sản phẩm. Vui lòng mở lại biểu mẫu.';
      setSaveError(message);
      return;
    }


    if (effectivePrice <= 0) {
      const message = 'Giá bán lẻ phải lớn hơn 0 ₫.';
      setSaveError(message);
      return;
    }

    if (formVariants.length > 0) {
      const hasInvalidStock = formVariants.some((v) => v.stockQuantity === '' || v.stockQuantity === undefined || v.stockQuantity === null || Number(v.stockQuantity) < 0 || isNaN(Number(v.stockQuantity)));
      if (hasInvalidStock) {
        const message = 'Vui lòng nhập số lượng tồn kho hợp lệ (≥ 0) cho tất cả các phân loại.';
        setSaveError(message);
        return;
      }
    } else if (formStock === '' || Number(formStock) < 0) {
      const message = 'Vui lòng nhập số lượng tồn kho hợp lệ.';
      setSaveError(message);
      return;
    }

    if (formVariants.some((variant) => !variant.name.trim() || !variant.sku.trim() || (!variant.imageUrl?.trim() && !formImage))) {
      const message = 'Mỗi phân loại cần có tên và mã riêng (ảnh phân loại tự kế thừa từ ảnh bìa).';
      setSaveError(message);
      return;
    }
    if (formVariants.some((variant) => variant.name.trim().length > 150 || variant.sku.trim().length > 100)) {
      const message = 'Tên phân loại tối đa 150 ký tự và mã phân loại tối đa 100 ký tự.';
      setSaveError(message); return;
    }
    if (normalizedVariants.some((variant) => !variant.id && !fields.some((field) => variant.attributes[field.key]?.trim()))) {
      const message = 'Mỗi phân loại mới cần ít nhất một thuộc tính phù hợp với danh mục.';
      setModalStep(2); setConfigurationTab('variants');
      setSaveError(message); return;
    }
    const optionKeys = normalizedVariants.map((variant) => fields
      .map((field) => variant.attributes[field.key]?.trim().toLocaleLowerCase('vi-VN') || '').join('|'));
    const filledKeys = optionKeys.filter((key) => key.replace(/\|/g, '').trim());
    if (new Set(filledKeys).size !== filledKeys.length) {
      const message = 'Có phân loại trùng tổ hợp thuộc tính. Hãy nhập màu, size hoặc quy cách khác nhau cho từng phân loại.';
      setModalStep(2); setConfigurationTab('variants');
      setSaveError(message); return;
    }

    const proofLinks = [...formOriginProofLinks, ...formLabelProofLinks].map((url) => url.trim()).filter(Boolean);
    if (proofLinks.some((url) => {
      try { return !['http:', 'https:'].includes(new URL(url).protocol); }
      catch { return true; }
    })) {
      const message = 'Liên kết minh chứng cần là địa chỉ bắt đầu bằng http:// hoặc https://.';
      setSaveError(message); return;
    }

    const effectiveCategory =
      formCategory === 'Danh mục khác (Tự nhập)'
        ? formCustomCategory.trim() || 'Khác'
        : formCategory;

    const combinedDescription = formDescription.trim();

    saveLocked.current = true;
    setSavingProduct(true);
    try {
      const checked=await checkStoreEntryPrices(currentStoreId || editorStore?.id || '',formVariants.map(v=>({floor:Number(v.floorPrice),price:Number(v.price)})));
      if(checked.policy.version!==entryPolicy?.version || JSON.stringify(checked.policy.pricing)!==JSON.stringify(entryPolicy?.pricing)) {
        setEntryPolicy(checked.policy);setPricingPolicy(checked.policy.pricing);
        throw new Error('Chính sách dự toán vừa thay đổi. Xem lại giá trước khi gửi; giá bạn nhập chưa bị thay đổi.');
      }
      const insufficient=checked.rows.findIndex(row=>row.shortage>0);
      if(insufficient>=0){setModalStep(2);setConfigurationTab('variants');throw new Error(`Phân loại ${insufficient+1}: Giá bán tối thiểu ${checked.rows[insufficient].minSafePrice.toLocaleString('vi-VN')} ₫ để đủ giữ sàn sau dự phòng.`);}
      const fingerprint = JSON.stringify([editingProduct?.id, currentStoreId, formTitle.trim(), formSku.trim()]);
      if ((!editingProduct || editingProduct.title !== formTitle.trim()) && confirmedIdentity.current !== fingerprint) {
        try {
          const response: any = await api.get('/products/identity-check', { timeout: 15000, params: { title: formTitle.trim(), storeId: currentStoreId, productId: editingProduct?.id }, headers: { 'x-skip-cache': '1' } });
          const body = response?.data?.data || response?.data || response;
          if (Array.isArray(body?.items) && body.items.length) {
            setIdentityWarning({ items: body.items, fingerprint });
            setSavingProduct(false);
            saveLocked.current = false;
            return;
          }
        } catch (identErr) {
          console.warn('Bỏ qua pre-check do timeout hoặc model local đang khởi động:', identErr);
        }
      }
      if (editingProduct) {
        const productUpdate = await productService.updateProductEditor(editingProduct.id, {
          ...packageData,
          title: formTitle.trim(),
          categoryName: effectiveCategory,
          productGroup: formProductGroup.trim(),
          description: combinedDescription || undefined,
          ingredients: formIngredients.trim() || undefined,
          origin: formOrigin.trim() || undefined,
          labelInfo: formLabelInfo.trim() || undefined,
          originProofLinks: formOriginProofLinks.map((url) => url.trim()).filter(Boolean),
          originProofImages: formOriginProofImages,
          labelProofLinks: formLabelProofLinks.map((url) => url.trim()).filter(Boolean),
          labelProofImages: formLabelProofImages,
          price: effectivePrice,
          floorPrice: Number(formVariants[0]?.floorPrice ?? formFloorPrice),

          isAffiliateEnabled: formAffiliateEnabled,
          // Save the product and every SKU atomically; the server derives total stock.
          variants: normalizedVariants as any,
          sampleEnabled: formSampleEnabled,
          sampleQuota: Number(formSampleQuota),
          imageUrl: formImage,
          subImages: formSubImages.filter(Boolean),
        });
        showToast(productUpdate?.requiresModeration
          ? 'Đã lưu thay đổi. Sản phẩm tạm ẩn và chờ Ban Quản Trị kiểm duyệt lại.'
          : 'Cập nhật sản phẩm & hoa hồng thành công!');
      } else {
        const created = await productService.createProduct({
          ...packageData,
          storeId: currentStoreId,
          sku: formSku.trim().toUpperCase(),
          title: formTitle.trim(),
          categoryName: effectiveCategory,
          productGroup: formProductGroup.trim(),
          description: combinedDescription || undefined,
          ingredients: formIngredients.trim() || undefined,
          origin: formOrigin.trim() || undefined,
          labelInfo: formLabelInfo.trim() || undefined,
          originProofLinks: formOriginProofLinks.map((url) => url.trim()).filter(Boolean),
          originProofImages: formOriginProofImages,
          labelProofLinks: formLabelProofLinks.map((url) => url.trim()).filter(Boolean),
          labelProofImages: formLabelProofImages,
          price: effectivePrice,
          floorPrice: Number(formVariants[0]?.floorPrice ?? formFloorPrice),

          isAffiliateEnabled: formAffiliateEnabled,
          stockQuantity: effectiveStock,
          sampleEnabled: formSampleEnabled,
          sampleQuota: Number(formSampleQuota),
          imageUrl: formImage,
          subImages: formSubImages.filter(Boolean),
          variants: normalizedVariants as any,
        });
        if (!created?.product?.id && !created?.id) throw new Error('Không nhận được mã sản phẩm đã tạo');
        setSearch('');
        setFilterStatus('ALL');
        setCategoryFilter('');
        setStockFilter('ALL');
        setProductPage(1);
        showToast((created.product ?? created).moderationStatus === 'DRAFT'
          ? 'Đã tạo sản phẩm. Sản phẩm đang chờ duyệt.'
          : 'Đã thêm sản phẩm mới vào danh mục gian hàng!');
      }
      if(editorDraftKey)localStorage.removeItem(editorDraftKey);setDraftRevision(v=>v+1);
      setSaveError(null);
      closeProductModal();
      loadProducts();
    } catch (err: any) {
      const message = err?.response?.data?.message || err?.message || 'Lỗi khi lưu sản phẩm.';
      const readableMessage = Array.isArray(message) ? message.join(', ') : String(message);
      setSaveError(readableMessage);
    } finally {
      saveLocked.current = false;
      setSavingProduct(false);
    }
  };





  const displayProducts = products;

  const matchesStatus = (p: any, value: string) => {
    const moderation = p.moderationStatus || 'APPROVED';
    const stock = Number(p.stockQuantity ?? p.stock ?? 0);
    const active = p.isActive !== false && p.status !== 'paused';
    if (value === 'ALL') return true;
    if (['DRAFT', 'REJECTED', 'APPROVED'].includes(value)) return moderation === value;
    if (moderation !== 'APPROVED') return false;
    if (value === 'paused') return !active;
    if (value === 'out_of_stock') return active && stock === 0;
    if (value === 'low_stock') return active && stock > 0 && stock <= 5;
    return value === 'active' && active && stock > 0;
  };
  const statusTabs = [
    ['ALL', 'Tất cả'], ['active', 'Đang bán'], ['DRAFT', 'Chờ duyệt'],
    ['paused', 'Tạm ngừng'], ['REJECTED', 'Bị từ chối'],
  ];
  const categoryOf = (p: Product) => p.productGroup || p.categoryName || storeCategory || 'Chưa phân loại';
  const categories = Array.from(new Set(displayProducts.map(categoryOf))).sort((a,b)=>a.localeCompare(b,'vi'));
  const catalogIcons = [CatalogLayers,CatalogStore,CatalogClock,Pause,CatalogRejected];
  const filtered = displayProducts.filter((p: any) =>
    [p.title || p.name || '', p.sku || ''].some(value => value.toLocaleLowerCase('vi').includes(search.trim().toLocaleLowerCase('vi')))
    && matchesStatus(p, filterStatus)
    && (!shopCatalog || !categoryFilter || categoryOf(p) === categoryFilter)
    && (!shopCatalog || stockFilter === 'ALL' || (stockFilter === 'in' ? Number(p.stockQuantity ?? p.stock ?? 0)>0
      : stockFilter === 'low' ? Number(p.stockQuantity ?? p.stock)>0 && Number(p.stockQuantity ?? p.stock)<=5
      : Number(p.stockQuantity ?? p.stock ?? 0)===0)));
  const currentProductPage = Math.min(productPage, Math.max(1, Math.ceil(filtered.length / 10)));
  const pageProducts = filtered.slice((currentProductPage - 1) * 10, currentProductPage * 10);
  const policyExplanation = entryPolicy && (
            <div className="space-y-3 text-sm leading-relaxed text-[#7D715E]">
              <p className="text-[#1A1612]">Hoa hồng tính trên giá bán trước mã ưu đãi. Khi đặt đơn, hệ thống áp dụng mức theo bậc CTV hoặc mức thỏa thuận đã ký. Hai mức này không cộng dồn.</p>
              <p>{entryPolicy.note}</p>
              <p>{entryPolicy.categoryPolicy
                ? 'Hoa hồng theo bậc bằng hoa hồng cơ bản nhân với hệ số bậc, làm tròn đến một chữ số thập phân và không vượt mức tối đa của ngành.'
                : 'Cửa hàng đang áp dụng chính sách chung. Hoa hồng theo bậc gồm hoa hồng cơ bản và phần cộng theo bậc CTV.'}</p>
              <p>Giá sàn là số tiền cần giữ lại sau các khoản dự phòng, khác với giá vốn và giá niêm yết. Hệ thống chỉ thay giá bán khi bạn chọn áp dụng giá gợi ý.</p>
            </div>
  );
  const policyContent = showEntryPolicy && entryPolicy && <>
        <div className="product-commission-example">
          <ProductHelp label="Hoa hồng cơ bản dự kiến / sản phẩm" title="Cách tính hoa hồng">
            {policyExplanation}
          </ProductHelp>
          <strong>{Math.round(variantPriceRange.min*entryPolicy.actual.baseRate/100).toLocaleString('vi-VN')} ₫{variantPriceRange.isRange?` – ${Math.round(variantPriceRange.max*entryPolicy.actual.baseRate/100).toLocaleString('vi-VN')} ₫`:''}</strong>
          <small>Giá bán {variantPriceRange.min.toLocaleString('vi-VN')} ₫{variantPriceRange.isRange?` – ${variantPriceRange.max.toLocaleString('vi-VN')} ₫`:''} × {entryPolicy.actual.baseRate}%</small>
        </div>
        <dl className="commission-limits">
          <div><dt>Hoa hồng cơ bản</dt><dd>{entryPolicy.actual.baseRate}%</dd></div>
          <div><dt>Shop &amp; Vận hành tự duyệt</dt><dd>{entryPolicy.actual.approvalThreshold}%</dd></div>
          <div><dt>Trần Admin duyệt tối đa</dt><dd>{entryPolicy.actual.maxRate}%</dd></div>
        </dl>
        <table><thead><tr><th>Bậc CTV</th><th>{entryPolicy.categoryPolicy?'Hệ số ngành':'Phần cộng theo bậc'}</th><th>Hoa hồng áp dụng</th></tr></thead><tbody>{(['bronze','silver','gold','diamond'] as const).map((tier,index)=><tr key={tier}><th>{['Đồng','Bạc','Vàng','Kim Cương'][index]}</th><td>{entryPolicy.categoryPolicy?`× ${entryPolicy.categoryPolicy.tierMultipliers[tier]}`:`+ ${Math.round((entryPolicy.actual.tierRates[tier]-entryPolicy.actual.baseRate)*100)/100}%`}</td><td>{entryPolicy.actual.tierRates[tier]}%</td></tr>)}</tbody></table>
  </>;

  return (
    <div className={`product-management product-workspace-v2 ${shopCatalog ? 'shop-catalog' : ''} @container/product-management space-y-4 text-left w-full min-w-0 text-[#1A1612] ${products.length===0&&loadedProductScope===productScope&&!isKol&&!isAdminOrManager?'has-empty-store':''}`}> 
      {toastMsg && !galleryUploadNotice && (
        <div role={toastType === 'error' ? 'alert' : 'status'} className={`product-workspace-toast fixed top-5 right-5 z-[100] p-3.5 bg-white text-[#1A1612] border rounded-xl shadow-xl flex items-center gap-2.5 text-xs font-semibold animate-in fade-in slide-in-from-top-2 ${toastType === 'error' ? 'border-[#FECACA]' : 'border-[#EEDFC6]'}`}>
          {toastType === 'error'
            ? <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0" />
            : <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />}
          <span>{toastMsg}</span>
        </div>
      )}

      {/* 1. Page Header Chuẩn Hóa */}
      {(isKol || isAdminOrManager) ? <PageHeader
        title={isKol ? "Sản phẩm Tiếp thị Liên kết" : "Sản phẩm"}
        icon={<Boxes className="w-5 h-5" />}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadProducts()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#EAE4D7] bg-white text-xs font-semibold text-[#1A1612] hover:bg-[#FBF5EB] hover:border-[#C59B58] transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#B88E4F]" />
              <span>Làm mới</span>
            </button>
            {!isKol && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C59B58] hover:bg-[#B88E4F] text-[#1A1612] text-xs font-bold transition shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Thêm sản phẩm</span>
              </button>
            )}
          </div>
        }
      /> : <h1 className="sr-only">Sản phẩm</h1>}

      {shopCatalog ? <>
        <header className="catalog-head">
          <h1><Package size={22}/>Quản lý sản phẩm</h1>
          <div>
            <button type="button" onPointerEnter={preloadReviews} onFocus={preloadReviews} onClick={openReviewModeration}><CatalogStar size={16}/>Đánh giá</button>
            <button className="product-add-button" type="button" onClick={openCreateModal}><Plus size={16}/>Thêm sản phẩm</button>
          </div>
        </header>
        <div className="catalog-stats" role="group" aria-label="Nhóm trạng thái sản phẩm">
          {statusTabs.map(([value,label],index)=>{
            const Icon=catalogIcons[index];
            return <button type="button" key={value} aria-pressed={filterStatus===value} onClick={()=>setFilterStatus(value)}>
              <span>{label}</span><Icon size={18}/><strong>{displayProducts.filter(p=>matchesStatus(p,value)).length}</strong>
            </button>
          })}
        </div>
      </> : (<Card className="product-toolbar relative z-20 overflow-visible p-3 bg-white border border-[#EAE4D7] rounded-xl shadow-none">
        <div className="product-toolbar-layout grid grid-cols-[minmax(280px,1fr)_minmax(0,1.3fr)] @max-[900px]/product-management:grid-cols-1 items-stretch gap-3 @max-[900px]/product-management:gap-2.5">
          {/* Left: Compact search input & filter controls */}
          <div className="product-filter-controls grid grid-cols-1 min-[480px]:grid-cols-[minmax(0,1fr)_160px] items-stretch min-w-0 gap-2">
            <div className="product-search flex min-w-0 items-center gap-2 bg-white border border-[#EAE4D7] rounded-lg px-3 min-h-11 text-xs text-[#1A1612] w-full focus-within:border-[#C59B58] transition">
              <Search className="w-3.5 h-3.5 text-[#7D715E] shrink-0" />
              <input
                type="text"
                aria-label="Tìm tên hoặc mã sản phẩm"
                placeholder="Tìm tên hoặc mã sản phẩm..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full min-w-0 bg-transparent border-none outline-none text-base sm:text-sm text-[#1A1612] placeholder-[#7D715E]/60"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Xóa tìm kiếm sản phẩm" className="flex size-11 shrink-0 items-center justify-center text-[#7D715E] hover:text-[#1A1612] text-xs font-bold cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>

            <Select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              aria-label="Lọc trạng thái sản phẩm" className="product-status-filter"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="DRAFT">Chờ kiểm duyệt</option>
              <option value="REJECTED">Bị từ chối</option>
              <option value="APPROVED">Đã được duyệt</option>
              <option value="active">Đang bán</option>
              <option value="out_of_stock">Hết hàng</option>
              <option value="low_stock">Tồn thấp (1–5)</option>
              <option value="paused">Tạm dừng</option>
            </Select>

          </div>

          {/* Actions share the search/filter toolbar and equal-sized columns. */}
          <div className="product-toolbar-actions grid grid-flow-col auto-cols-[minmax(0,1fr)] @max-[900px]/product-management:w-full items-stretch min-w-0 gap-2" role="group" aria-label="Thao tác quản lý sản phẩm">
            {!isKol ? (
              <>

                {isAdminOrManager && (
                  <button
                    type="button"
                    onClick={() => navigate('/admin/product-moderation')}
                    className="flex items-center justify-center w-full min-w-0 min-h-10 p-2 border border-[#EEDFC6] rounded-lg bg-[#FBF5EB] hover:bg-[#F3EFE6] hover:border-[#C59B58] text-[#1A1612] text-xs font-semibold leading-[1.4] transition cursor-pointer gap-1.5"
                    title="Mở cổng kiểm duyệt sản phẩm chuyên sâu"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#B88E4F] shrink-0" />
                    <span>Cổng duyệt</span>
                    {pendingApprovalCount > 0 && (
                      <span className="min-w-4.5 h-4.5 px-1.5 rounded-full bg-[#FAF0DD] border border-[#E8D4B0] text-[#B88E4F] text-[10px] font-extrabold inline-flex items-center justify-center shrink-0">
                        {pendingApprovalCount}
                      </span>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={()=>void openAllVideoModeration()}
                  className="flex items-center justify-center w-full min-w-0 min-h-10 p-2 border border-[#EEDFC6] rounded-lg bg-[#FBF5EB] hover:bg-[#F3EFE6] hover:border-[#C59B58] text-[#1A1612] text-xs font-semibold leading-[1.4] transition cursor-pointer gap-1.5"
                  title="Duyệt video nghiệm thu từ CTV"
                >
                  <Video className="w-3.5 h-3.5 text-[#B88E4F] shrink-0" />
                  <span>Video CTV</span>
                  {pendingKolVideoCount > 0 && (
                    <span className="min-w-4.5 h-4.5 px-1 rounded-full bg-[#FAF0DD] border border-[#E8D4B0] text-[#B88E4F] text-[10px] font-extrabold inline-flex items-center justify-center shrink-0">
                      {pendingKolVideoCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onPointerEnter={preloadReviews} onFocus={preloadReviews} onClick={openReviewModeration}
                  className="flex items-center justify-center w-full min-w-0 min-h-10 p-2 border border-[#EEDFC6] rounded-lg bg-[#FBF5EB] hover:bg-[#F3EFE6] hover:border-[#C59B58] text-[#1A1612] text-xs font-semibold leading-[1.4] transition cursor-pointer gap-1.5"
                  title="Duyệt đánh giá từ khách hàng"
                >
                  <MessageSquareText className="w-3.5 h-3.5 text-[#B88E4F] shrink-0" />
                  <span>Đánh giá</span>
                </button>
                {!isAdminOrManager && <button type="button" onClick={openCreateModal} className="product-add-button flex items-center justify-center w-full min-w-0 min-h-10 p-2 border rounded-lg text-[#231D15] text-xs font-semibold gap-1.5"><Plus className="w-3.5 h-3.5 shrink-0"/><span>Thêm sản phẩm</span></button>}
              </>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/collaborator/links')}
                className="flex items-center justify-center w-full min-w-0 min-h-10 p-2 border border-[#C59B58] rounded-lg bg-[#C59B58] hover:bg-[#B88E4F] text-white text-xs font-semibold leading-[1.4] transition cursor-pointer gap-1.5 shadow-2xs"
              >
                <PlusCircle className="w-3.5 h-3.5 text-white shrink-0" />
                <span>Tạo liên kết tiếp thị</span>
              </button>
            )}
          </div>
        </div>
        <div className="product-status-tabs" role="group" aria-label="Nhóm trạng thái sản phẩm">
          {statusTabs.map(([value, label]) => <button key={value} type="button" aria-pressed={filterStatus === value}
            onClick={() => setFilterStatus(value)}><span>{label}</span><span className="product-tab-count">{displayProducts.filter(p => matchesStatus(p, value)).length}</span></button>)}
        </div>
      </Card>)}


      {/* Bulk Action Bar khi chọn nhiều sản phẩm để giảm giá hàng loạt */}
      {selectedIds.length > 0 && !isKol && (
        <div className="product-bulk-selection" role="region" aria-label="Thao tác với sản phẩm đã chọn">
          <div className="product-bulk-summary" role="status" aria-live="polite">
            <span className="product-bulk-count">
              {selectedIds.length}
            </span>
            <span className="font-semibold text-[#1A1612]">
              Sản phẩm đã chọn
            </span>
          </div>
          <div className="product-bulk-actions">
            <button
              type="button"
              onClick={() => {
                const selected = products.filter((p: any) => selectedIds.includes(p.id));
                setBulkDiscountProducts(selected);
              }}
              className="product-bulk-discount"
            >
              <Percent className="w-3.5 h-3.5 text-[#1A1612]" />
              <span>Đề xuất giảm giá</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="product-bulk-clear"
            >
              Bỏ chọn
            </button>
          </div>
        </div>
      )}

      <Card className="product-table-card p-0 min-w-0 shadow-none">
        {shopCatalog && <div className="catalog-tools">
          <h2>Danh sách sản phẩm</h2>
          <div className="product-search flex min-w-0 items-center gap-2 bg-white border border-[#EAE4D7] rounded-lg px-3 min-h-11 text-xs text-[#1A1612] w-full focus-within:border-[#C59B58] transition">
              <Search className="w-3.5 h-3.5 text-[#7D715E] shrink-0" />
              <input
                type="text"
                aria-label="Tìm tên hoặc mã sản phẩm"
                placeholder="Tìm tên hoặc mã sản phẩm..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full min-w-0 bg-transparent border-none outline-none text-base sm:text-sm text-[#1A1612] placeholder-[#7D715E]/60"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Xóa tìm kiếm sản phẩm" className="flex size-11 shrink-0 items-center justify-center text-[#7D715E] hover:text-[#1A1612] text-xs font-bold cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>
          <Select value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)} portal searchable={false} aria-label="Danh mục" options={[{value:'',label:'Danh mục'},...categories.map(label=>({value:label,label}))]}/>
          <Select value={stockFilter} onChange={e=>setStockFilter(e.target.value)} portal searchable={false} aria-label="Tồn kho" options={[{value:'ALL',label:'Tồn kho'},{value:'in',label:'Còn hàng'},{value:'low',label:'Tồn thấp (1–5)'},{value:'out',label:'Hết hàng'}]}/>
        </div>}
        <Table className="product-table">
          <colgroup>
            <col style={{width:'4%'}}/>
            <col style={{width:'28%'}}/>
            <col style={{width:'15%'}}/>
            <col style={{width:'13%'}}/>
            <col style={{width:'9%'}}/>
            <col style={{width:'14%'}}/>
            <col style={{width:'17%'}}/>
          </colgroup>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <input
                  type="checkbox"
                  aria-label="Chọn tất cả sản phẩm trên trang này"
                  checked={pageProducts.length > 0 && pageProducts.every(product => selectedIds.includes(product.id))}
                  ref={element => { if (element) element.indeterminate = pageProducts.some(product => selectedIds.includes(product.id)) && !pageProducts.every(product => selectedIds.includes(product.id)); }}
                  onChange={(e) => handleSelectAll(e.target.checked)}
                  className="rounded border-slate-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
                />
              </TableHead>
              <TableHead className="min-w-[240px]">Sản phẩm</TableHead>
              <TableHead className="whitespace-nowrap min-w-[120px]">Giá bán</TableHead>
              <TableHead className="whitespace-nowrap min-w-[120px]">Hoa hồng cơ bản</TableHead>
              <TableHead className="whitespace-nowrap min-w-[100px]">Tồn kho</TableHead>
              <TableHead className="whitespace-nowrap min-w-[130px]">Trạng thái</TableHead>
              <TableHead className="whitespace-nowrap text-right min-w-[80px]">Thao tác</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pageProducts.map((p: any) => {
              const title = p.title || p.name;
              const sku = p.sku || 'Chưa có mã';
              const price = p.price || 0;
              const rate = Number(p.customCommissionRate ?? currentBaseRate ?? 0);
              const stock = p.stockQuantity ?? p.stock ?? 0;
              const img = getSafeProductImageUrl(p.imageUrl || p.images?.[0] || p.image, title, p.categoryName);
              const status =
                p.status || (p.isActive === false ? 'paused' : stock === 0 ? 'out_of_stock' : 'active');
              const moderationStatus = p.moderationStatus || 'APPROVED';

              return (
                <TableRow key={p.id}>
                  <TableCell data-label="Chọn" className="product-selection">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(p.id)}
                      onChange={(e) => handleSelectOne(p.id, e.target.checked)}
                      className="rounded border-slate-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
                    />
                  </TableCell>
                  <TableCell data-label="Sản phẩm" className="product-identity">
                    <div className="flex min-w-0 items-center gap-3">
                      {img ? (
                        <img
                          src={img}
                          alt={title}
                          className="w-10 h-10 rounded-xl object-cover border border-slate-200 bg-slate-50 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-xl border border-slate-200 bg-slate-50 shrink-0 flex items-center justify-center text-slate-400">
                          <ImagePlus size={17} />
                        </div>
                      )}
                      <div className="min-w-0">
                        <strong title={title} className="text-sm font-semibold text-[#1A1612] block line-clamp-2 break-words">
                          {title}
                        </strong>
                        <span className="product-row-sku text-[11px] text-slate-500 block mt-0.5">
                          Mã SP: {sku}
                        </span>
                        {Array.isArray(p.variants) && p.variants.length > 0 && <span className="block mt-1 text-[11px] text-[#7D715E]">{p.variants.length} phân loại</span>}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell data-label="Giá bán" className="whitespace-nowrap tabular-nums">
                    <div className="font-semibold text-[#1A1612]">
                      {Number(price).toLocaleString('vi-VN')} ₫
                    </div>
                    {p.floorPrice && Number(p.floorPrice) > 0 ? (
                      <div className="text-[10px] text-[#7D715E] space-y-0.5 mt-0.5">
                        <div className="flex items-center gap-1">
                          <span className="text-[#8C6226] font-medium">Giá sàn:</span>
                          <span className="font-mono">{Number(p.floorPrice).toLocaleString('vi-VN')} ₫</span>
                        </div>
                        {(() => {
                          const reserve = Number(entryPolicy?.pricing?.commissionPercent ?? 0) + Number(entryPolicy?.pricing?.voucherPercent ?? 0) + Number(entryPolicy?.pricing?.monthlyBonusPercent ?? 0);
                          const safeMin = reserve > 0 && reserve < 100 ? Math.ceil(Number(p.floorPrice) / (1 - reserve / 100)) : 0;
                          if (!safeMin) return null;
                          const below = Number(price) < safeMin;
                          return (
                            <div className={`flex items-center gap-1 ${below ? 'text-[#B45309] font-semibold' : 'text-[#7D715E]'}`} title={`Tính theo tổng dự phòng trần ngành ${reserve}% (hoa hồng tối đa + mã tối đa + thưởng tháng)`}>
                              <span>An toàn (trần {reserve}%):</span>
                              <span className="font-mono">{safeMin.toLocaleString('vi-VN')} ₫</span>
                            </div>
                          );
                        })()}
                      </div>
                    ) : (
                      <div className="text-[10px] text-[#A79B89] mt-0.5">
                        Chưa có giá sàn
                      </div>
                    )}
                  </TableCell>
                  <TableCell data-label="Hoa hồng cơ bản">
                    <span className="product-base-commission"><strong>{rate}%</strong> <span>{Math.round(Number(price) * rate / 100).toLocaleString('vi-VN')} ₫</span></span>
                  </TableCell>
                  <TableCell data-label="Tồn kho">
                    {(() => {
                      const LOW = 5;
                      if (stock === 0) {
                        return (
                          <span className="inline-flex items-center gap-1 font-bold text-rose-600 text-xs">
                            0 — Hết hàng
                          </span>
                        );
                      }
                      if (stock <= LOW) {
                        return (
                          <span className="inline-flex items-center gap-1 font-bold text-amber-600 text-xs">
                            {stock} <span className="text-[#8C6226]">· Thấp</span>
                          </span>
                        );
                      }
                      return (
                        <span className="font-semibold text-slate-700 text-xs">
                          {stock}
                        </span>
                      );
                    })()}
                  </TableCell>
                  <TableCell data-label="Trạng thái" className="product-status-cell" data-product-status={moderationStatus === 'APPROVED' ? status : moderationStatus}>
                    <div className="flex flex-col items-start gap-1">
                      {moderationStatus === 'DRAFT' && <Badge variant="warning">{shopCatalog && <CatalogClock size={14}/>}Chờ duyệt</Badge>}
                      {moderationStatus === 'REJECTED' && <Badge variant="danger">{shopCatalog && <CatalogRejected size={14}/>}Bị từ chối</Badge>}
                      {moderationStatus === 'APPROVED' && status === 'active' && <Badge variant="amber">{shopCatalog && <CatalogCheck size={14}/>}Đang bán</Badge>}
                      {moderationStatus === 'APPROVED' && status === 'out_of_stock' && <Badge variant="danger">{shopCatalog && <CatalogRejected size={14}/>}Hết hàng</Badge>}
                      {moderationStatus === 'APPROVED' && status === 'paused' && <Badge variant="neutral">{shopCatalog && <Pause size={14}/>}Tạm ngừng</Badge>}
                      {moderationStatus === 'REJECTED' && p.moderationReason && (
                        <span className="max-w-56 text-left text-[10px] leading-relaxed text-rose-700" title={p.moderationReason}>
                          {p.moderationReason}
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell data-label="Thao tác" className="product-row-actions text-right">
                    {isKol ? (
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          variant="amber"
                          size="sm"
                          icon={<Link2 className="w-3.5 h-3.5" />}
                          onClick={() => navigate('/collaborator/links')}
                        >
                          Lấy liên kết
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          icon={<Package className="w-3.5 h-3.5" />}
                          onClick={() => navigate('/collaborator/collaboration?tab=samples')}
                        >
                          Xin mẫu
                        </Button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-end gap-1.5">
                        {/* Nút hành động Kiểm duyệt dành riêng cho Quản trị viên / Vận hành */}
                        {isAdminOrManager && (
                          <>
                            {moderationStatus === 'DRAFT' && (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setModeratingProduct(p);
                                    setModeratingAction('APPROVED');
                                  }}
                                  disabled={moderationSubmitting || isOwnProductSubmission(moderatingProduct, currentUser?.id)}
                                  className="h-8 px-2.5 rounded-lg bg-[#C59B58] hover:bg-[#B88E4F] text-[#231D15] text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer disabled:opacity-50"
                                  title="Phê duyệt mở bán sản phẩm ngay"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Duyệt</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setModeratingProduct(p);
                                    setModeratingAction('REJECTED');
                                    setModerationReason('');
                                  }}
                                  disabled={moderationSubmitting || isOwnProductSubmission(moderatingProduct, currentUser?.id)}
                                  className="h-8 px-2 rounded-lg border border-[#DC2626] text-[#DC2626] hover:bg-[#FEF2F2] text-[11px] font-bold flex items-center gap-1 transition cursor-pointer active:scale-95 disabled:opacity-50"
                                  title="Từ chối duyệt và ghi lý do vi phạm"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>Từ chối</span>
                                </button>
                              </div>
                            )}

                            {moderationStatus === 'APPROVED' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setModeratingProduct(p);
                                  setModeratingAction('REJECTED');
                                  setModerationReason('Phát hiện nội dung vi phạm quy chế hoặc thuộc danh mục hàng cấm');
                                }}
                                className="w-8 h-8 rounded-lg border border-[#EAE4D7] text-[#7D715E] hover:text-[#DC2626] hover:bg-[#FEF2F2] flex items-center justify-center transition cursor-pointer"
                                title="Thu hồi duyệt / Khóa sản phẩm vi phạm"
                              >
                                <Ban className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {moderationStatus === 'REJECTED' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setModeratingProduct(p);
                                  setModeratingAction('APPROVED');
                                }}
                                className="h-8 px-2 rounded-lg border border-[#EEDFC6] text-[#8C6226] hover:bg-[#FBF5EB] text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer"
                                title="Xem xét và duyệt lại sản phẩm này"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>Duyệt lại</span>
                              </button>
                            )}
                          </>
                        )}

                        {shopCatalog && <button type="button" className="catalog-detail" onClick={()=>viewProduct(p)}><CatalogEye size={15}/>Chi tiết</button>}
                        <ProductRowActions catalogStatus={shopCatalog ? (moderationStatus === 'APPROVED' ? status : moderationStatus) : undefined} name={title} onVideo={shopCatalog ? ()=>void openAllVideoModeration(p) : undefined} onEdit={() => openEditModal(p)} onView={() => viewProduct(p)} onPause={() => setDeleteConfirmProduct(p)} />
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}

          </TableBody>
        </Table>
      </Card>
      <div className="product-list-pagination"><ProductPagination page={currentProductPage} total={filtered.length} pageSize={10} onChange={setProductPage} noun="sản phẩm" /></div>
      {products.length === 0 && loadedProductScope === productScope && !isKol && !isAdminOrManager && <div className="product-empty-banner" role="region" aria-label="Thêm sản phẩm vào cửa hàng">
        <div className="product-empty-icon"><PackageOpen size={40} strokeWidth={1.25}/></div>
        <div className="product-empty-copy"><strong>Chưa có sản phẩm</strong><p>Bạn chưa thêm sản phẩm nào. Hãy thêm sản phẩm đầu tiên để bắt đầu quản lý.</p></div>
        <button type="button" onClick={openCreateModal}><Plus size={17}/>Thêm sản phẩm đầu tiên</button>
      </div>}
      {loadedProductScope === productScope && products.length > 0 && !filtered.length && <p className="product-no-results" role="status">Không tìm thấy sản phẩm phù hợp. Thử thay đổi từ khóa hoặc bộ lọc.</p>}

      {costProduct && currentUser?.role === 'SHOP_MANAGER' && <ProductCostDialog
        product={costProduct} id={costProduct.id} title={costProduct.title || costProduct.sku || ''}
        onClose={() => setCostProduct(null)}
        onSaved={() => { setCostProduct(null); showToast('Đã lưu giá vốn sản phẩm.'); }}
      />}
      {previewProduct && (
        <ProductPreviewDialog
          product={previewProduct}
          onCost={shopCatalog ? () => { setPreviewProduct(null); setCostProduct(previewProduct); } : undefined}
          onSuggestKol={shopCatalog ? () => { setPreviewProduct(null); setAiDrawerProduct(previewProduct); } : undefined}
          onClose={() => setPreviewProduct(null)}
          onEdit={() => { const product = previewProduct; setPreviewProduct(null); openEditModal(product); }}
        />
      )}

      <Modal
        isOpen={showModal}
        onClose={closeProductModal}
        title={(
          <span className="product-editor-heading inline-flex items-center gap-3 flex-wrap align-middle">
            <span className="product-editor-heading-main">{editingProduct ? 'Chỉnh sửa sản phẩm' : 'Thêm sản phẩm'}</span>
            <span className="product-editor-heading-step">{modalStep}. {['Thông tin & Ảnh','Phân loại & Giao hàng','Tiếp thị & Gửi duyệt'][modalStep-1]}</span>
          </span>
        )}
        maxWidth="5xl"
        stickyHeader
        overlayClassName="product-editor-overlay"
        className={`product-editor-v2 product-editor-screen-${modalStep === 2 ? configurationTab : modalStep === 1 ? 'information' : 'publish'} transition-none border border-[#EAE4D7] bg-white text-[#1A1612] shadow-[0_24px_80px_rgba(35,29,21,0.18)]`}
        bodyClassName={`${modalStep === 3 || (modalStep === 2 && configurationTab === 'shipping') ? 'product-fixed-layout-body' : '!p-4 !pt-3 sm:!p-5 sm:!pt-3'} [scrollbar-gutter:stable] flex-1 flex flex-col`}
        footer={(
          <div className="product-editor-actions flex flex-wrap items-center justify-between gap-3 w-full">
            <div className="product-editor-draft-actions">
              <button type="button" className="product-save-local-draft" disabled={uploadingImage || savingProduct} onClick={saveLocalProductDraft}>Lưu nháp</button>

            </div>
            <div className="product-editor-navigation flex items-center gap-2">
              {modalStep > 1 && (
                <button
                  type="button"
                  onClick={goToPreviousStep}
                  disabled={uploadingImage || savingProduct}
                  className="product-step-back inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold text-[#574C3D] bg-white border border-[#EAE4D7] hover:bg-[#FAF8F5] hover:border-[#C59B58] transition cursor-pointer shadow-2xs"
                >
                  <ChevronLeft size={14} /> Quay lại
                </button>
              )}
              <button
                type="button"
                disabled={uploadingImage || savingProduct}
                onClick={closeProductModal}
                className="product-step-cancel px-4 py-2.5 rounded-xl text-xs font-bold text-[#7D715E] bg-slate-100 hover:bg-slate-200 transition cursor-pointer"
              >
                Hủy bỏ
              </button>
              {modalStep < 3 ? (
                <button
                  key="product-next-step"
                  type="button"
                  disabled={uploadingImage || savingProduct || (modalStep===1 && (wrongCategory || categoryPreview.checking))}
                  onClick={(event) => { event.preventDefault(); goToNextStep(); }}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-bold product-step-primary text-[#1A1612] transition cursor-pointer shadow-xs"
                >
                  <span>{modalStep===1 && categoryPreview.checking?'Đang kiểm tra…':'Tiếp tục'}</span>
                  <ChevronRight size={14} />
                </button>
              ) : (
                <button
                  key="product-submit-review"
                  type="submit"
                  form="product-editor-form"
                  disabled={uploadingImage || savingProduct}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-bold product-step-primary text-[#1A1612] shadow-xs transition cursor-pointer disabled:opacity-50"
                >
                  {savingProduct ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>Đang lưu sản phẩm...</span>
                    </>
                  ) : uploadingImage ? (
                    <>
                      <UploadCloud size={14} className="animate-spin" />
                      <span>Đang xử lý ảnh...</span>
                    </>
                  ) : (
                    <>
                      <span>{editingProduct ? 'Lưu thay đổi sản phẩm' : 'Gửi duyệt sản phẩm'}</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        )}
      >
        <form id="product-editor-form" noValidate onSubmit={handleSave} className="product-editor-form w-full flex-1 flex flex-col min-h-0">
          {visibleErrors.length>0 && (
            <div id="product-save-error" role="alert">
              <AlertCircle size={16} aria-hidden/>
              <div>
                {visibleErrors.slice(0,2).map((message,index)=><p key={index}>{message}</p>)}
                {visibleErrors.length>2 && <details>
                  <summary>Thêm {visibleErrors.length-2} mục cần sửa</summary>
                  {visibleErrors.slice(2).map((message,index)=><p key={index}>{message}</p>)}
                </details>}
              </div>
              <button type="button" aria-label="Đóng thông báo" onClick={()=>setSaveError(null)}><X size={15}/></button>
            </div>
          )}
          {editingProduct?.moderationStatus === 'REJECTED' && (
            <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800">
              <strong className="block">Sản phẩm chưa được duyệt</strong>
              <span>{editingProduct.moderationReason || 'Hãy chỉnh sửa thông tin sản phẩm theo yêu cầu của Ban Quản Trị.'}</span>
              <span className="mt-1 block font-semibold">Lưu thay đổi sẽ gửi lại sản phẩm vào hàng đợi kiểm duyệt.</span>
            </div>
          )}

          {/* BƯỚC 1: THÔNG TIN CHUNG & HÌNH ẢNH */}
          {modalStep === 1 && (
            <div className="product-information-workspace"><div className="product-entry-tools"><div className="product-entry-start-actions"><button type="button" className="product-entry-from-label" disabled={uploadingImage || savingProduct} onClick={()=>setShowLabelReader(true)}><FileImage size={16}/>Nhập từ ảnh nhãn</button><button type="button" disabled={Boolean(editingProduct)} title={editingProduct ? 'Danh mục dùng khi thêm sản phẩm mới' : undefined} onClick={()=>setShowCatalogue(true)}><FolderTree size={16}/>Chọn từ danh mục nội bộ</button></div><div className="product-entry-utilities">{editorDraft&&<><button type="button" onClick={restoreLocalProductDraft}>Khôi phục nháp</button><button type="button" aria-label="Bỏ bản nháp đã lưu" onClick={()=>{if(editorDraftKey)localStorage.removeItem(editorDraftKey);setDraftRevision(v=>v+1);}}>Bỏ nháp</button></>}<button type="button" onClick={()=>setShowProductHelp(v=>!v)} aria-expanded={showProductHelp}>Hướng dẫn</button></div></div>
            {showProductHelp&&<p className="product-entry-help">Bắt đầu bằng “Nhập từ ảnh nhãn” hoặc chọn sản phẩm nội bộ. Bạn cũng có thể nhập trực tiếp. Các mục đọc được sẽ điền vào bước thông tin, thông số và hồ sơ; giá, tồn kho và đóng gói cần bổ sung riêng. Lưu nháp chỉ lưu trên trình duyệt này, chưa gửi duyệt.</p>}
            <div className="product-editor-overview w-full grid grid-cols-1 lg:grid-cols-12 gap-4 items-start animate-in fade-in duration-150">
              {/* CỘT 1: THÔNG TIN CƠ BẢN (7 cột) */}
              <div id="product-section-basic" className="lg:col-span-7 flex flex-col rounded-2xl border border-[#EAE4D7] bg-white p-4 sm:p-5 shadow-[0_2px_12px_rgba(35,29,21,0.03)]">
                {/* Card Header với Ngành hàng kinh doanh đặt ngay cạnh tiêu đề */}
                <div className="flex items-center justify-between border-b border-[#EAE4D7] pb-2.5 shrink-0 gap-2">
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] shrink-0">
                      <FolderTree className="h-4 w-4 text-[#B88E4F]" />
                    </span>
                    <h4 className="text-xs font-bold text-[#1A1612] uppercase tracking-wide flex items-center shrink-0">
                      Thông tin sản phẩm
                    </h4>
                  </div>
                </div>

                <div className="flex flex-col space-y-3 pt-3.5">
                  <div className="product-category-compact">
                    <LockKeyhole size={15} aria-hidden="true"/>
                    <span>Ngành hàng</span>
                    <strong>{storeCategory || formCategory || activeCategory || 'Chưa cấu hình'}</strong>
                  </div>
                  <div className="product-identity-fields grid grid-cols-1 sm:grid-cols-12 gap-3 shrink-0">
                    <div className="sm:col-span-6">
                      <label className="text-xs font-bold text-[#1A1612] block mb-1">
                        Tên sản phẩm <span className="text-[#DC2626]">*</span>
                      </label>
                      <input
                        type="text"
                        id="product-title-field" value={formTitle}
                        aria-invalid={wrongCategory}
                        aria-describedby={categoryPreview.result?.message?'product-category-warning':undefined}
                        onChange={(e) => {
                          const title = e.target.value;
                          setFormTitle(title);
                          if (!formCategory && !storeCategory) {
                            const suggestedCategory = inferCategoryFromTitle(title);
                            if (suggestedCategory) handleCategoryChange(suggestedCategory);
                          }
                        }}
                        placeholder="Nhập tên sản phẩm"
                        required
                        className="w-full bg-white border border-[#EAE4D7] rounded-xl px-3 py-2 text-xs text-[#1A1612] font-semibold focus:border-[#C59B58] focus:ring-1 focus:ring-[#C59B58]/20 outline-none transition"
                      />
                      <CategoryWarning check={categoryPreview.result}/>
                    </div>

                    <div className="sm:col-span-6">
                      <label htmlFor="product-group" className="text-xs font-bold text-[#1A1612] block mb-1">Nhóm sản phẩm</label>
                      <div className="product-group-picker">
                      <Select id="product-group" searchable={false} placement="bottom" value={customProductGroup ? '__custom__' : formProductGroup} onChange={(event) => {
                        const custom = event.target.value === '__custom__';
                        setCustomProductGroup(custom);
                        setFormProductGroup(custom ? '' : event.target.value);
                      }} className="w-full h-11 rounded-xl border border-[#EAE4D7] bg-white px-3 text-sm text-[#1A1612] outline-none focus:border-[#C59B58]">
                        <option value="">Chọn nhóm sản phẩm</option>
                        {productGroupOptions.map(group => <option key={group} value={group}>{group}</option>)}
                        <option value="__custom__">Nhóm khác — tự nhập</option>
                      </Select>
                      </div>
                      {customProductGroup && <input aria-label="Tên nhóm sản phẩm khác" value={formProductGroup} onChange={event => setFormProductGroup(event.target.value)} maxLength={100} placeholder="Nhập tên nhóm sản phẩm" className="mt-2 w-full rounded-xl border border-[#EAE4D7] bg-white px-3 py-2 text-sm outline-none focus:border-[#C59B58]" />}
                    </div>

                    <div className="sm:col-span-6">
                      <div className="product-identity-label flex items-center justify-between mb-1">
                        <label htmlFor="product-main-sku" className="text-xs font-bold text-[#1A1612]">
                          Mã sản phẩm chính
                        </label>

                      </div>
                      <div className="product-sku-field">
                        <input id="product-main-sku" type="text" disabled value={formSku}
                          className="w-full border border-[#EAE4D7] px-3 py-2 text-xs font-mono font-bold uppercase" />
                        <LockKeyhole size={14} aria-hidden="true"/>
                      </div>
                    </div>


                  </div>

                  {/* Hàng 2: Mô tả chi tiết sản phẩm (chiều cao gọn gàng, không bị tràn hay cuộn) */}
                  <div className="flex flex-col">
                    <div className="flex items-center justify-between mb-1.5 shrink-0">
                      <label className="text-xs font-bold text-[#1A1612] flex items-center">
                        Mô tả sản phẩm <span className="text-[#DC2626]">*</span>
                      </label>
                      <button type="button" className="product-compose-description" disabled={!formTitle.trim()} onClick={()=>setShowDescriptionComposer(true)}>Soạn từ thông tin đã xác nhận</button>
                    </div>
                    <textarea
                      id="product-description-field" value={formDescription}
                      onChange={(e) => setFormDescription(e.target.value)}
                      placeholder="Giới thiệu sản phẩm, công dụng và cách sử dụng theo thông tin đã xác nhận…"
                      className="w-full h-[220px] resize-none rounded-xl border border-[#EAE4D7] bg-[#FAF8F5] p-3 text-xs leading-relaxed text-[#1A1612] outline-none transition focus:border-[#C59B58] focus:bg-white focus:ring-1 focus:ring-[#C59B58]/20"
                    />
                  </div>
                </div>
              </div>

              {/* CỘT 2: HÌNH ẢNH SẢN PHẨM (5 cột) */}
              <div id="product-section-media" className="lg:col-span-5 flex flex-col rounded-2xl border border-[#EAE4D7] bg-white p-4 sm:p-5 shadow-[0_2px_12px_rgba(35,29,21,0.03)]">
                {/* Card Header */}
                <div className="flex items-center justify-between border-b border-[#EAE4D7] pb-2.5 shrink-0">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#EEDFC6] bg-[#FBF5EB]">
                      <Camera className="h-4 w-4 text-[#B88E4F]" />
                    </span>
                    <h4 className="text-xs font-bold text-[#1A1612] uppercase tracking-wide flex items-center">
                      Hình ảnh <span className="product-media-count">{(galleryPreview.main || formImage ? 1 : 0) + [0, 1, 2, 3].filter(index => galleryPreview.subs[index] || formSubImages[index]).length}/5</span>
                    </h4>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      id="bulk-images-input"
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      disabled={uploadingImage}
                      onChange={(event) => { void handleBulkUpload(event.target.files); event.target.value = ''; }}
                    />
                    <button
                      type="button"
                      disabled={uploadingImage}
                      onClick={() => document.getElementById('bulk-images-input')?.click()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-bold border border-[#EEDFC6] hover:border-[#C59B58] bg-[#FBF5EB] text-[#8C6226] hover:bg-white transition cursor-pointer shadow-2xs"
                    >
                      <UploadCloud size={13} />
                      {uploadingSlot === 'bulk' ? 'Đang tải…' : 'Thêm ảnh'}
                    </button>
                  </div>
                </div>

                <div className="flex flex-col space-y-3 pt-3.5">
                  {/* Ảnh chính (Cố định h-[160px] rõ ràng, không bị chèn lên các ảnh phụ) */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5 shrink-0">
                      <label className="text-xs font-bold text-[#1A1612] flex items-center">
                        Ảnh bìa <span className="text-[#DC2626]">*</span>
                      </label>
                    </div>

                    <input
                      id="main-image-input"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      disabled={uploadingImage}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) void handleUploadSingleImage(file, true);
                        event.target.value = '';
                      }}
                    />

                    <div className="product-cover-dropzone relative group w-full rounded-2xl border border-dashed border-[#EEDFC6] bg-[#FAF8F5] overflow-hidden flex flex-col items-center justify-center transition hover:border-[#C59B58]">
                      {(galleryPreview.main || formImage) ? (
                        <>
                          <span className="product-cover-badge">Ảnh bìa</span><img src={galleryPreview.main || formImage} alt="Ảnh bìa chính" className="w-full h-full object-contain p-2 bg-white" />
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => document.getElementById('main-image-input')?.click()}
                              disabled={uploadingImage}
                              className="px-3 py-1.5 rounded-xl bg-white text-xs font-bold text-[#1A1612] hover:bg-[#FAF8F5] shadow transition cursor-pointer"
                            >
                              <RefreshCw size={17} /><span className="sr-only">Đổi ảnh bìa</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => { setFormImage(''); setGalleryFeedback(null); }}
                              className="p-2 rounded-xl bg-rose-600 text-white hover:bg-rose-700 shadow transition cursor-pointer"
                              title="Xóa ảnh chính"
                              disabled={uploadingImage}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={uploadingImage}
                          onClick={() => document.getElementById('main-image-input')?.click()}
                          className="w-full h-full flex flex-col items-center justify-center gap-2 text-[#7D715E] hover:text-[#B88E4F] cursor-pointer p-4"
                        >
                          <div className="w-11 h-11 rounded-2xl bg-white border border-[#EEDFC6] flex items-center justify-center shadow-2xs">
                            <ImagePlus size={22} className="text-[#B88E4F]" />
                          </div>
                          <div className="text-center">
                            <span className="text-xs font-bold text-[#1A1612] block">
                              {uploadingSlot === 'main' ? 'Đang tải lên…' : 'Chọn ảnh bìa'}
                            </span>
                          </div>
                        </button>
                      )}
                    </div>
                    <p className="product-gallery-feedback mt-2 text-xs text-[#7D715E] text-center" role={galleryFeedback?.error ? 'alert' : 'status'} data-error={galleryFeedback?.error || undefined}>
                      {galleryUploadNotice ? <><Loader2 size={13} className="animate-spin" aria-hidden="true"/><span>{galleryUploadNotice}</span></> : galleryFeedback?.message || 'JPG, PNG, WEBP · Tối đa 5 MB/ảnh'}
                    </p>
                  </div>

                  {/* Thư viện 4 ảnh phụ dạng 4 Slot Grid - Tách biệt rõ ràng phía dưới */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5 shrink-0">
                      <label className="text-xs font-bold text-[#1A1612] flex items-center">
                        Ảnh bổ sung · {[0, 1, 2, 3].filter(index => galleryPreview.subs[index] || formSubImages[index]).length}/4
                      </label>
                    </div>

                    <input
                      id="sub-image-new-input"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      disabled={uploadingImage}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) void handleUploadSingleImage(file, false);
                        event.target.value = '';
                      }}
                    />

                    <div className="product-gallery-thumbnails grid grid-cols-5 gap-2">
                      {(galleryPreview.main || formImage)&&<button type="button" className="product-current-cover" title="Ảnh bìa hiện tại — bấm để thay ảnh" disabled={uploadingImage} onClick={()=>document.getElementById('main-image-input')?.click()}><img src={galleryPreview.main||formImage} alt="Ảnh bìa hiện tại"/></button>}
                      {[0, 1, 2, 3].filter(index=>galleryPreview.subs[index]||formSubImages[index]).map((slotIdx) => {
                        const subUrl = galleryPreview.subs[slotIdx] || formSubImages[slotIdx];
                        return (
                          <div
                            key={slotIdx}
                            className="product-extra-image relative group h-[64px] rounded-xl border border-[#EAE4D7] bg-[#FAF8F5] overflow-hidden flex flex-col items-center justify-center transition hover:border-[#C59B58]"
                          >
                            {subUrl ? (
                              <>
                                <img src={subUrl} alt={`Ảnh phụ ${slotIdx + 1}`} className="w-full h-full object-cover" />
                                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-1.5">
                                  <button
                                    type="button"
                                    title="Đặt làm ảnh chính"
                                    disabled={uploadingImage}
                                    onClick={() => handleSetAsMain(slotIdx)}
                                    className="p-1 rounded-lg bg-white text-[#B88E4F] hover:bg-[#FBF5EB] cursor-pointer"
                                  >
                                    <Star size={12} />
                                  </button>
                                  <button
                                    type="button"
                                    title="Xóa ảnh"
                                    disabled={uploadingImage}
                                    onClick={() => handleRemoveSubImage(slotIdx)}
                                    className="p-1 rounded-lg bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </div>
                              </>
                            ) : (
                              <button
                                type="button"
                                disabled={uploadingImage}
                                onClick={() => {
                                  const input = document.getElementById('bulk-images-input') as HTMLInputElement;
                                  if (input) input.click();
                                }}
                                className="w-full h-full flex flex-col items-center justify-center gap-1 text-[#7D715E] hover:text-[#B88E4F] transition cursor-pointer"
                              >
                                <Plus size={15} className="text-[#A79B89]" />
                                <span className="text-[9.5px] font-semibold">Thêm ảnh</span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div></div>
          )}

          {/* BƯỚC 2: PHÂN LOẠI, THÔNG SỐ & VẬN CHUYỂN GHN */}
          {modalStep === 2 && (
            <div className="product-variant-step w-full space-y-5 animate-in fade-in duration-150">
              <div className="product-configuration-tabs" role="tablist" aria-label="Cấu hình phân loại và giao hàng">
                <button id="product-variants-tab" type="button" role="tab" aria-selected={configurationTab === 'variants'} aria-controls="product-variants-panel" onClick={() => { setConfigurationTab('variants'); if (typeof saveError === 'string') setSaveError(null); }}><Layers size={16} />Phân loại & giá bán</button>
                <button id="product-specs-tab" type="button" role="tab" aria-selected={configurationTab === 'specs'} aria-controls="product-specs-panel" onClick={() => { setConfigurationTab('specs'); if (typeof saveError === 'string') setSaveError(null); }}><FileText size={16} />Thông số sản phẩm</button>
                <button id="product-shipping-tab" type="button" role="tab" aria-selected={configurationTab === 'shipping'} aria-controls="product-shipping-panel" onClick={() => { setConfigurationTab('shipping'); if (typeof saveError === 'string') setSaveError(null); }}><Truck size={16} />Đóng gói & vận chuyển</button>
              </div>
              {/* KHỐI 2.1: THIẾT LẬP BIẾN THỂ & GIÁ BÁN BẢO VỆ */}
              <div id="product-variants-panel" role="tabpanel" aria-labelledby="product-variants-tab" hidden={configurationTab !== 'variants'} className="product-config-card rounded-2xl border border-[#EAE4D7] bg-white p-4.5 sm:p-5 shadow-[0_2px_12px_rgba(35,29,21,0.03)] space-y-4">
                <h5 className="product-setup-heading">Thiết lập phân loại</h5>

                {/* TẦNG 1: THIẾT LẬP NHÓM PHÂN LOẠI 2 CẤP (ATTRIBUTE GROUPS BUILDER) */}
                <div className="product-attribute-builder rounded-xl border border-[#EAE4D7] bg-[#FAF8F5]/90 p-3.5 space-y-3.5">
                  {/* NHÓM PHÂN LOẠI 1 */}
                  <div className="product-attribute-group space-y-2">
                    <div className="product-attribute-group-header flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="product-group-label">Nhóm 1</span>
                        <AttributeNamePicker group={1} options={attributeSelectOptions(hasTier2 ? attrGroup2Name : '')} name={attrGroup1Name} onChange={setAttrGroup1Name} />
                      </div>

                      {/* Gợi ý nhóm 1 theo ngành hàng */}
                      {group1Suggestions.length > 0 && (
                        <div className="product-attribute-suggestions">
                          <span>Gợi ý nhanh:</span>
                          <div className="flex flex-wrap items-center gap-1.5">
                          {group1Suggestions.map((preset) => {
                            const isAdded = attrGroup1Values.includes(preset);
                            return (
                              <button
                                key={preset}
                                type="button"
                                disabled={isAdded}
                                onClick={() => handleAddGroup1Value(preset)}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                                  isAdded
                                    ? 'bg-[#EAE4D7]/50 text-[#A79B89] cursor-not-allowed border border-transparent'
                                    : 'bg-white border border-[#EEDFC6] text-[#574C3D] hover:bg-[#FBF5EB] hover:text-[#B88E4F] hover:border-[#C59B58]'
                                }`}
                                title={isAdded ? 'Đã thêm' : `Thêm "${preset}" vào Nhóm 1`}
                              >
                                <Plus size={10} />
                                <span>{preset}</span>
                              </button>
                            );
                          })}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Danh sách Tags giá trị Nhóm 1 */}
                    <div className="product-attribute-values flex flex-wrap items-center gap-1.5 p-2 rounded-lg border border-[#EAE4D7] bg-white min-h-[42px]">
                      {attrGroup1Values.map((val) => (
                        <span
                          key={val}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-[#FBF5EB] border border-[#EEDFC6] text-[#8C6226]"
                        >
                          <span>{val}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveGroup1Value(val)}
                            className="p-0.5 text-[#8C6226] hover:text-rose-600 rounded transition cursor-pointer"
                            title={`Xóa "${val}"`}
                          >
                            <X size={12} />
                          </button>
                        </span>
                      ))}

                      <div className="product-attribute-entry">
                        <input
                          type="text"
                          value={attrGroup1Input}
                          aria-label="Nhập giá trị phân loại thứ nhất"
                          onChange={(e) => setAttrGroup1Input(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddGroup1Value(attrGroup1Input);
                            }
                          }}
                          placeholder={group1Suggestions[0] ? `Nhập phiên bản, ví dụ: ${group1Suggestions[0]}` : 'Nhập tên phiên bản'}
                          className="h-7 w-48 text-xs text-[#1A1612] placeholder-[#A79B89] px-2 outline-none bg-transparent"
                        />
                          <button
                            type="button"
                            disabled={!attrGroup1Input.trim() || !attrGroup1Name.trim()}
                            onClick={() => handleAddGroup1Value(attrGroup1Input)}
                            className="product-add-value"
                          >
                            <Plus size={14} />Thêm
                          </button>
                      </div>
                    </div>
                  </div>

                  {/* NHÓM PHÂN LOẠI 2 (KHI BẬT) HOẶC NÚT THÊM NHÓM 2 */}
                  {hasTier2 ? (
                    <div className="product-attribute-group product-attribute-group-secondary space-y-2 pt-2 border-t border-[#EAE4D7]/80">
                      <div className="product-attribute-group-header flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="product-group-label">Nhóm 2<button type="button" className="product-remove-group-icon" onClick={handleDisableTier2} aria-label="Xóa nhóm phân loại 2" title="Xóa nhóm 2"><Trash2 size={12}/></button></span>
                          <AttributeNamePicker group={2} options={attributeSelectOptions(attrGroup1Name)} name={attrGroup2Name} onChange={setAttrGroup2Name} />

                        </div>

                        {/* Gợi ý nhóm 2 theo ngành hàng */}
                        {group2Suggestions.length > 0 && (
                          <div className="product-attribute-suggestions">
                            <span>Gợi ý nhanh:</span>
                            <div className="flex flex-wrap items-center gap-1.5">
                            {group2Suggestions.map((preset) => {
                              const isAdded = attrGroup2Values.includes(preset);
                              return (
                                <button
                                  key={preset}
                                  type="button"
                                  disabled={isAdded}
                                  onClick={() => handleAddGroup2Value(preset)}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                                    isAdded
                                      ? 'bg-[#EAE4D7]/50 text-[#A79B89] cursor-not-allowed border border-transparent'
                                      : 'bg-white border border-[#EEDFC6] text-[#574C3D] hover:bg-[#FBF5EB] hover:text-[#B88E4F] hover:border-[#C59B58]'
                                  }`}
                                  title={isAdded ? 'Đã thêm' : `Thêm "${preset}" vào Nhóm 2`}
                                >
                                  <Plus size={10} />
                                  <span>{preset}</span>
                                </button>
                              );
                            })}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Danh sách Tags giá trị Nhóm 2 */}
                      <div className="product-attribute-values flex flex-wrap items-center gap-1.5 p-2 rounded-lg border border-[#EAE4D7] bg-white min-h-[42px]">
                        {attrGroup2Values.map((val) => (
                          <span
                            key={val}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-[#FBF5EB] border border-[#EEDFC6] text-[#8C6226]"
                          >
                            <span>{val}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveGroup2Value(val)}
                              className="p-0.5 text-[#8C6226] hover:text-rose-600 rounded transition cursor-pointer"
                              title={`Xóa "${val}"`}
                            >
                              <X size={12} />
                            </button>
                          </span>
                        ))}

                        <div className="product-attribute-entry">
                          <input
                            type="text"
                            value={attrGroup2Input}
                            aria-label="Nhập giá trị phân loại thứ hai"
                            onChange={(e) => setAttrGroup2Input(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddGroup2Value(attrGroup2Input);
                              }
                            }}
                            placeholder={group2Suggestions[0] ? `Nhập phiên bản, ví dụ: ${group2Suggestions[0]}` : 'Nhập tên phiên bản'}
                            className="h-7 w-48 text-xs text-[#1A1612] placeholder-[#A79B89] px-2 outline-none bg-transparent"
                          />
                            <button
                              type="button"
                              disabled={!attrGroup2Input.trim() || !attrGroup2Name.trim()}
                              onClick={() => handleAddGroup2Value(attrGroup2Input)}
                              className="product-add-value"
                            >
                              <Plus size={14} />Thêm
                            </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="product-attribute-footer pt-1">
                      <button
                        type="button"
                        onClick={handleEnableTier2}
                        className="product-add-attribute inline-flex items-center gap-1.5"
                      >
                        <Plus size={13} className="text-[#C59B58]" />
                        <span>Thêm nhóm phân loại<small className="product-second-group-help">Ví dụ: Mùi hương, màu sắc, phiên bản,… (tùy chọn)</small></span>
                      </button>
                    </div>
                  )}
                </div>

                {/* TẦNG 2: THANH ÁP DỤNG HÀNG LOẠT (BATCH FILL BAR) */}
                <details open className="product-batch-tools">
                  <summary className="product-batch-heading"><SlidersHorizontal size={15} /><span title="Giá bán: giá trước mã ưu đãi. Giá sàn: số tiền doanh nghiệp cần giữ sau mã ưu đãi và hoa hồng; không phải giá vốn.">Áp dụng giá & tồn kho cho tất cả phân loại</span>
                    <span className="product-pricing-policy-note" title="Bấm biểu tượng máy tính/cảnh báo ở ô giá bán để xem cách tính và dùng giá gợi ý.">
                      {pricingPolicy ? `Hoa hồng tối đa ${pricingPolicy.commissionPercent}% · Mã ưu đãi tối đa ${pricingPolicy.voucherPercent}% · Ngân sách thưởng tháng ${pricingPolicy.monthlyBonusPercent ?? 0}%` : <>{pricingPolicyError ? 'Chưa tải được chính sách giá.' : 'Đang tải…'} <button type="button" onClick={event => { event.preventDefault(); event.stopPropagation(); void loadPricingPolicy(); }}>Thử lại</button></>}
                    </span></summary>

                  <div className="product-batch-grid">
                    <label className="product-batch-field"><span>Giá sàn</span><VndPriceInput
                      
                      
                      value={batchFloorPrice}
                      aria-label="Giá sàn áp dụng hàng loạt"
                      onValueChange={setBatchFloorPrice}
                      placeholder="Giá sàn (₫)..."
                      className="h-8 w-28 rounded-lg border border-[#EEDFC6] bg-white px-2.5 text-xs font-bold tabular-nums text-[#8C6226] outline-none focus:border-[#C59B58] transition"
                      title="Nhập giá sàn tối thiểu bảo vệ để áp dụng cho mọi phân loại"
                    /></label>
                    <label className="product-batch-field"><span>Giá bán</span><VndPriceInput
                      
                      
                      value={batchPrice}
                      aria-label="Giá bán áp dụng hàng loạt"
                      onValueChange={setBatchPrice}
                      placeholder="Giá bán..."
                      className="h-8 w-28 rounded-lg border border-[#EAE4D7] bg-white px-2.5 text-xs font-bold tabular-nums text-[#1A1612] outline-none focus:border-[#C59B58] transition"
                      title="Nhập giá bán trước mã ưu đãi để áp dụng cho mọi phân loại"
                    /></label>
                    <label className="product-batch-field"><span>Tồn kho</span><input
                      type="number"
                      min={0}
                      value={batchStock}
                      aria-label="Tồn kho áp dụng hàng loạt"
                      onChange={(e) => setBatchStock(e.target.value)}
                      placeholder="Tồn kho..."
                      className="h-8 w-20 rounded-lg border border-[#EAE4D7] bg-white px-2.5 text-xs font-bold tabular-nums text-[#1A1612] outline-none focus:border-[#C59B58] transition"
                      title="Nhập tồn kho mở bán để áp dụng cho mọi phân loại"
                    /></label>
                    <button
                      type="button"
                      onClick={applyBatchValues}
                      className="product-batch-apply inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold transition cursor-pointer"
                    >
                      <SlidersHorizontal size={13} />
                      <span>Áp dụng</span>
                    </button>

                  </div>
                </details>

                    <details className="product-safe-price-tools">
                      <summary className="product-safe-price-label">Gợi ý giá an toàn <InfoTooltip title="Các mức gợi ý giá" text={`Nhập giá sàn trước khi chọn. ${pricingPolicy ? `Hoa hồng tối đa ${pricingPolicy.commissionPercent}%, Mã ưu đãi tối đa ${pricingPolicy.voucherPercent}% và Ngân sách thưởng tháng ${pricingPolicy.monthlyBonusPercent ?? 0}% đều tính trên giá bán trước mã ưu đãi.` : 'Chưa tải được chính sách giá.'} Chỉ thay giá khi bạn bấm áp dụng.`} /></summary>
                      <div className="flex items-center gap-1">
                      {[0, 0.2, 0.3].map((reserve) => (
                        <button
                          key={reserve}
                          type="button"
                          onClick={() => applySuggestedPrices(reserve)}
                          className="h-8 px-2 rounded-lg border border-[#C59B58]/50 bg-white hover:bg-[#FBF5EB] text-[11px] font-bold text-[#8C6226] transition cursor-pointer tabular-nums"
                        >
                          {reserve === 0 ? 'Cơ bản' : `Dự phòng ${Math.round(reserve * 100)}%`}
                        </button>
                      ))}
                      </div>
                    </details>
                {entryPolicy&&<section className="product-entry-industry"><span>{entryPolicy.categoryName} · {entryPolicy.mode==='CATEGORY_RESERVE'?'Chính sách ngành áp dụng':entryPolicy.mode==='INDUSTRY_DEFAULT'?'Dự phòng mặc định theo ngành':'Dự phòng chung'} · Dự phòng {Number((entryPolicy.pricing.voucherPercent+entryPolicy.pricing.commissionPercent+entryPolicy.pricing.monthlyBonusPercent).toFixed(2)).toLocaleString('vi-VN')}%</span><button type="button" onClick={()=>setShowEntryPolicy(true)}>Xem khung & cách tính</button></section>}

                {/* TẦNG 3: MA TRẬN BIẾN THỂ DẠNG BẢNG (ENTERPRISE 2-TIER VARIANT TABLE) */}
                <div className="product-variant-table overflow-x-auto rounded-xl border border-[#EAE4D7] bg-white">
                  <table className={`w-full text-left text-xs border-collapse ${hasTier2 && attrGroup2Values.length > 0 ? 'product-variant-table-two-groups' : ''}`}>
                    <colgroup>
                      {Array.from({ length: hasTier2 && attrGroup2Values.length > 0 ? 6 : 5 }, (_, column) => <col key={column} />)}
                      <col className="product-variant-actions-column" />
                    </colgroup>
                    <thead className="bg-[#FAF8F5] text-[11px] font-bold text-[#574C3D] border-b border-[#EAE4D7]">
                      <tr>
                        {hasTier2 && attrGroup2Values.length > 0 ? (
                          <>
                            <th className="py-2.5 px-2.5 min-w-[120px]">{attrGroup1Name || 'Nhóm 1'}</th>
                            <th className="py-2.5 px-2.5 min-w-[120px]">{attrGroup2Name || 'Nhóm 2'}</th>
                          </>
                        ) : (
                          <th className="py-2.5 px-2.5 min-w-[150px]">Phân loại</th>
                        )}
                        <th className="py-2.5 px-2.5 min-w-[110px]">Mã hàng</th>
                        <th className="py-2.5 px-2.5 min-w-[115px]">
                          <span className="inline-flex items-center gap-1">
                            Giá sàn (₫)
                          </span>
                        </th>
                        <th className="py-2.5 px-2.5 min-w-[115px]">
                          <span className="inline-flex items-center gap-1">
                            Giá bán (₫)
                          </span>
                        </th>
                        <th className="py-2.5 px-2.5 w-20">Tồn kho</th>
                        <th className="py-2.5 px-2 text-center w-16">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EAE4D7]">
                      {formVariants.map((variant, index) => {
                        const isPrimary = index === 0;
                        const floorNum = Number(variant.floorPrice || 0);
                        const priceNum = Number(variant.price || 0);
                        const minSafePrice = floorNum > 0 && pricingPolicy ? calculateMinSafePrice(floorNum, pricingPolicy.voucherPercent / 100, (pricingPolicy.commissionPercent + (pricingPolicy.monthlyBonusPercent || 0)) / 100) : 0;
                        const isBelowHardFloor = floorNum > 0 && priceNum > 0 && priceNum < floorNum;
                        const isBelowSafeMargin = minSafePrice > 0 && priceNum >= floorNum && priceNum < minSafePrice;

                        return (
                          <Fragment key={variant.id || `variant-${index}`}>
                            <tr className={`hover:bg-[#FBF5EB]/30 transition ${isPrimary ? 'bg-[#FAF8F5]/40' : ''}`}>
                              {/* 2. Cột tên phân loại (1 cấp hoặc 2 cấp) */}
                              {hasTier2 && attrGroup2Values.length > 0 ? (
                                <>
                                  <td className="py-2 px-2.5 align-middle">
                                    <input
                                      type="text"
                                      value={variant.tier1Value || variant.name.split(',')[0]?.trim() || ''}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setFormVariants((curr) =>
                                          curr.map((v, i) => {
                                            if (i !== index) return v;
                                            const t2 = v.tier2Value || (v.name.includes(',') ? v.name.split(',')[1]?.trim() : '') || '';
                                            return {
                                              ...v,
                                              tier1Value: val,
                                              name: t2 ? `${val}, ${t2}` : val,
                                            };
                                          })
                                        );
                                      }}
                                      placeholder={attrGroup1Name || 'Giá trị 1'}
                                      className="h-8.5 w-full rounded-lg border border-[#EAE4D7] bg-white px-2.5 text-xs font-medium text-[#1A1612] outline-none focus:border-[#C59B58] focus:ring-1 focus:ring-[#C59B58]/20 transition"
                                    />
                                  </td>
                                  <td className="py-2 px-2.5 align-middle">
                                    <input
                                      type="text"
                                      value={variant.tier2Value || (variant.name.includes(',') ? variant.name.split(',')[1]?.trim() : '') || ''}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setFormVariants((curr) =>
                                          curr.map((v, i) => {
                                            if (i !== index) return v;
                                            const t1 = v.tier1Value || variant.name.split(',')[0]?.trim() || '';
                                            return {
                                              ...v,
                                              tier2Value: val,
                                              name: t1 ? `${t1}, ${val}` : val,
                                            };
                                          })
                                        );
                                      }}
                                      placeholder={attrGroup2Name || 'Giá trị 2'}
                                      className="h-8.5 w-full rounded-lg border border-[#EAE4D7] bg-white px-2.5 text-xs font-medium text-[#1A1612] outline-none focus:border-[#C59B58] focus:ring-1 focus:ring-[#C59B58]/20 transition"
                                    />
                                  </td>
                                </>
                              ) : (
                                <td className="py-2 px-2.5 align-middle">
                                  <input
                                    type="text"
                                    data-variant-field={"name-"+(index+1)} value={variant.name}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setFormVariants((curr) => curr.map((v, i) => (i === index ? { ...v, name: val, tier1Value: val } : v)));
                                    }}
                                    placeholder={index === 0 ? 'VD: Bản Tiêu chuẩn, 50ml, Size M...' : 'VD: 100ml, Hũ 30g...'}
                                    className="h-8.5 w-full rounded-lg border border-[#EAE4D7] bg-white px-2.5 text-xs font-medium text-[#1A1612] outline-none focus:border-[#C59B58] focus:ring-1 focus:ring-[#C59B58]/20 transition"
                                  />
                                </td>
                              )}

                              {/* 3. Mã SKU */}
                              <td className="py-2 px-2.5 align-middle">
                                <input
                                  type="text"
                                  data-variant-field={"sku-"+(index+1)} value={variant.sku}
                                  onChange={(e) => {
                                    const val = e.target.value.toUpperCase();
                                    setFormVariants((curr) => curr.map((v, i) => (i === index ? { ...v, sku: val } : v)));
                                  }}
                                  placeholder="SKU-01"
                                  className="h-8.5 w-full rounded-lg border border-[#EAE4D7] bg-white px-2 text-xs font-mono font-bold text-[#1A1612] outline-none focus:border-[#C59B58] focus:ring-1 focus:ring-[#C59B58]/20 transition"
                                />
                              </td>

                              {/* 4. Giá sàn (₫) */}
                              <td className="py-2 px-2.5 align-middle">
                                <VndPriceInput
                                  
                                  
                                  data-variant-field={"floor-"+(index+1)} value={variant.floorPrice === 0 ? '' : (variant.floorPrice ?? '')}
                                  onValueChange={(digits) => {
                                    const val = digits === '' ? '' : Number(digits);
                                    setFormVariants((curr) => curr.map((v, i) => (i === index ? { ...v, floorPrice: val as number } : v)));
                                  }}
                                  aria-label={`Giá sàn phân loại ${index + 1}`}
                                  placeholder="100.000"
                                  className="h-8.5 w-full rounded-lg border border-[#EEDFC6] bg-[#FAF8F5] px-2 text-xs font-bold tabular-nums text-[#8C6226] outline-none focus:border-[#C59B58] focus:ring-1 focus:ring-[#C59B58]/20 transition"
                                  title="Giá sàn tối thiểu bảo vệ biên lợi nhuận của cửa hàng (bắt buộc > 0 và <= Giá bán)"
                                />
                              </td>

                              {/* 6. Giá niêm yết (₫) */}
                              <td className="py-2 px-2.5 align-middle">
                                <VndPriceInput
                                  
                                  
                                  data-variant-field={"price-"+(index+1)} value={variant.price === 0 ? '' : (variant.price ?? '')}
                                  onValueChange={(digits) => {
                                    const val = digits === '' ? '' : Number(digits);
                                    setFormVariants((curr) => curr.map((v, i) => (i === index ? { ...v, price: val as number } : v)));
                                  }}
                                  aria-label={`Giá bán phân loại ${index + 1}`}
                                  aria-invalid={isBelowHardFloor || undefined}
                                  aria-describedby={isBelowHardFloor ? `variant-price-error-${index}` : undefined}
                                  placeholder="200.000"
                                  className={`h-8.5 w-full rounded-lg border px-2 text-xs font-bold tabular-nums outline-none transition focus:border-[#C59B58] focus:ring-1 focus:ring-[#C59B58]/20 ${
                                    isBelowHardFloor
                                      ? 'border-rose-400 bg-rose-50 text-rose-700 ring-1 ring-rose-300'
                                      : isBelowSafeMargin
                                      ? 'border-[#D97706] bg-[#FEF3C7]/45 text-[#92400E]'
                                      : 'border-[#EAE4D7] bg-white text-[#1A1612]'
                                  }`}
                                  title={
                                    isBelowHardFloor
                                      ? 'Giá bán không được thấp hơn giá sàn!'
                                      : isBelowSafeMargin
                                      ? `Cảnh báo dự phòng trần ngành: Giá thấp hơn ngưỡng gợi ý (${minSafePrice.toLocaleString('vi-VN')} ₫). Bấm biểu tượng để xem số tiền còn lại và mức thiếu sàn.`
                                      : 'Giá bán trước mã ưu đãi'
                                  }
                                />
                                {isBelowHardFloor && <span id={`variant-price-error-${index}`} className="product-floor-error" role="alert">Giá bán phải ≥ giá sàn</span>}
                                <ProductPriceEstimate price={priceNum} floor={floorNum} policy={pricingPolicy} name={variant.name || `Phân loại ${index + 1}`}
                                  onUse={price => setFormVariants(current => current.map((item, i) => i === index ? { ...item, price } : item))}/>

                              </td>

                              {/* 7. Tồn kho */}
                              <td className="py-2 px-2.5 align-middle">
                                <input
                                  type="number"
                                  min={0}
                                  data-variant-field={"stock-"+(index+1)} value={variant.stockQuantity ?? ''}
                                  onChange={(e) => {
                                    const val = e.target.value === '' ? '' : Math.max(0, Number(e.target.value));
                                    setFormVariants((curr) => curr.map((v, i) => (i === index ? { ...v, stockQuantity: val as number } : v)));
                                  }}
                                  placeholder="Nhập tồn kho"
                                  className="h-8.5 w-full rounded-lg border border-[#EAE4D7] bg-white px-2 text-xs font-bold tabular-nums text-[#1A1612] outline-none focus:border-[#C59B58] focus:ring-1 focus:ring-[#C59B58]/20 transition"
                                />
                              </td>

                              {/* 8. Thao tác */}
                              <td className="py-2 px-2 text-center align-middle">
                                <button type="button" className="product-variant-delete" disabled={uploadingImage || formVariants.length <= 1}
                                  aria-label={`Xóa phân loại ${variant.name || index + 1}`} title={formVariants.length <= 1 ? 'Sản phẩm cần ít nhất một phân loại' : 'Xóa phân loại'}
                                  onClick={() => removeVariant(index)}><Trash2 size={16}/></button>
                              </td>
                            </tr>

                            {/* Sub-row khi đóng gói riêng theo từng SKU (!useCommonShipping) */}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="product-variant-add-footer">                  <button
                    type="button"
                    onClick={addVariant}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#C59B58] hover:bg-[#B88E4F] text-white text-xs font-bold shadow-xs transition cursor-pointer"
                  >
                    <Plus size={14} />
                    <span>Thêm phân loại</span>
                  </button></div>
              </div>

              {/* Product specifications follow the same two-column reference layout. */}
              <div id="product-specs-panel" role="tabpanel" aria-labelledby="product-specs-tab" hidden={configurationTab !== 'specs'} className="product-config-card product-spec-panel">
                <div className="product-spec-layout">
                  <section className="product-spec-main">
                    <header className="product-spec-card-heading">
                      <SlidersHorizontal aria-hidden size={18} color="#B88E4F"/>
                      <h4>Thông số sản phẩm</h4>
                      <InfoTooltip infoIcon title="Hướng dẫn nhập thông số" text={showProductShelfLife
                        ? 'Nhập thông tin đúng theo nhãn. Chọn ngày, tháng hoặc năm cho thời hạn dạng số. Chọn “Theo nhãn” nếu cần ghi thêm điều kiện sử dụng.'
                        : 'Nhập thông tin theo nhãn hoặc tài liệu sản phẩm. Bạn có thể chọn nhiều đặc điểm hoặc nhập thêm bằng tay.'}/>
                    </header>
                    <div className="product-spec-fields" data-has-shelf-life={showProductShelfLife}>
                      <label className="product-spec-origin"><span>Xuất xứ <span className="product-spec-required">*</span></span>
                        {customOrigin ? <div className="product-origin-custom"><input aria-label="Nhập xuất xứ" value={formOrigin} onChange={event => setFormOrigin(event.target.value)} placeholder="Nhập quốc gia hoặc vùng lãnh thổ…" maxLength={100}/><button type="button" onClick={() => setCustomOrigin(false)}>Chọn</button></div>
                          : <Select aria-label="Xuất xứ" value={formOrigin} required searchable portal searchPlaceholder="Tìm quốc gia…" placeholder="Chọn xuất xứ" options={[
                            ...Array.from(new Set(['Việt Nam', 'Hàn Quốc', 'Nhật Bản', 'Trung Quốc', 'Thái Lan', 'Singapore', 'Đài Loan', 'Hoa Kỳ', 'Pháp', 'Đức', 'Anh', 'Ý', 'Úc', ...(formOrigin ? [formOrigin] : [])])).map(value => ({value, label:value})),
                            {value:'__custom_origin__',label:'Khác — tự nhập'},
                          ]} onChange={event => { if (event.target.value === '__custom_origin__') { setCustomOrigin(true); setFormOrigin(''); } else setFormOrigin(event.target.value); }}/>
                        }
                      </label>
                      {showProductShelfLife&&<ProductShelfLife key={formSku} value={formShelfLife} onChange={setFormShelfLife}/>}
                      <div className="product-active-ingredients">
                        <ProductKeyActivesInput key={formSku} category={activeCategory} value={formKeyActives} onChange={setFormKeyActives}
                          ingredients={formIngredients} onIngredients={setFormIngredients}
                          labelInfo={formLabelInfo} onLabelInfo={setFormLabelInfo}
                          title={formTitle} group={formProductGroup} labelText={labelReadText}
                          images={[...new Set([galleryPreview.main || formImage,...formSubImages.map((url,i)=>galleryPreview.subs[i] || url)].filter(Boolean))]}
                          source={`${formTitle} ${formDescription} ${formIngredients}`} active={modalStep === 2 && configurationTab === 'specs'}/>
                      </div>
                      <label className="product-spec-ingredients">{/thời trang|may mặc|activewear|apparel/i.test(activeCategory) ? 'Chất liệu' : /điện tử|gia dụng|thiết bị|smart|living/i.test(activeCategory) ? 'Cấu tạo sản phẩm' : 'Thành phần sản phẩm'}
                        <textarea rows={4} maxLength={2000} value={formIngredients} onChange={event => setFormIngredients(event.target.value)} placeholder={contextPlaceholders.ingredientsPlaceholder || 'Nhập thành phần theo nhãn sản phẩm…'}/>
                        <small className="spec-count" aria-hidden>{formIngredients.length}/2000</small>
                      </label>

                      <label className="product-spec-label-info">Hướng dẫn sử dụng & bảo quản
                        <textarea rows={4} maxLength={2000} value={formLabelInfo} onChange={event => setFormLabelInfo(event.target.value)} placeholder="Nhập cách sử dụng và bảo quản…"/>
                        <small className="spec-count" aria-hidden>{formLabelInfo.length}/2000</small>
                      </label>
                    </div>
                  </section>

                </div>
              </div>

              {/* KHỐI 2.3: QUY CÁCH ĐÓNG GÓI & VẬN CHUYỂN GHN */}
              <div id="product-shipping-panel" role="tabpanel" aria-labelledby="product-shipping-tab" hidden={configurationTab !== 'shipping'} className="product-config-card product-shipping-reference-screen">
                {(() => {
                  const selected = Math.min(shippingPreviewIndex, Math.max(0, formVariants.length - 1));
                  const currentVariant = formVariants[selected];
                  const commonParcel = { packageWeight:formPackageWeight, packageLength:formPackageLength, packageWidth:formPackageWidth, packageHeight:formPackageHeight };
                  const parcel = useCommonShipping ? commonParcel : currentVariant || {};
                  const setters = { packageWeight:setFormPackageWeight, packageLength:setFormPackageLength, packageWidth:setFormPackageWidth, packageHeight:setFormPackageHeight };
                  const fields = [
                    { key:'packageWeight',label:'Cân nặng',unit:'g',placeholder:'Nhập số đo' },
                    { key:'packageLength',label:'Dài',unit:'cm',placeholder:'Nhập số đo' },
                    { key:'packageWidth',label:'Rộng',unit:'cm',placeholder:'Nhập số đo' },
                    { key:'packageHeight',label:'Cao',unit:'cm',placeholder:'Nhập số đo' },
                  ] as const;
                  const actual = Number(parcel.packageWeight) || 0;
                  const converted = Math.round((Number(parcel.packageLength) || 0) * (Number(parcel.packageWidth) || 0) * (Number(parcel.packageHeight) || 0) / 5);
                  const presets = [
                    {name:'Túi mẫu thử',packageWeight:100,packageLength:12,packageWidth:9,packageHeight:3},
                    {name:'Hộp mẫu thử',packageWeight:200,packageLength:15,packageWidth:12,packageHeight:8},
                    {name:'Gói nhỏ',packageWeight:250,packageLength:15,packageWidth:10,packageHeight:5},
                    {name:'Hộp vừa',packageWeight:500,packageLength:25,packageWidth:18,packageHeight:10},
                    {name:'Hộp lớn',packageWeight:1000,packageLength:35,packageWidth:25,packageHeight:15},
                  ];
                  const complete = parcelIssues(parcel as Record<string,unknown>, 'Đóng gói').length===0;
                  const missing = fields.filter(({key})=>!Number(parcel[key])).map(f=>f.label.toLowerCase());
                  const display = (value:number | '' | undefined,unit:string) => Number(value) > 0 ? `${Number(value).toLocaleString('vi-VN')} ${unit}` : '—';
                  return <>
                    <section className="product-packaging-card" aria-label="Quy cách đóng gói">
                      <div className="parcel-preset-bar">
                        <h4>Quy cách đóng gói</h4>
                        <label>Điền nhanh
                          <select aria-label="Mẫu đóng gói" disabled={!useCommonShipping && !currentVariant}
                            value={presets.find(p=>fields.every(({key})=>p[key]===Number(parcel[key])))?.name??''}
                            onChange={event=>{
                              const preset=presets.find(p=>p.name===event.target.value);
                              if(!preset)return;
                              const {packageWeight,packageLength,packageWidth,packageHeight}=preset;
                              if(useCommonShipping) fields.forEach(({key})=>setters[key](preset[key]));
                              else setFormVariants(items=>items.map((item,index)=>index===selected?
                                {...item,packageWeight,packageLength,packageWidth,packageHeight}:item));
                            }}>
                            <option value="" disabled>Chọn mẫu đóng gói</option>
                            {presets.map(p=><option key={p.name} value={p.name}>{p.name} · {p.packageWeight} g · {p.packageLength} × {p.packageWidth} × {p.packageHeight} cm</option>)}
                          </select>
                        </label>
                      </div>
                      <div className="product-parcel-workspace">
                        <div className="product-parcel-form">
                          <div className="product-shipping-switch" aria-label="Cách thiết lập đóng gói">
                            <button type="button" aria-pressed={useCommonShipping} onClick={() => setUseCommonShipping(true)}>Dùng chung</button>
                            <button type="button" aria-pressed={!useCommonShipping} onClick={() => setUseCommonShipping(false)}>Theo từng phân loại</button>
                          </div>
                          {!useCommonShipping && <div className="product-parcel-current"><strong>Đang sửa: {currentVariant?.name || 'Chưa có phân loại'}</strong>
                            {selected > 0 && <button type="button" onClick={() => copyShippingFromPrimary(selected)}><CopyPlus size={13}/>Sao chép phân loại đầu</button>}
                          </div>}
                          <div className="product-parcel-fields">
                            {fields.map(({key,label,unit,placeholder}) => <label key={key} htmlFor={`parcel-${selected}-${key}`}>
                              <span>{label} <span className="product-spec-required">*</span></span>
                              <div className="product-parcel-measure"><input id={`parcel-${selected}-${key}`} type="number" min={1} step={1}
                                aria-label={`${label} (${unit})`} value={parcel[key] === 0 ? '' : parcel[key] ?? ''} placeholder={placeholder}
                                disabled={!useCommonShipping && !currentVariant}
                                aria-invalid={Boolean(visibleErrors.length && !(Number(parcel[key]) > 0))}
                                onChange={event => {
                                  const value = event.target.value === '' ? '' : Number(event.target.value);
                                  if (useCommonShipping) setters[key](value);
                                  else setFormVariants(items => items.map((item,index) => index === selected ? {...item,[key]:value} : item));
                                }}/><span>{unit}</span></div>
                            </label>)}
                          </div>
                          <div className="product-shipping-summary"><span><Package size={14}/>Khối lượng tính cước
                            <InfoTooltip text={`Thực tế: ${actual.toLocaleString('vi-VN')} g. Quy đổi: ${converted.toLocaleString('vi-VN')} g (dài × rộng × cao / 5000 kg). Dùng giá trị lớn hơn để tính cước.`}/>
                          </span><strong role="status">{complete ? `${Math.max(actual,converted).toLocaleString('vi-VN')} g` : missing.length ? 'Thiếu '+missing.join(', ') : 'Kiểm tra lại số đo'}</strong></div>
                          {presets.some(p=>fields.every(({key})=>p[key]===Number(parcel[key])))&&<small className="parcel-preset-note">Số đo tham khảo. Hãy đối chiếu với kiện hàng thực tế.</small>}
                        </div>
                        <ParcelDimensionPreview common={useCommonShipping} variants={formVariants} selectedIndex={selected} onSelect={setShippingPreviewIndex} parcel={parcel}/>
                      </div>
                      <div className="product-shipping-reference"><h5>Tham khảo quy cách đóng gói theo từng phân loại <span>{useCommonShipping ? 'Dùng chung' : 'Thiết lập riêng'}</span></h5>
                        <div><table><thead><tr><th>Phân loại</th><th>Cân nặng</th><th>Dài</th><th>Rộng</th><th>Cao</th></tr></thead>
                          <tbody>{formVariants.map((variant,index) => {
                            const values = useCommonShipping ? commonParcel : variant;
                            return <tr key={variant.id || index} data-selected={!useCommonShipping && index === selected}>
                              <td>{useCommonShipping ? variant.name : <button type="button" aria-pressed={index === selected} onClick={() => setShippingPreviewIndex(index)}>{variant.name || `Phân loại ${index+1}`}</button>}</td>
                              <td>{display(values.packageWeight,'g')}</td><td>{display(values.packageLength,'cm')}</td><td>{display(values.packageWidth,'cm')}</td><td>{display(values.packageHeight,'cm')}</td>
                            </tr>;
                          })}</tbody>
                        </table></div>
                      </div>
                    </section>
                    <div className="product-shipping-warehouse"><svg className="product-dispatch-icon" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><path d="M3 12 16 3 29 12M5 11v18h7V19h8v10h7V11M9 14h14"/></svg><div><strong>Kho xuất hàng{editorStore?.name ? ` · ${editorStore.name}` : ''}</strong><span title={dispatchWarehouse.address}>{editorStore ? dispatchWarehouse.summary || 'Chưa cấu hình địa chỉ kho xuất hàng' : 'Đang tải thông tin kho…'}</span></div><small>Thông tin kho lấy từ cấu hình cửa hàng</small></div>
                    <p className="product-shipping-guidance"><Info size={16}/>Nhập kích thước kiện sau đóng gói để tính phí GHN.</p>
                  </>;
                })()}
              </div>
            </div>
          )}

          {/* BƯỚC 3: TIẾP THỊ & GỬI DUYỆT (THÙ LAO, MẪU & PHÁP LÝ) */}
          {modalStep === 3 && (
            <div className="product-publish-step w-full">
              {/* Card 1: Chính sách thù lao & Hàng mẫu */}
              <div id="product-section-affiliate" className="product-editor-section flex flex-col gap-3.5 rounded-2xl border border-[#EAE4D7] bg-white p-4.5 shadow-[0_2px_10px_rgba(35,29,21,0.03)]">
                <header className="product-publish-card-heading"><h4>Hoa hồng & hàng mẫu</h4></header>

                <div className="product-affiliate-settings">
                  <section className="product-affiliate-setting">
                    <header className="product-rate-heading">
                      <span><Coins size={16} />Hoa hồng cơ bản</span>
                      <small className="product-standard-rate-note">{productTierRates
                        ? `(Theo bậc CTV: ${Math.min(...Object.values(productTierRates))}%–${Math.max(...Object.values(productTierRates))}%)`
                        : 'Đang tải mức theo bậc CTV'}</small>
                    </header>
                    <div className="product-affiliate-value">
                      <strong>{productBaseRate != null ? `${productBaseRate}%` : 'Đang tải tỷ lệ'} · {variantPriceRange.min > 0 && productBaseRate != null ? `${variantPriceRange.isRange ? 'từ ' : ''}${Math.round(variantPriceRange.min * (productBaseRate ?? 0) / 100).toLocaleString('vi-VN')} ₫ / sản phẩm` : 'Chưa có giá'}</strong>
                    </div>
                  </section>
                  <section className="product-affiliate-setting">
                    <header><span><Link2 size={16} />Trạng thái tiếp thị</span></header>
                    <Select aria-label="Trạng thái tiếp thị" value={formAffiliateEnabled ? 'enabled' : 'disabled'}
                      options={[{value:'enabled',label:'Cho phép sau khi duyệt'},{value:'disabled',label:'Không tham gia tiếp thị'}]}
                      onChange={event => setFormAffiliateEnabled(event.target.value === 'enabled')} />
                  </section>
                  <section className="product-affiliate-setting product-sample-setting">
                    <header>
                      <span><Package size={16} />Hàng mẫu CTV
                        <label htmlFor="product-sample-quota" className="sr-only">Số suất mẫu</label>
                        {missingSampleQuota&&<small id="sample-quota-hint" role="status">{formSampleQuota===''?' · Chưa nhập số suất':' · Cần số nguyên ≥ 1'}</small>}
                      </span>
                      <label className="product-sample-switch">
                        <input type="checkbox" role="switch" aria-label="Cấp hàng mẫu cho CTV" checked={formSampleEnabled} onChange={(event) => setFormSampleEnabled(event.target.checked)} />
                        <span aria-hidden="true" />
                      </label>
                    </header>
                    <div className="product-sample-quota">
                      <div className="sample-quota-options">
                      <input id="product-sample-quota" type="number" min={1} step={1} disabled={!formSampleEnabled}
                        aria-invalid={missingSampleQuota} aria-describedby={missingSampleQuota?'sample-quota-hint':undefined}
                        value={formSampleEnabled ? formSampleQuota : ''} placeholder={formSampleEnabled ? 'Nhập số suất' : 'Chưa bật'} required={formSampleEnabled}
                        onChange={(event) => setFormSampleQuota(event.target.value === '' ? '' : Number(event.target.value))} />
                      {formSampleEnabled && [5,10,20].map(count=>
                        <button key={count} type="button" aria-pressed={formSampleQuota===count}
                          aria-label={count+' suất mẫu'} onClick={()=>setFormSampleQuota(count)}>{count}</button>
                      )}
                      </div>
                    </div>
                  </section>
                </div>
                <div className="product-policy-inline">
                  {entryPolicy ? <button type="button" className="price-estimate-help" aria-haspopup="dialog" onClick={()=>setShowEntryPolicy(true)}>
                    <Info size={16} aria-hidden/> Chính sách hoa hồng theo ngành
                  </button> : <span>Chưa có dữ liệu hoa hồng</span>}
                </div>
              </div>

              {/* Card 2: Hồ sơ Pháp lý & Chứng từ */}
              <div id="product-section-legal" className="product-editor-section flex flex-col gap-3.5 rounded-2xl border border-[#EAE4D7] bg-white p-4.5 shadow-[0_2px_10px_rgba(35,29,21,0.03)]">
                <header className="product-publish-card-heading"><h4>Hồ sơ sản phẩm</h4></header>
                <div className="product-registration-summary">

                {/* Số tiếp nhận Phiếu công bố / Giấy phép lưu hành */}
                {showProductRegistration&&<div className="product-registration-field">
                  <div className="product-registration-heading">
                    <label htmlFor="product-notification-number">Số công bố / Giấy phép lưu hành</label>
                    <span className="product-registration-optional">(Nếu có)</span>
                    <ProductHelp label="" title="Hướng dẫn nhập số công bố">
                      <p>{registrationCategory === 'COSMETICS'
                        ? 'Nhập số tiếp nhận trên phiếu công bố sản phẩm mỹ phẩm.'
                        : registrationCategory === 'HEALTH'
                          ? 'Nếu sản phẩm có giấy tiếp nhận đăng ký bản công bố, nhập số ghi trên giấy.'
                          : 'Nhập số trên giấy công bố hoặc giấy phép lưu hành của sản phẩm.'}</p>
                      <p className="my-2">Ví dụ minh họa: <strong>{registrationExample}</strong></p>
                      <p>Giữ nguyên chữ, số và dấu phân cách trên chứng từ. Có thể để trống nếu chưa có.</p>
                    </ProductHelp>
                  </div>
                  <div className="registration-code">
                    <FileText size={16} aria-hidden/>
                    <input ref={registrationInput} id="product-notification-number"
                      type="text" autoComplete="off" spellCheck={false}
                      value={formNotificationNumber}
                      onChange={(e) => setFormNotificationNumber(e.target.value)}
                      placeholder={`Ví dụ: ${registrationExample}`}
                    />
                    {formNotificationNumber && <button type="button" aria-label="Xóa số công bố" onClick={()=>{
                      setFormNotificationNumber('');
                      registrationInput.current?.focus();
                    }}><X size={15} aria-hidden/></button>}
                  </div>
                </div>}

                </div>
                <div className="product-evidence-grid grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
                  <div>
                    <ProductEvidenceEditor
                      title="Minh chứng nguồn gốc"
                      description="Minh chứng nguồn gốc"
                      inputId="origin-proof-images"
                      fileDetails={proofFileDetails}
                      failures={proofFailures.filter(job=>job.section === 'origin')}
                      onRetry={job=>{void uploadProofJobs([job]);}}
                      onDiscard={id=>setProofFailures(current=>current.filter(job=>job.id!==id))}
                      links={formOriginProofLinks}
                      images={formOriginProofImages}
                      uploading={uploadingSlot === 'origin-proof' && uploadingImage}
                      disabled={uploadingImage}
                      progress={proofUploadProgress?.section === 'origin' ? proofUploadProgress : undefined}
                      uploadLabel={'Tải minh chứng nguồn gốc'}
                      onLinksChange={setFormOriginProofLinks}
                      onImagesChange={setFormOriginProofImages}
                      onUpload={(files) => { void handleUploadProofImages(files, 'origin'); }}
                    />
                  </div>

                  <div>
                    <ProductEvidenceEditor
                      title="Nhãn sản phẩm"
                      description="Nhãn sản phẩm"
                      inputId="label-proof-images"
                      fileDetails={proofFileDetails}
                      failures={proofFailures.filter(job=>job.section === 'label')}
                      onRetry={job=>{void uploadProofJobs([job]);}}
                      onDiscard={id=>setProofFailures(current=>current.filter(job=>job.id!==id))}
                      links={formLabelProofLinks}
                      images={formLabelProofImages}
                      uploading={uploadingSlot === 'label-proof' && uploadingImage}
                      disabled={uploadingImage}
                      progress={proofUploadProgress?.section === 'label' ? proofUploadProgress : undefined}
                      uploadLabel={'Tải nhãn sản phẩm'}
                      onLinksChange={setFormLabelProofLinks}
                      onImagesChange={setFormLabelProofImages}
                      onUpload={(files) => { void handleUploadProofImages(files, 'label'); }}
                    />
                  </div>
                </div>
                <div className="product-evidence-actions">
                {labelReadText&&<div className="product-label-status" data-warning={labelDifferences.length>0}>
                  <div><strong>Đối chiếu nhãn</strong><span>{`${labelComparison.filter(item=>item.status==='MATCH').length} mục khớp · ${labelDifferences.length} mục khác`}</span></div>
                  <button type="button" onClick={()=>setShowLabelComparison(true)}>Xem đối chiếu<ChevronRight size={14}/></button>
                </div>}
                <button type="button" disabled={formOriginProofLinks.length >= 10} onClick={() => setFormOriginProofLinks(current => [...current, ''])} className="product-evidence-add-link product-evidence-shared-link"><Plus size={16}/>Thêm liên kết minh chứng</button>
                </div>
              </div>

              <section className="product-review-summary" aria-labelledby="product-review-summary-title">
                <header><h5 id="product-review-summary-title">Kiểm tra trước khi gửi</h5><span>{stepChecks.every(check=>check.valid)?'Có thể gửi duyệt':`${stepChecks.reduce((sum,check)=>sum+check.errors.length,0)} mục cần bổ sung`}</span></header>
                <div className="product-submit-strip"><img src={getSafeProductImageUrl(formImage)} onError={handleProductImageError} alt=""/>
                  <strong>{formTitle || 'Chưa đặt tên sản phẩm'}</strong><span>{formVariants.length} phân loại</span>
                  <span>{variantPriceRange.min.toLocaleString('vi-VN')} ₫{variantPriceRange.isRange ? ` – ${variantPriceRange.max.toLocaleString('vi-VN')} ₫` : ''}</span>
                  <span className="product-review-stock">Tồn kho: {(formVariants.length ? totalVariantStock : Number(formStock || 0)).toLocaleString('vi-VN')}</span>
                  <span className="product-review-samples" aria-live="polite" aria-atomic="true">
                    Hàng mẫu CTV: {!formSampleEnabled ? 'Tắt' : missingSampleQuota
                      ? (formSampleQuota === '' ? 'Chưa nhập' : 'Không hợp lệ')
                      : `${formSampleQuota.toLocaleString('vi-VN')} suất`}
                  </span>
                  <span className="product-review-readiness">{isStep1Complete && isStep2Complete && isStep3Complete ? <><CheckCircle2 size={17}/>Đủ thông tin</> : <><Clock3 size={17}/>Cần bổ sung</>}</span>
                </div>

                {!stepChecks.every(check=>check.valid) && (
                  <details className="product-submit-issues">
                    <summary>Xem các mục cần bổ sung<ChevronDown size={14}/></summary>
                    <ul>{stepChecks.flatMap((check,index)=>check.errors.map((error,i)=>(
                      <li key={`${index}-${i}`}>
                        <button type="button" onClick={()=>goToIssue(index,error)}><span>{error}</span><strong>Bổ sung<ChevronRight size={12}/></strong></button>
                      </li>
                    )))}</ul>
                  </details>
                )}

              </section>

            </div>
          )}

        </form>
      </Modal>


      {showLabelComparison&&<Modal isOpen onClose={()=>setShowLabelComparison(false)} title="Đối chiếu nhãn sản phẩm" subtitle="So sánh chữ đọc từ ảnh với thông tin đang nhập." stickyHeader maxWidth="3xl" overlayClassName="!z-[80]" className="product-label-comparison-dialog product-dialog-v2" footer={<div className="product-dialog-buttons"><button type="button" onClick={()=>{setShowLabelComparison(false);setShowLabelReader(true);}}>Đọc ảnh khác</button><button type="button" className="product-primary" onClick={()=>setShowLabelComparison(false)}>Xong</button></div>}>
        <div className="product-label-comparison"><div className="product-comparison-overview"><span>{labelComparison.filter(item=>item.status==='MATCH').length} mục khớp · {labelDifferences.length} mục cần đối chiếu · {labelComparison.filter(item=>item.status==='UNREAD').length} mục không đọc được</span>{labelReadImage&&<button type="button" onClick={()=>void openProductProof(labelReadImage).catch(()=>showToast('Không mở được ảnh nhãn.','error'))}>Xem ảnh nguồn</button>}</div>
                  {labelComparison.length>0&&<table><thead><tr><th>Thông tin</th><th>Đọc từ ảnh</th><th>Đang khai báo</th><th>Kết quả</th></tr></thead><tbody>{labelComparison.map(item=><tr key={item.field}><th>{({title:'Tên sản phẩm',origin:'Xuất xứ',ingredients:'Thành phần',labelInfo:'Hướng dẫn',notificationNumber:'Số công bố',shelfLife:'Hạn dùng'} as Record<string,string>)[item.field]}</th><td>{item.recognized || 'Không đọc được'}</td><td>{item.entered || 'Chưa nhập'}</td><td>{({MATCH:'Khớp văn bản',DIFFERENT:'Khác văn bản',MISSING:'Chưa nhập',UNREAD:'Không đọc được'})[item.status]}</td></tr>)}</tbody></table>}
                  {labelDifferences.length>0&&<label><span>Giải thích thông tin khác nhãn <span className="text-red-600">*</span></span><textarea aria-label="Giải thích thông tin khác nhãn" value={labelReviewNote} maxLength={2000} onChange={event=>setLabelReviewNote(event.target.value)} placeholder="Nêu nội dung đã kiểm tra, ví dụ: OCR đọc sai ký tự; thông tin theo nhãn phụ…"/></label>}
          <p>Đối chiếu văn bản hỗ trợ kiểm tra. Người duyệt vẫn cần xem ảnh gốc và minh chứng nguồn gốc.</p></div>
      </Modal>}
      {showEntryPolicy && entryPolicy && <Modal isOpen onClose={()=>setShowEntryPolicy(false)}
        title="Chính sách hoa hồng theo ngành" subtitle={[entryPolicy.categoryName,entryPolicy.storeName].filter(Boolean).join(' · ')} icon={<Percent size={19}/>}
        stickyHeader maxWidth="xl" overlayClassName="!z-[80]"
        className="product-entry-industry-dialog product-pricing-explanation product-dialog-v2"
        footer={<div className="product-dialog-buttons"><button type="button" onClick={()=>setShowEntryPolicy(false)}>Đóng</button></div>}>
        {policyContent}
      </Modal>}
      {showCatalogue&&<ProductCatalogueDialog storeId={currentStoreId || editorStore?.id} onClose={()=>setShowCatalogue(false)} onChoose={chooseCatalogueProduct}/>}
      {showLabelReader&&<ProductLabelReaderDialog evidenceImages={formLabelProofImages} onClose={()=>setShowLabelReader(false)} onApply={async(values,source)=>{
        let url=source.imageUrl;
        if(!url){
          if(formLabelProofImages.length>=10)throw new Error('Nhãn sản phẩm có tối đa 10 ảnh. Xóa bớt ảnh trước khi đọc thêm.');
          const storeId=currentStoreId || editorStore?.id;
          if(!storeId)throw new Error('Chọn cửa hàng trước khi lưu ảnh nhãn.');
          const body=new FormData();body.append('file',source.file);
          const response:any=await api.post(`/products/evidence/images?storeId=${encodeURIComponent(storeId)}&kind=label`,body,{headers:{'Content-Type':'multipart/form-data'},timeout:60000});
          const result=response?.data||response;
          url=result?.secureUrl;
          if(!privateProofId(url||''))throw new Error('Chưa lưu được ảnh nhãn. Hãy thử lại.');
          setFormLabelProofImages(images=>[...new Set([...images,url])]);
          setProofFileDetails(details=>({...details,[url]:{name:source.file.name,size:source.file.size}}));
        }
        setLabelReadText(source.raw);setLabelReadImage(url);setLabelReadName(source.file.name.slice(0,200));setLabelReviewNote('');
        if(values.title)setFormTitle(values.title);if(values.origin)setFormOrigin(values.origin);if(values.ingredients)setFormIngredients(values.ingredients);if(values.labelInfo)setFormLabelInfo(values.labelInfo);if(values.notificationNumber)setFormNotificationNumber(values.notificationNumber);if(values.shelfLife)setFormShelfLife(values.shelfLife);
        setShowLabelReader(false);showToast('Đã lưu ảnh nhãn và thông tin đã chọn. Kết quả đối chiếu ở bước gửi duyệt.');
      }}/>}
      {showDescriptionComposer&&<ProductDescriptionDialog facts={{title:formTitle,origin:formOrigin,ingredients:formIngredients,labelInfo:formLabelInfo}} onClose={()=>setShowDescriptionComposer(false)} onApply={text=>{setFormDescription(text);setShowDescriptionComposer(false);}}/>}

      {deleteConfirmProduct && <Modal isOpen onClose={() => setDeleteConfirmProduct(null)} title="Tạm ngừng sản phẩm" icon={<Pause size={16} fill="currentColor"/>} stickyHeader maxWidth="lg" className="product-pause-dialog product-dialog-v2"
        footer={<div className="product-dialog-buttons"><button type="button" onClick={() => setDeleteConfirmProduct(null)}>Hủy</button><button type="button" className="product-primary" onClick={async () => {
                  const id = deleteConfirmProduct.id;
                  setDeleteConfirmProduct(null);
                  try {
                    await productService.softDeleteProduct(id);
                    showToast('Đã cập nhật trạng thái tạm dừng sản phẩm');
                    loadProducts();
                  } catch (err: any) {
                    showToast(err.message || 'Lỗi khi xóa sản phẩm');
                  }
                }}
>Xác nhận tạm ngừng</button></div>}>
        <div className="product-pause-identity"><img src={getSafeProductImageUrl(deleteConfirmProduct.imageUrl)} onError={handleProductImageError} alt=""/><div><strong>{deleteConfirmProduct.title || deleteConfirmProduct.name}</strong><p>SKU: {deleteConfirmProduct.sku}</p></div><span className="product-pause-status" data-paused={deleteConfirmProduct.isActive === false || deleteConfirmProduct.status === 'paused'}><span>{deleteConfirmProduct.isActive === false || deleteConfirmProduct.status === 'paused' ? 'Tạm ngừng' : 'Đang bán'}</span></span></div>
        <p className="product-pause-note">Sản phẩm sẽ ngừng hiển thị để mua mới. Các đơn hàng đã phát sinh vẫn được giữ nguyên.</p>
        <dl className="product-pause-summary"><div><dt>Tồn kho</dt><dd>{Number(deleteConfirmProduct.stockQuantity ?? deleteConfirmProduct.stock ?? 0).toLocaleString('vi-VN')}</dd></div><div><dt>Phân loại</dt><dd>{deleteConfirmProduct.variants?.length || 1}</dd></div><div><dt>Cửa hàng</dt><dd>{deleteConfirmProduct.store?.name || editorStore?.name || 'Chưa có thông tin'}</dd></div></dl>
      </Modal>}


      {/* Modal Đề xuất Chiến dịch Giảm giá Đơn lẻ (Kiểm soát Giá Sàn Floor Price & Maker-Checker) */}
      {discountModalProduct && (
        <ProposePromotionModal
          isOpen={!!discountModalProduct}
          product={discountModalProduct}
          catalog={products}
          onClose={() => setDiscountModalProduct(null)}
          onSuccess={() => {
            setDiscountModalProduct(null);
            showToast('Đã gửi đề xuất giảm giá thành công. Yêu cầu đang chờ thẩm định hai cấp!');
          }}
        />
      )}

      {/* Modal Đề xuất Chiến dịch Giảm giá Hàng loạt (Bulk Multi-Product Promotion) */}
      {bulkDiscountProducts && (
        <ProposePromotionModal
          isOpen={!!bulkDiscountProducts}
          selectedProducts={bulkDiscountProducts}
          catalog={products}
          onClose={() => setBulkDiscountProducts(null)}
          onSuccess={() => {
            setBulkDiscountProducts(null);
            setSelectedIds([]);
            showToast('Đã gửi đề xuất giảm giá hàng loạt thành công. Yêu cầu đang chờ thẩm định hai cấp!');
          }}
        />
      )}

      {/* Modal Xác nhận Phê duyệt sản phẩm dành cho Admin & Vận hành */}
      {moderatingProduct && moderatingAction === 'APPROVED' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl border border-[#EAE4D7] w-full max-w-md p-5 sm:p-6 text-left animate-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 mb-3.5 pb-3 border-b border-[#EAE4D7]">
              <div className="w-10 h-10 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-center shrink-0 text-emerald-600">
                <CheckCircle2 className="w-5 h-5 text-[#059669]" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-[#1A1612] m-0">Phê duyệt mở bán sản phẩm</h3>
                <p className="text-xs text-[#7D715E] m-0 mt-0.5">Sản phẩm sẽ được hiển thị công khai trên SCANMS</p>
              </div>
            </div>

            <div className="bg-[#FAF8F5] p-3 rounded-xl border border-[#EAE4D7] text-xs text-[#7D715E] space-y-1 mb-4">
              <div className="truncate">• <strong>Sản phẩm:</strong> <span className="text-[#1A1612] font-semibold">{moderatingProduct.title || moderatingProduct.name}</span></div>
              <div>• <strong>Mã sản phẩm:</strong> <span className="font-mono font-bold text-[#B88E4F]">{moderatingProduct.sku}</span></div>
              <div>• <strong>Giá bán:</strong> <span className="font-bold text-[#1A1612]">{Number(moderatingProduct.price || 0).toLocaleString('vi-VN')} ₫</span></div>
            </div>

            <p className="text-xs text-[#7D715E] leading-relaxed mb-4">
              Sau khi phê duyệt, sản phẩm sẽ được mở bán chính thức trên hệ thống SCANMS, khách hàng có thể đặt mua và CTV có thể lấy liên kết tiếp thị để nhận hoa hồng.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#EAE4D7]">
              <button
                type="button"
                onClick={() => {
                  setModeratingProduct(null);
                  setModeratingAction(null);
                }}
                className="px-4 py-2 text-xs font-bold text-[#7D715E] bg-white border border-[#EAE4D7] hover:bg-[#F3EFE6] rounded-xl transition cursor-pointer active:scale-95"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={moderationSubmitting || isOwnProductSubmission(moderatingProduct, currentUser?.id)}
                onClick={() => handleApproveProduct(moderatingProduct)}
                className="px-5 py-2 bg-[#C59B58] hover:bg-[#B88E4F] text-[#231D15] rounded-xl text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50 active:scale-95 flex items-center gap-1.5"
              >
                {moderationSubmitting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang duyệt...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Xác nhận phê duyệt</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Từ chối duyệt sản phẩm dành cho Admin & Vận hành */}
      {moderatingProduct && moderatingAction === 'REJECTED' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl border border-[#EAE4D7] w-full max-w-md p-5 sm:p-6 text-left animate-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 mb-3.5 pb-3 border-b border-[#EAE4D7]">
              <div className="w-10 h-10 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-center shrink-0 text-rose-600">
                <Ban className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-[#1A1612] m-0">Từ chối kiểm duyệt sản phẩm</h3>
                <p className="text-xs text-[#7D715E] m-0 mt-0.5">Sản phẩm sẽ bị chặn bán và gửi lý do cho cửa hàng</p>
              </div>
            </div>

            <div className="bg-[#FAF8F5] p-3 rounded-xl border border-[#EAE4D7] text-xs text-[#7D715E] space-y-1 mb-3.5">
              <div className="truncate">• <strong>Sản phẩm:</strong> <span className="text-[#1A1612] font-semibold">{moderatingProduct.title || moderatingProduct.name}</span></div>
              <div>• <strong>Mã sản phẩm:</strong> <span className="font-mono font-bold text-[#B88E4F]">{moderatingProduct.sku}</span></div>
            </div>

            <div className="space-y-2 mb-4">
              <label className="text-xs font-bold text-[#1A1612] block">
                Lý do từ chối kiểm duyệt <span className="text-rose-500">*</span>
              </label>

              {/* Quick suggestions */}
              <div className="flex flex-wrap gap-1.5 mb-2">
                {[
                  'Sản phẩm thuộc danh mục cấm / chất kích thích / vi phạm pháp luật',
                  'Hình ảnh không đạt chuẩn hoặc có yếu tố phản cảm',
                  'Chưa cung cấp đủ giấy phép lưu hành / công bố mỹ phẩm',
                  'Thông tin công dụng không đúng thực tế, quảng cáo sai lệch',
                ].map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => setModerationReason(reason)}
                    className="text-[10px] px-2 py-1 rounded-lg border border-[#EAE4D7] bg-[#FAF8F5] text-[#7D715E] hover:text-[#1A1612] hover:border-[#C59B58] transition text-left cursor-pointer"
                  >
                    + {reason}
                  </button>
                ))}
              </div>

              <textarea
                value={moderationReason}
                onChange={(e) => setModerationReason(e.target.value)}
                placeholder="Nhập lý do cụ thể để cửa hàng nắm rõ và khắc phục..."
                rows={3}
                className="w-full bg-[#FAF8F5] border border-[#EAE4D7] rounded-xl p-2.5 text-xs text-[#1A1612] outline-none focus:border-[#DC2626] focus:ring-2 focus:ring-[#DC2626]/20 transition resize-none font-medium"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#EAE4D7]">
              <button
                type="button"
                onClick={() => {
                  setModeratingProduct(null);
                  setModeratingAction(null);
                  setModerationReason('');
                }}
                className="px-4 py-2 text-xs font-bold text-[#7D715E] bg-white border border-[#EAE4D7] hover:bg-[#F3EFE6] rounded-xl transition cursor-pointer active:scale-95"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={moderationSubmitting || moderationReason.trim().length < 3 || isOwnProductSubmission(moderatingProduct, currentUser?.id)}
                onClick={handleRejectProduct}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50 active:scale-95 flex items-center gap-1.5"
              >
                {moderationSubmitting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang xử lý...</span>
                  </>
                ) : (
                  <>
                    <Ban className="w-3.5 h-3.5" />
                    <span>Xác nhận từ chối</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedVideoProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/35 backdrop-blur-[2px] animate-fadeIn"
          onClick={() => setSelectedVideoProduct(null)}
        >
          <div
            data-empty={!loadingVideos && productVideos.length === 0} className="kol-video-review-modal kol-video-review-refined product-video-v2 product-video-reference bg-white rounded-2xl shadow-2xl border border-[#EAE4D7] w-full max-w-[900px] max-h-[calc(100dvh-32px)] text-left animate-in zoom-in-95 duration-150 overflow-hidden flex flex-col"
            ref={videoDialog.dialog} tabIndex={-1} role="dialog"
            aria-modal="true"
            aria-labelledby="kol-video-review-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="kol-video-review-header flex items-center justify-between bg-white border-b border-[#EAE4D7] p-3 sm:p-[14px_18px] shrink-0">
              <div className="flex min-w-0 items-center gap-3">
                <div className="w-10 h-10 bg-[#FBF5EB] border border-[#EAE4D7] rounded-xl flex items-center justify-center text-[#B88E4F] shrink-0">
                  <Video className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 id="kol-video-review-title" className="text-base font-semibold text-[#1A1612] m-0 flex flex-wrap items-center gap-2">
                    Video CTV
                    <span className="kol-video-scope border border-[#EAE4D7] rounded-md px-1.5 py-0.5 text-[#7D715E] bg-white text-[10px] font-medium tracking-normal">{selectedVideoProduct.id === '__ALL__' ? 'Tất cả sản phẩm' : selectedVideoProduct.sku}</span>
                  </h3><p className="product-video-subtitle">Quản lý nội dung theo sản phẩm</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Đóng cửa sổ duyệt video"
                onClick={() => setSelectedVideoProduct(null)}
                className="w-8 h-8 rounded-lg text-[#7D715E] hover:text-[#1A1612] hover:bg-[#FAF8F5] flex items-center justify-center cursor-pointer transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {productVideos.length > 0 && <div className="kol-video-review-tools kol-video-tools-compact">
              <label className="kol-video-search-field"><Search size={16} aria-hidden="true"/><input value={videoSearch} onChange={event=>setVideoSearch(event.target.value)} placeholder="Tìm CTV, video…" aria-label="Tìm video CTV"/></label>
              {!shopCatalog && <Select value={videoProductFilter} onChange={event=>setVideoProductFilter(event.target.value)} searchable={false} portal aria-label="Lọc video theo sản phẩm" options={[{value:'ALL',label:'Tất cả sản phẩm'},...videoProducts.map(item=>({value:item.id,label:item.title}))]}/>}
              <Select value={videoFilter} onChange={event=>setVideoFilter(event.target.value)} searchable={false} portal aria-label="Lọc trạng thái video" options={[
                {value:'ALL',label:`Tất cả trạng thái (${productVideos.length})`},
                ...[['PENDING','Chờ duyệt'],['APPROVED','Đã duyệt'],['REJECTED','Đã từ chối'],['HIDDEN','Đã ẩn'],['SAMPLE_RECORD','Hồ sơ mẫu cũ']].map(([value,label])=>({value,label:`${label} (${productVideos.filter(item=>item.status===value).length})`}))
              ]}/>
            </div>}
            <div className="kol-video-review-list flex-1 overflow-y-auto p-3 sm:p-[14px_16px] space-y-3 overscroll-contain [scrollbar-color:#EEDFC6_#FFFFFF]">
              {loadingVideos ? (
                <div className="text-center py-10 text-xs text-[#7D715E]">
                  Đang tải danh sách video đánh giá từ máy chủ...
                </div>
              ) : videoLoadError ? <div role="alert" className="kol-video-empty"><strong>Không tải được video CTV.</strong><button type="button" onClick={()=>void openAllVideoModeration(shopCatalog ? selectedVideoProduct : undefined)}>Thử lại</button></div> : shownVideos.length === 0 ? (
                <div className="kol-video-empty"><Video size={28} aria-hidden="true"/><strong>Chưa có video trong mục này</strong></div>
              ) : (
                <div className="kol-video-workspace">
                  <nav className="kol-video-picker" aria-label="Danh sách video cần xem">
                    <p className="kol-video-picker-count"><span>Danh sách video</span><strong>{shownVideos.length}</strong></p>
                    {pagedVideos.map((video: any, index: number) => (
                      <button key={video.id} type="button" className="kol-video-picker-item" data-status={video.status} aria-pressed={activeReviewVideo?.id === video.id} onClick={() => setActiveVideoId(video.id)}>
                        <span className="kol-video-picker-thumb">{video.posterUrl || video.product?.imageUrl ? <img src={video.posterUrl || video.product.imageUrl} onError={handleProductImageError} alt="" /> : <Video size={18} />}<span>{index + 1}</span></span>
                        <span className="kol-video-picker-text"><strong>{video.title || 'Video đánh giá sản phẩm'}</strong><span>{video.collaborator?.fullName || 'Cộng tác viên'}</span><small>{({ PENDING: 'Chờ duyệt', APPROVED: 'Đã duyệt', REJECTED: 'Bị từ chối', HIDDEN: 'Đã ẩn', SAMPLE_RECORD:'Đã nộp qua hàng mẫu' } as Record<string, string>)[video.status] || video.status}{video.isFeatured ? ' · Đã ghim' : ''}</small></span>
                      </button>
                    ))}
                    {videoPickerPages>1 && <div className="kol-video-pages" aria-label="Chuyển trang video"><button type="button" aria-label="Trang video trước" disabled={visibleVideoPage===0} onClick={()=>changeVideoPage(visibleVideoPage-1)}>‹</button><span>{visibleVideoPage+1} / {videoPickerPages}</span><button type="button" aria-label="Trang video sau" disabled={visibleVideoPage===videoPickerPages-1} onClick={()=>changeVideoPage(visibleVideoPage+1)}>›</button></div>}
                  </nav>
                  <div className="kol-video-selected">
                {[activeReviewVideo].filter(Boolean).map((v: any) => {
                  const isPending = v.status === 'PENDING';
                  const isApproved = v.status === 'APPROVED';
                  const isRejected = v.status === 'REJECTED';
                  const isHidden = v.status === 'HIDDEN';

                  return (
                    <article
                      key={v.id}
                      className="kol-video-review-card bg-white rounded-xl border border-[#EAE4D7] p-3 text-xs shadow-none"
                    >
                      <div className="kol-video-review-layout grid grid-cols-1 sm:grid-cols-[224px_minmax(0,1fr)] gap-3 sm:gap-4 items-start">
                        <div className="kol-video-player overflow-hidden border border-[#EAE4D7] rounded-[10px] bg-[#FAF8F5] max-sm:w-full max-sm:max-w-[280px] max-sm:justify-self-center">
                          <KolReviewPlayer key={v.id} url={v.urlOrContent} poster={v.posterUrl || v.product?.imageUrl} title={v.title || 'của CTV'}/>

                        </div>

                        <div className="kol-video-info flex flex-col min-w-0">
                      <div className="space-y-2 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <strong className="kol-video-title text-sm font-semibold text-[#1A1612]" title={v.title}>
                            {v.title || 'Video đánh giá sản phẩm'}
                          </strong>
                          {isPending && <Badge variant="neutral" className="kol-video-status"><Clock3 className="h-3 w-3 text-[#B88E4F]" />Chờ duyệt</Badge>}
                          {isApproved && <Badge variant="neutral" className="kol-video-status"><CheckCircle2 className="h-3 w-3 text-[#059669]" />Đã duyệt</Badge>}
                          {isRejected && <Badge variant="danger">Bị từ chối</Badge>}
                          {isHidden && <Badge variant="neutral">Đã ẩn</Badge>}
                          {v.legacySample && <Badge variant="neutral">Đã nộp qua hàng mẫu</Badge>}
                          {v.isFeatured && (
                            <span className="kol-video-featured inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px]">
                              <Star className="w-2.5 h-2.5" /> Đã ghim
                            </span>
                          )}
                        </div>

                        <section className="kol-video-details" aria-label="Thông tin video và sản phẩm">
                        <div className="kol-video-metadata text-[11px] text-[#7D715E]">
                          <p>Tiêu đề: <strong>{v.title || 'Video đánh giá sản phẩm'}</strong></p>
                          <p>CTV: <strong>{v.collaborator?.fullName || 'Cộng tác viên'}</strong></p>
                          <p>
                            Sản phẩm:{' '}
                            <strong className="text-[#1A1612]">
                              {v.product?.title || v.productName || selectedVideoProduct.title}
                            </strong>
                            
                          </p>
                          <p>Thời gian gửi: <strong>{v.createdAt && Number.isFinite(Date.parse(v.createdAt)) ? new Date(v.createdAt).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',day:'2-digit',month:'2-digit',year:'numeric'}) + ' · ' + new Date(v.createdAt).toLocaleTimeString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',hour12:false}) : 'Chưa ghi nhận'}</strong></p>
                          {v.legacySample && <p>Hồ sơ mẫu: <strong>{({COMPLETED:'Đã hoàn tất',VIDEO_SUBMITTED:'Chờ nghiệm thu',REVISION_REQUIRED:'Cần chỉnh sửa',OVERDUE:'Quá hạn'} as Record<string,string>)[v.sampleStatus] || 'Cần đối chiếu'}</strong></p>}
                        </div>

                        <p className="kol-video-source-row"><span>Kênh gốc (bản quyền):</span><a href={v.urlOrContent} target="_blank" rel="noopener noreferrer" className="kol-video-original-link"><ExternalLink size={14}/>Mở liên kết gốc</a></p>
                        {v.legacySample && <div className="kol-video-source-note" title={`Hồ sơ mẫu cũ · Chưa ghi nhận duyệt đăng công khai.${v.timelineWarning ? ' Ngày nhận/nộp sớm hơn ngày tạo yêu cầu. Cần đối chiếu hồ sơ.' : ''}`}>Nguồn: hồ sơ mẫu cũ · Chưa ghi nhận duyệt đăng công khai.{v.timelineWarning && <p>Ngày nhận/nộp sớm hơn ngày tạo yêu cầu. Cần đối chiếu hồ sơ.</p>}</div>}
                        {v.caption && (
                          <p className="kol-video-caption text-[11px] text-[#7D715E] m-0">
                            {v.caption}
                          </p>
                        )}
                        </section>

                        {v.rejectionReason && (
                          <p className="text-[11px] text-rose-600 font-semibold m-0">
                            Lý do từ chối/ẩn: {v.rejectionReason}
                          </p>
                        )}
                      </div>


                      </div>
                      </div>
                    </article>
                  );
                })}
                  </div>
                </div>
              )}
            </div>
            {activeReviewVideo && (() => {
              const v = activeReviewVideo;
              const isPending = v.status === 'PENDING';
              const isApproved = v.status === 'APPROVED';
              const isRejected = v.status === 'REJECTED';
              const isHidden = v.status === 'HIDDEN';
              return (                      <div className="kol-video-actions flex flex-wrap items-center gap-2 shrink-0"><p className="kol-video-public-note">Chỉ nội dung được duyệt mới hiển thị công khai</p>

                        {v.legacySample && <button type="button" onClick={()=>navigate(`/merchant/kol-hub?kol=${encodeURIComponent(v.collaboratorId || v.collaborator?.id || '')}&tab=samples`)} className="rounded-md border border-[#EEDFC6] bg-[#FBF5EB] px-3 py-2 text-[#79592C]">Xem hồ sơ hàng mẫu</button>}
                        {isPending && (
                          <>
                            <button
                              type="button"
                              disabled={reviewingMediaId === v.id}
                              onClick={() => handleApproveVideo(v.id, false)}
                              className="kol-video-approve px-2.5 py-1.5 rounded-lg font-semibold text-xs transition cursor-pointer disabled:opacity-50"
                            >
                              Duyệt
                            </button>
                            <button
                              type="button"
                              disabled={reviewingMediaId === v.id}
                              onClick={() => handleApproveVideo(v.id, true)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#FBF5EB] border border-[#EAE4D7] text-[#B88E4F] font-bold text-xs hover:bg-[#F3EFE6] transition cursor-pointer disabled:opacity-50"
                              title="Duyệt và đặt làm video nổi bật nhất trên trang chính"
                            >
                              <Star className="h-3.5 w-3.5" /> Duyệt &amp; ghim
                            </button>
                            <button
                              type="button"
                              disabled={reviewingMediaId === v.id}
                              onClick={() => openRejectionModal(v, 'REJECTED')}
                              className="px-2.5 py-1.5 rounded-lg bg-white border border-rose-200 text-rose-600 font-bold text-xs hover:bg-rose-50 transition cursor-pointer"
                            >
                              Từ chối
                            </button>
                          </>
                        )}

                        {isApproved && (
                          <>
                            {!v.isFeatured && (
                              <button
                                type="button"
                                disabled={reviewingMediaId === v.id}
                                onClick={() => handleApproveVideo(v.id, true)}
                                className="px-2.5 py-1.5 rounded-lg bg-[#FBF5EB] border border-[#EAE4D7] text-[#B88E4F] font-bold text-xs hover:bg-[#F3EFE6] transition cursor-pointer"
                              >
                                Ghim nổi bật
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={reviewingMediaId === v.id}
                              onClick={() => openRejectionModal(v, 'HIDDEN')}
                              className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[#7D715E] font-bold text-xs hover:bg-slate-100 transition cursor-pointer"
                            >
                              Ẩn video
                            </button>
                          </>
                        )}

                        {(isRejected || isHidden) && (
                          <button
                            type="button"
                            disabled={reviewingMediaId === v.id}
                            onClick={() => handleApproveVideo(v.id, false)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] border border-[#EAE4D7] text-[#1A1612] font-bold text-xs hover:bg-white transition cursor-pointer"
                          >
                            Phục hồi duyệt
                          </button>
                        )}
                      </div>);
            })()}
          </div>
        </div>
      )}


      {rejectionModalMedia && <Modal isOpen stickyHeader maxWidth="2xl" overlayClassName="!z-[70]" className="product-video-decision product-dialog-v2"
        onClose={() => { if (!reviewingMediaId) setRejectionModalMedia(null); }}
        title={rejectionActionType === 'REJECTED' ? 'Từ chối video CTV' : 'Ẩn video CTV'}
        subtitle="Lý do được lưu lại để CTV và cửa hàng đối chiếu"
        footer={<div className="product-dialog-buttons"><button type="button" disabled={Boolean(reviewingMediaId)} onClick={() => setRejectionModalMedia(null)}>Hủy bỏ</button><button type="button" className="product-primary" onClick={handleConfirmRejection} disabled={!rejectionReasonInput.trim() || Boolean(reviewingMediaId)}>{reviewingMediaId ? 'Đang xử lý…' : rejectionActionType === 'REJECTED' ? 'Xác nhận từ chối' : 'Xác nhận ẩn'}</button></div>}>
        <div className="product-pause-identity"><img src={getSafeProductImageUrl(rejectionModalMedia.posterUrl || rejectionModalMedia.product?.imageUrl)} onError={handleProductImageError} alt=""/><div><strong>{rejectionModalMedia.title || 'Video đánh giá sản phẩm'}</strong><p>{rejectionModalMedia.collaborator?.fullName || 'CTV'} · {rejectionModalMedia.product?.title || selectedVideoProduct?.title}</p></div></div>
        <label className="product-video-decision-reason">Lý do {rejectionActionType === 'REJECTED' ? 'từ chối' : 'ẩn video'} <span>*</span><textarea autoFocus value={rejectionReasonInput} onChange={event => setRejectionReasonInput(event.target.value)} maxLength={2000} rows={4} placeholder="Mô tả cụ thể nội dung cần điều chỉnh hoặc căn cứ xử lý…"/></label>
        <p className="product-video-decision-help">{rejectionReasonInput.length} / 2.000 ký tự</p>
      </Modal>}


      {showModal && variantGalleryIndex !== null && formVariants[variantGalleryIndex] && <VariantGalleryDialog
        key={variantGalleryIndex} name={formVariants[variantGalleryIndex].name || `Phân loại ${variantGalleryIndex + 1}`}
        images={variantGalleryImages(formVariants[variantGalleryIndex])} fallback={formImage}
        onBusy={setUploadingImage} canDelete={formVariants.length > 1} onClose={() => setVariantGalleryIndex(null)}
        onChange={images => {
          const update = variantGalleryUpdate(images);
          setFormVariants(current => current.map((variant,index) => index === variantGalleryIndex ? {
            ...variant,imageUrl:update.imageUrl,attributes:{...variant.attributes,[VARIANT_GALLERY_KEY]:update.galleryAttribute},
          } : variant));
        }}
        onClone={() => { cloneVariant(variantGalleryIndex); setVariantGalleryIndex(null); }}
        onDelete={() => { removeVariant(variantGalleryIndex); setVariantGalleryIndex(null); }}/>}

      {showReviewModeration && <ReviewManagementDialog fetchReviews={fetchReviews} admin={isAdminOrManager} onClose={() => setShowReviewModeration(false)} />}

      <ProductAiMatchDrawer
        product={aiDrawerProduct}
        isOpen={Boolean(aiDrawerProduct)}
        onClose={() => setAiDrawerProduct(null)}
      />
      {identityWarning && <ProductIdentityWarning items={identityWarning.items} onCancel={() => setIdentityWarning(null)} onConfirm={() => {
        confirmedIdentity.current = identityWarning.fingerprint;
        setIdentityWarning(null);
        submittedForm.current?.requestSubmit();
      }} />}
    </div>
  );
}
