import { BadRequestException } from '@nestjs/common';
export type ProductLabelField = 'title' | 'origin' | 'ingredients' | 'labelInfo' | 'notificationNumber' | 'shelfLife';
export type ProductLabelValues = Partial<Record<ProductLabelField, string>>;

/** Extract only text actually present on the label; missing fields stay empty. */
export function extractProductLabel(text: string): ProductLabelValues {
  const clean = text.normalize('NFC').replace(/\r/g, '').trim();
  const lines = clean.split('\n').map(line => line.trim()).filter(Boolean);
  const fold = (value:string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[đĐ]/g,letter=>letter==='đ'?'d':'D');
  const folded = fold(clean);
  // OCR often drops individual Vietnamese accents. Match labels without accents,
  // while preserving the original recognized value rather than rewriting facts.
  const capture = (pattern:RegExp) => {
    const match=folded.match(pattern);
    return match?.[1] ? clean.slice(match.index!+match[0].length-match[1].length,match.index!+match[0].length).trim() : undefined;
  };
  const out: ProductLabelValues = {};
  const name = lines.find(line => /^(?:ten san pham|product name)\s*:/i.test(fold(line)));
  if (name) out.title = name.replace(/^[^:]+:\s*/, '').slice(0, 255);
  else {
    const product = lines.find(line => /^(?:sua rua mat|kem duong|serum|kem chong nang|nuoc can bang|ao |quan )/i.test(fold(line)));
    if (product) out.title = product.slice(0, 255);
  }
  const country = capture(/(?:xuat xu|san xuat tai|made in)\s*[:：-]?\s*([^\n.;]+)/i);
  if (country) {
    const countries: [RegExp, string][] = [[/^(?:south korea|korea|hàn quốc)$/i,'Hàn Quốc'],[/^(?:vietnam|viet nam|việt nam)$/i,'Việt Nam'],[/^(?:japan|nhật bản)$/i,'Nhật Bản'],[/^(?:france|pháp)$/i,'Pháp'],[/^(?:germany|đức)$/i,'Đức'],[/^(?:china|trung quốc)$/i,'Trung Quốc']];
    out.origin = countries.find(([pattern]) => pattern.test(country))?.[1] || country.slice(0,100);
  }
  const ingredients = capture(/(?:thanh\s*phan|ingredients)\s*[:：]\s*([\s\S]+?)(?=\n\s*(?:huong dan|cach dung|bao quan|luu y|xuat xu|san xuat|dung tich|net\b|made in|directions|storage|warning)|$)/i);
  if (ingredients) out.ingredients = ingredients.replace(/\n+/g, ' ').slice(0,4000);
  const instructions = lines.filter(line => /^(?:huong dan|cach dung|bao quan|luu y|directions|storage|warning)\s*[:：]/i.test(fold(line)));
  if (instructions.length) out.labelInfo = instructions.join('\n').slice(0,4000);
  const notification = capture(/(?:so cong bo|so tiep nhan|notification no\.?)[\s:：]+([^\n]+)/i);
  if (notification) out.notificationNumber = notification.slice(0,100);
  const shelfLife = capture(/(?:han su dung|han dung|shelf life)\s*[:：]\s*([^\n]+)/i);
  if (shelfLife) out.shelfLife = shelfLife.slice(0,200);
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
