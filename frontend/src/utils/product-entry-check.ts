export const parcelKeys = ['packageWeight', 'packageLength', 'packageWidth', 'packageHeight'] as const;

export function parcelIssues(parcel: Record<string, unknown>, label: string) {
  const labels = ['Cân nặng', 'Dài', 'Rộng', 'Cao'];
  return parcelKeys.flatMap((key, index) => {
    const value = Number(parcel[key]);
    const max = index === 0 ? 30000 : 150;
    return Number.isInteger(value) && value >= 1 && value <= max ? [] :
      [`${label}: ${labels[index]} phải là số nguyên từ 1 đến ${max} ${index === 0 ? 'g' : 'cm'}.`];
  });
}

/** Preserve explicit measurements for every SKU, including when shared measurements change. */
export function productEntryAttributes(metadata: {shelfLife: string; notificationNumber: string; keyActives: string;
  labelReadText: string; labelReadImage: string; labelReadName: string; labelReviewNote: string},
  parcel: Record<string, unknown>, common: boolean): Record<string, string> {
  return {...Object.fromEntries(Object.entries(metadata).map(([key, value]) => [key, value.trim()])),
    shippingMode: common ? 'COMMON' : 'PER_VARIANT',
    ...Object.fromEntries(parcelKeys.map(key => [key, String(parcel[key] ?? '')]))};
}

export function compareLabelValues(recognized: Partial<Record<string, string>>, entered: Partial<Record<string, string>>) {
  const normalize = (value = '') => value.normalize('NFC').toLocaleLowerCase('vi-VN').replace(/\s+/g, ' ').trim();
  return ['title','origin','ingredients','labelInfo','notificationNumber','shelfLife'].map(field=>{
    const value=recognized[field]?.trim()||'', input=entered[field]?.trim()||'';
    return {field,recognized:value,entered:input,status:!value?'UNREAD' as const:!input?'MISSING' as const:normalize(value)===normalize(input)?'MATCH' as const:'DIFFERENT' as const};
  });
}
