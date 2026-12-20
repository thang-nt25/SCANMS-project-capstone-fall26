import { cleanProductEntryAttributes, isProductEntryMetadata, publicVariantAttributes } from './product-entry-attributes';

describe('product entry metadata and per-SKU parcels', () => {
  const parcel = {shippingMode:'PER_VARIANT',packageWeight:'250',packageLength:'15',packageWidth:'10',packageHeight:'5'};
  it('preserves notification, shelf life, OCR source and parcel alongside options', () => {
    const input = {volume:'100 ml',shelfLife:'36 tháng',notificationNumber:'123/CBMP',keyActives:'Panthenol',
      ...parcel,labelReadText:'Xuất xứ: Hàn Quốc',labelReadImage:'/api/products/evidence/images/12345678-1234-4234-8234-123456789abc'};
    expect(cleanProductEntryAttributes(input)).toEqual(input);
    expect(isProductEntryMetadata('packageWeight')).toBe(true);
    expect(isProductEntryMetadata('volume')).toBe(false);
  });
  it.each([{...parcel,packageWeight:'1.5'}, {...parcel,packageHeight:'151'}, {...parcel,packageWidth:''}, {...parcel,packageWeight:'Infinity'}])('rejects invalid SKU parcel %o', input => {
    expect(() => cleanProductEntryAttributes(input)).toThrow();
  });
  it('continues to limit actual options and metadata size', () => {
    expect(() => cleanProductEntryAttributes({a:'1',b:'2',c:'3',d:'4',e:'5'})).toThrow();
    expect(() => cleanProductEntryAttributes({notificationNumber:'a'.repeat(101)})).toThrow();
    expect(() => cleanProductEntryAttributes({labelReadText:'a'.repeat(8001)})).toThrow();
    expect(() => cleanProductEntryAttributes({constructor:'a'.repeat(81)})).toThrow();
  });
  it('does not expose private OCR sources or reviewer notes in public attributes', () => {
    expect(publicVariantAttributes({volume:'50 ml',shelfLife:'36 tháng',labelReadText:'Private source',labelReadImage:'/api/products/evidence/images/private',labelReadName:'nhan.jpg',labelReviewNote:'Internal note',entryPolicySnapshot:'Private policy snapshot'})).toEqual({volume:'50 ml',shelfLife:'36 tháng'});
  });
  it('keeps legacy option-only SKUs editable without fabricating physical dimensions', () => {
    expect(cleanProductEntryAttributes({volume:'50 ml'})).toEqual({volume:'50 ml'});
  });
});
