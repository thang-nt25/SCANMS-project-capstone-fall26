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

/** Extract only text actually present on the label; missing fields stay empty. */
export function extractProductLabel(text: string): ProductLabelValues {
  const clean = text.normalize('NFC').replace(/\r/g, '').trim();
  const lines = clean.split('\n').map(line => line.trim()).filter(Boolean);
  const fold = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, letter => letter === 'đ' ? 'd' : 'D');
  const folded = fold(clean);
  // OCR often drops individual Vietnamese accents. Match labels without accents,
  // while preserving the original recognized value rather than rewriting facts.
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
  // Split at section headings, including headings printed on a line of their own or with OCR pipe noise.
  // Use offsets in the accent-folded text only to locate the original label text.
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

export function productDescriptionFromFacts(facts: {title: string; origin?:string; ingredients?:string; labelInfo?:string}) {
  return [facts.title.trim(), facts.origin?.trim() && `Xuất xứ: ${facts.origin.trim()}.`, facts.ingredients?.trim() && `Thành phần / cấu tạo: ${facts.ingredients.trim()}`, facts.labelInfo?.trim() && `Hướng dẫn & bảo quản: ${facts.labelInfo.trim()}`].filter(Boolean).join('\n');
}
