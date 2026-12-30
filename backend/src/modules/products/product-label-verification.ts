import { BadRequestException } from '@nestjs/common';
export type ProductLabelField = 'title' | 'origin' | 'ingredients' | 'labelInfo' | 'notificationNumber' | 'shelfLife';
export type ProductLabelValues = Partial<Record<ProductLabelField, string>>;

const ORIGIN_COUNTRIES: [RegExp, string][] = [
  [/^(?:south korea|korea|republic of korea|han quoc|hàn quốc)$/i, 'Hàn Quốc'],
  [/^(?:vietnam|viet nam|việt nam)$/i, 'Việt Nam'],
  [/^(?:japan|nhat ban|nhật bản)$/i, 'Nhật Bản'],
  [/^(?:france|phap|pháp)$/i, 'Pháp'],
  [/^(?:germany|duc|đức)$/i, 'Đức'],
  [/^(?:china|trung quoc|trung quốc)$/i, 'Trung Quốc'],
  [/^(?:thailand|thai lan|thái lan)$/i, 'Thái Lan'],
  [/^(?:usa|u\.s\.a\.?|united states|my|mỹ|hoa ky|hoa kỳ)$/i, 'Mỹ'],
  [/^(?:uk|u\.k\.?|united kingdom|england|anh)$/i, 'Anh'],
  [/^(?:australia|uc|úc)$/i, 'Úc'],
  [/^(?:italy|italia|y|ý)$/i, 'Ý'],
  [/^(?:spain|tay ban nha|tây ban nha)$/i, 'Tây Ban Nha'],
  [/^(?:switzerland|thuy si|thụy sĩ)$/i, 'Thụy Sĩ'],
  [/^(?:taiwan|dai loan|đài loan)$/i, 'Đài Loan'],
  [/^(?:singapore)$/i, 'Singapore'],
  [/^(?:malaysia)$/i, 'Malaysia'],
  [/^(?:india|an do|ấn độ)$/i, 'Ấn Độ'],
];

/** Keep in sync with frontend/src/utils/product-label.ts. Extract only text present on the label. */
export function extractProductLabel(text: string): ProductLabelValues {
  const clean = text.normalize('NFC').replace(/\r/g, '').trim();
  const lines = clean.split('\n').map(line => line.trim()).filter(Boolean);
  const fold = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, letter => letter === 'đ' ? 'd' : 'D');
  const folded = fold(clean);
  const capture = (pattern: RegExp) => {
    const match = folded.match(pattern);
    return match?.[1] ? clean.slice(match.index! + match[0].length - match[1].length, match.index! + match[0].length).trim() : undefined;
  };
  const out: ProductLabelValues = {};
  const name = lines.find(line => /^(?:ten san pham|product name)\s*[:：-]/i.test(fold(line)));
  if (name) out.title = name.replace(/^[^:：-]+[:：-]\s*/, '').slice(0, 255);
  else {
    const product = lines.find(line => /^(?:sua rua mat|kem duong|serum|kem chong nang|nuoc can bang|toner|mat na|tra |vien uong|gel |dau goi|xit |ao |quan )/i.test(fold(line)));
    if (product) out.title = product.slice(0, 255);
  }
  const country = capture(/(?:xuat xu|san xuat tai|made in|origin)\s*[:：-]?\s*([^\n.;]+)/i);
  if (country) {
    const cleanedCountry = country.replace(/[|•_—-]+/g, ' ').replace(/\s+/g, ' ').trim();
    const foldedCountry = fold(cleanedCountry);
    const matchedOrigin = ORIGIN_COUNTRIES.find(([pattern]) => pattern.test(foldedCountry));
    const prefixOrigin = !matchedOrigin
      ? ORIGIN_COUNTRIES.find(([pattern]) => {
          const core = pattern.source.replace(/^\^\(\?:/, '').replace(/\)\$$/, '');
          return new RegExp(`^(?:${core})(?:\\s+(?:\\d{1,2}|[a-z]{1,3}))?$`, 'i').test(foldedCountry);
        })
      : undefined;
    out.origin = matchedOrigin?.[1] || prefixOrigin?.[1] || cleanedCountry.slice(0, 100);
  }
  const headings = /(?:^|[\s•|])((?:thanh\s*phan(?: san pham)?|ingredients?|inci)|(?:huong dan(?: su dung)?(?: (?:va|&) bao quan)?|cach (?:su )?dung|hdsd|bao quan|luu y|canh bao|directions?(?: for use)?|how to use|usage|storage(?: instructions)?|warnings?|caution)|(?:xuat xu|san xuat(?: tai| boi)?|dung tich|khoi luong|net(?: wt)?|made in|origin|manufacturer|distributed by|so cong bo|so tiep nhan|so dksp|notification no\.?|registration no\.?|han su dung|han dung|shelf life|hsd|nsx|exp|mfg|so lo|batch|cong dung|dia chi|don vi|nha san xuat|phan phoi|thuong hieu))(?=[ \t]*[:：|]|\s*\n|$)/gi;
  const sections = [...folded.matchAll(headings)];
  const ingredients: string[] = [];
  const instructions: string[] = [];
  for (const [index, match] of sections.entries()) {
    const start = match.index! + match[0].length;
    const title = match[1];
    const value = clean.slice(start, sections[index + 1]?.index ?? clean.length)
      .replace(/^[ \t]*[:：|]?\s*/, '')
      .split(/(?:\n\s*|\s*\|\s*)(?:(?:made in|origin|net wt|exp|mfg|hsd|nsx|sản xuất|xuất xứ|dung tích|khối lượng|số công bố|số tiếp nhận|số đksp|notification|hạn sử dụng|hạn dùng|shelf life)\b|[^:\n|]{2,40}[:：])/iu)[0]
      .replace(/\s*\n\s*/g, ' ').replace(/\s*[|—]+\s*$/g, '').trim();
    if (!value) continue;
    if (/^(?:thanh|ingredients?|inci)/i.test(title)) ingredients.push(value);
    else if (/^(?:huong|cach|hdsd|bao quan|luu y|canh bao|direction|how|usage|storage|warning|caution)/i.test(title)) {
      const headingLabel = clean.slice(start - title.length, start).trim();
      instructions.push(`${headingLabel}: ${value}`);
    }
  }
  if (ingredients.length) out.ingredients = [...new Set(ingredients)].join('\n').slice(0, 4000);
  if (instructions.length) out.labelInfo = [...new Set(instructions)].join('\n').slice(0, 4000);
  const notification = capture(/(?:so cong bo|so tiep nhan|so dksp|notification no\.?|registration no\.?)(?:\s*[:：-]\s*|\s+)([^\n|]+)/i);
  if (notification) {
    const codeMatch = notification.match(/[A-Z0-9][A-Z0-9/_.-]{3,}/i);
    out.notificationNumber = (codeMatch ? codeMatch[0] : notification).replace(/[.,;|—-]+$/, '').slice(0, 100);
  }
  const shelfLife = capture(/(?:^|[\s•|])(?:han su dung|han dung|shelf life|hsd|exp)(?:\s*[:：-]\s*|\s+)([^\n|]{3,})/i);
  if (shelfLife) out.shelfLife = shelfLife.replace(/\s*[|—]+\s*$/g, '').trim().slice(0, 200);
  return out;
}


export const labelFields=['title','origin','ingredients','labelInfo','notificationNumber','shelfLife'] as const;
export function productLabelAssessment(product:any,variants:any[]=product.variants||[]) {
  const normalize=(value:string)=>value.normalize('NFC').toLocaleLowerCase('vi-VN').replace(/\s+/g,' ').trim();
  return variants.map(variant=>{
    const attrs=variant.attributes||{}, recognized=extractProductLabel(attrs.labelReadText||'');
    return {sku:variant.sku,sourceImage:attrs.labelReadImage||null,rawText:attrs.labelReadText||'',shopNote:attrs.labelReviewNote||'',fields:labelFields.map(field=>{
      const entered=String(['notificationNumber','shelfLife'].includes(field)?attrs[field]||'':product[field]||'').trim();
      const text=recognized[field]?.trim()||'';
      return {field,entered,recognized:text,status:!text?'UNREAD':!entered?'MISSING':normalize(text)===normalize(entered)?'MATCH':'DIFFERENT'};
    })};
  });
}
export function assertLabelSubmission(product:any,variants:any[]) {
  for(const assessment of productLabelAssessment(product,variants)) {
    if(assessment.rawText&&!assessment.sourceImage)throw new BadRequestException('Văn bản OCR cần có ảnh nhãn nguồn.');
    if(assessment.fields.some(field=>['DIFFERENT','MISSING'].includes(field.status))&&!assessment.shopNote.trim())
      throw new BadRequestException('Thông tin khác văn bản OCR: bổ sung giải thích đối chiếu trước khi gửi duyệt.');
  }
}
export function reviewProductLabel(product:any,checks:any[]) {
  const assessments=productLabelAssessment(product);
  const fields=labelFields.map(field=>{
    const values=assessments.map(item=>item.fields.find(value=>value.field===field)?.entered).filter(Boolean);
    return {field,declared:values.length?values:[String(product[field]||'')],...checks.find(check=>check.field===field)};
  });
  if (checks.length !== labelFields.length || fields.some(item => !['CONFIRMED','NOT_APPLICABLE'].includes(item.result)))
    throw new BadRequestException('Chọn kết luận cho đủ 6 mục đối chiếu.');
  if (fields.some(item => item.note?.length > 1000))
    throw new BadRequestException('Ghi chú không được vượt quá 1.000 ký tự.');
  if (fields.some(item => item.result === 'NOT_APPLICABLE' && (item.note?.trim().length ?? 0) < 3))
    throw new BadRequestException('Nhập lý do ít nhất 3 ký tự cho mục “Không áp dụng”.');
  return {assessments,fields};
}
