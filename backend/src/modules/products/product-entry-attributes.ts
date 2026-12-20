import { BadRequestException } from '@nestjs/common';
import { assertProductPackageComplete, PACKAGE_FIELDS } from './product-package';

// Metadata does not participate in the option combination identifying a SKU.
const limits: Record<string, number> = {
  entryPolicySnapshot: 6000, shelfLife: 200, notificationNumber: 100, keyActives: 4000,
  attributeGroup1Name: 100, attributeGroup2Name: 100,
  shippingMode: 20, packageWeight: 10, packageLength: 10, packageWidth: 10, packageHeight: 10,
  labelReadText: 8000, labelReadImage: 500, labelReadName: 200, labelReviewNote: 2000,
  variantImageGallery: 6000,
};
export const isProductEntryMetadata = (key: string) => Object.prototype.hasOwnProperty.call(limits, key);

/** OCR notes and private evidence references belong to the editor/reviewer only. */
export function publicVariantAttributes(raw: Record<string, unknown> | null | undefined) {
  return Object.fromEntries(Object.entries(raw || {}).filter(([key]) => !key.startsWith('labelRead') && key !== 'labelReviewNote' && key !== 'entryPolicySnapshot'));
}

export function cleanProductEntryAttributes(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new BadRequestException('Thuộc tính phân loại không hợp lệ.');
  const entries = Object.entries(raw);
  if (entries.filter(([key]) => !isProductEntryMetadata(key)).length > 4 || entries.length > 24)
    throw new BadRequestException('Phân loại chỉ có tối đa 4 thuộc tính lựa chọn.');
  const cleaned: Record<string, string> = {};
  for (const [key, value] of entries) {
    if (!/^[\p{L}][\p{L}\p{N}_ /().-]{0,59}$/u.test(key) || typeof value !== 'string' || value.trim().length > (isProductEntryMetadata(key) ? limits[key] : 80))
      throw new BadRequestException('Thuộc tính phân loại không hợp lệ.');
    if (key==='entryPolicySnapshot') continue; // Always supplied by server after validation.
    if (value.trim()) cleaned[key] = value.trim();
  }
  const hasParcel = PACKAGE_FIELDS.some(key => cleaned[key] !== undefined);
  if (hasParcel || cleaned.shippingMode) {
    if (cleaned.shippingMode && !['COMMON', 'PER_VARIANT'].includes(cleaned.shippingMode))
      throw new BadRequestException('Chế độ đóng gói không hợp lệ.');
    assertProductPackageComplete(Object.fromEntries(PACKAGE_FIELDS.map(key => [key, cleaned[key] ? Number(cleaned[key]) : null])));
  }
  return cleaned;
}
