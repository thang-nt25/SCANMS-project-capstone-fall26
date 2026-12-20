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
  // Split at section headings, including headings printed on a line of their own.
  // Use offsets in the accent-folded text only to locate the original label text.
  const headings = /(?:^|[\s•|])((?:thanh\s*phan(?: san pham)?|ingredients?|inci)|(?:huong dan(?: su dung)?(?: (?:va|&) bao quan)?|cach (?:su )?dung|hdsd|bao quan|luu y|canh bao|directions?(?: for use)?|how to use|usage|storage(?: instructions)?|warnings?|caution)|(?:xuat xu|san xuat(?: tai| boi)?|dung tich|khoi luong|net(?: wt)?|made in|manufacturer|distributed by|so cong bo|so tiep nhan|han su dung|han dung|shelf life|hsd|nsx|exp|mfg|so lo|batch|cong dung|dia chi|don vi|nha san xuat|phan phoi|thuong hieu))(?=[ \t]*[:：]|\s*\n|$)/gi;
  const sections = [...folded.matchAll(headings)];
  const ingredients: string[] = [];
  const instructions: string[] = [];
  for (const [index, match] of sections.entries()) {
    const start = match.index! + match[0].length;
    const title = match[1];
    const value = clean.slice(start, sections[index+1]?.index ?? clean.length)
      .replace(/^[ \t]*[:：]?\s*/, '')
      .split(/\n\s*(?:(?:made in|net wt|exp|mfg|hsd|nsx|sản xuất|xuất xứ|dung tích|khối lượng)\b|[^:\n]{2,40}[:：])/iu)[0]
      .replace(/\s*\n\s*/g,' ').trim();
    if (!value) continue;
    if (/^(?:thanh|ingredients?|inci)/i.test(title)) ingredients.push(value);
    else if (/^(?:huong|cach|hdsd|bao quan|luu y|canh bao|direction|how|usage|storage|warning|caution)/i.test(title))
      instructions.push(clean.slice(start-title.length,start) + ': ' + value);
  }
  if (ingredients.length) out.ingredients = [...new Set(ingredients)].join('\n').slice(0,4000);
  if (instructions.length) out.labelInfo = [...new Set(instructions)].join('\n').slice(0,4000);
  const notification = capture(/(?:so cong bo|so tiep nhan|notification no\.?)[\s:：]+([^\n]+)/i);
  if (notification) out.notificationNumber = notification.slice(0,100);
  const shelfLife = capture(/(?:han su dung|han dung|shelf life)\s*[:：]\s*([^\n]+)/i);
  if (shelfLife) out.shelfLife = shelfLife.slice(0,200);
  return out;
}

export function productDescriptionFromFacts(facts: {title: string; origin?:string; ingredients?:string; labelInfo?:string}) {
  return [facts.title.trim(), facts.origin?.trim() && `Xuất xứ: ${facts.origin.trim()}.`, facts.ingredients?.trim() && `Thành phần / cấu tạo: ${facts.ingredients.trim()}`, facts.labelInfo?.trim() && `Hướng dẫn & bảo quản: ${facts.labelInfo.trim()}`].filter(Boolean).join('\n');
}
