export const VARIANT_GALLERY_KEY = 'variantImageGallery';
export const MAX_VARIANT_IMAGES = 5;

export function variantGalleryImages(variant: { imageUrl?: string | null; attributes?: Record<string, unknown> }): string[] {
  const stored = variant.attributes?.[VARIANT_GALLERY_KEY];
  if (typeof stored === 'string') {
    try {
      const values: unknown = JSON.parse(stored);
      if (Array.isArray(values)) return [...new Set(values.filter((value): value is string => typeof value === 'string' && /^(https?:\/\/|\/)/.test(value)))].slice(0, MAX_VARIANT_IMAGES);
    } catch { /* Legacy records keep their existing cover. */ }
  }
  return variant.imageUrl ? [variant.imageUrl] : [];
}

export function variantGalleryUpdate(images: string[]) {
  const unique = [...new Set(images)].slice(0, MAX_VARIANT_IMAGES);
  return { imageUrl: unique[0] || '', galleryAttribute: JSON.stringify(unique) };
}
