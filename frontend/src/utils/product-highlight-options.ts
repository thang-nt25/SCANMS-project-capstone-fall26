export interface ProductHighlightOptions {
  fromIngredients?: boolean;
  label: string;
  placeholder: string;
  presets: readonly string[];
}

export function productHighlightOptions(category: string): ProductHighlightOptions {
  if (/mỹ phẩm|chăm sóc da|trang điểm|làm đẹp|cơ thể|chăm sóc tóc|skincare|cosmetic/i.test(category)) {
    return {
      label: 'Hoạt chất nổi bật', placeholder: 'Chọn hoặc nhập hoạt chất…',
      fromIngredients: true,
      presets: ['Panthenol', 'Niacinamide', 'Hyaluronic Acid', 'Glycerin', 'Ceramide', 'Salicylic Acid', 'Vitamin C', 'Vitamin B5', 'Retinol', 'Zinc PCA', 'Chiết xuất rau má',
        'Allantoin', 'Sodium Hyaluronate', 'Ascorbic Acid', 'Ceramide NP', 'Ceramide AP', 'Ceramide EOP',
        'Centella Asiatica Extract', 'Tocopherol', 'Azelaic Acid', 'Glycolic Acid', 'Lactic Acid', 'Squalane', 'Bakuchiol', 'Tranexamic Acid', 'Alpha-Arbutin',
        'Vitamin A', 'Vitamin E', 'Zinc Oxide', 'Titanium Dioxide', 'Collagen'],
    };
  }
  if (/thời trang|quần áo|may mặc|activewear|apparel|fashion/i.test(category)) {
    return {
      label: 'Chất liệu', placeholder: 'Chọn hoặc nhập chất liệu…',
      presets: ['Cotton', 'Polyester', 'Nylon', 'Spandex', 'Elastane', 'Linen', 'Viscose', 'Denim', 'Len', 'Lụa'],
    };
  }
  if (/thực phẩm|dinh dưỡng|sức khỏe|thảo mộc|nutrition|health/i.test(category)) {
    return {
      label: 'Thành phần nổi bật', placeholder: 'Chọn hoặc nhập thành phần…',
      presets: ['Vitamin C', 'Vitamin D3', 'Vitamin B12', 'Canxi', 'Kẽm', 'Magie', 'Omega-3', 'Chất xơ', 'Protein'],
    };
  }
  if (/điện tử|thiết bị|gia dụng|smart|electronic/i.test(category)) {
    return {
      label: 'Đặc tính nổi bật', placeholder: 'Chọn hoặc nhập đặc tính…',
      presets: ['Wi-Fi', 'Bluetooth', 'USB-C', 'Sạc nhanh', 'Điều khiển từ xa', 'Hẹn giờ', 'Cảm biến chuyển động'],
    };
  }
  return { label: 'Đặc tính nổi bật', placeholder: 'Nhập đặc tính của sản phẩm…', presets: [] };
}

export function cosmeticHints(text:string, presets:readonly string[]) {
  const positive = text.normalize('NFC').split(/[;\n]|\.\s+/)
    .map(line=>line.split(/(?:không\s+(?:có|chứa|bổ sung|sử dụng)|\bwithout\b|\bfree of\b|\bno\s+)/iu)[0])
    .join('\n');
  const matches = findWrittenProductHighlights(positive, presets).split(', ').filter(Boolean);
  return matches.filter(item=>!matches.some(other=>other.toLowerCase().startsWith(item.toLowerCase()+' ')))
    .filter(item=>!/^glycerin$/i.test(item) || !/glycerin\s+stearate/i.test(positive));
}

export function cosmeticGroupHints(group:string, title:string) {
  const kind=group.trim() || title;
  if (/serum|tinh chất/iu.test(kind)) return ['Niacinamide','Vitamin C','Hyaluronic Acid'];
  if (/sữa rửa mặt/iu.test(kind)) return ['Glycerin','Panthenol','Salicylic Acid'];
  if (/kem dưỡng/iu.test(kind)) return ['Ceramide','Hyaluronic Acid','Squalane'];
  if (/chống nắng/iu.test(kind)) return ['Zinc Oxide','Titanium Dioxide'];
  if (/toner/iu.test(kind)) return ['Glycerin','Panthenol','Niacinamide'];
  if (/mặt nạ/iu.test(kind)) return ['Hyaluronic Acid','Collagen','Allantoin'];
  return [];
}

// Match complete entries, not partial names or marketing claims. Preserve label order.
export function ingredientSuggestions(ingredients:string, presets:readonly string[]) {
  const known = new Map(presets.map(name=>[name.toLowerCase(),name]));
  const result = new Map<string,string>();
  for(const line of ingredients.normalize('NFC').split(/[;\n]|\.\s+/)) {
    const positive = line.split(/(?:không\s+(?:có|chứa|bổ sung|sử dụng)|\bwithout\b|\bfree of\b|\bno\s+)/iu)[0];
    for(const item of positive.split(/,(?!\d)|[/•]|\s+(?:và|and)\s+/iu)) {
      const text=item.trim().replace(/^(?:thành phần|ingredients|inci)\s*:\s*/iu,'').replace(/\.$/,'').trim();
      const rate=text.match(/\s+(\d+(?:[.,]\d+)?\s*%)$/);
      const name=known.get(text.slice(0,rate?.index).trim().toLowerCase());
      if(name && !result.has(name)) result.set(name,rate ? name+' '+rate[1] : name);
    }
  }
  return [...result.values()];
}

// Suggestions come only from merchant-entered text, never from an uploaded image.
export function findWrittenProductHighlights(source: string, presets: readonly string[]) {
  return presets.flatMap(name => {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = source.match(new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])(?:\\s+\\d+(?:[.,]\\d+)?\\s*%)?`, 'iu'));
    if (!match) return [];
    const position = match.index ?? 0;
    const before = source.slice(Math.max(0, position - 45), position);
    const after = source.slice(position + match[0].length);
    if (/(?:không\s+(?:(?:có|chứa|bổ sung|sử dụng)\s+)?|without\s+|no\s+)$/iu.test(before) || /^\s*[-–]?\s*free\b/iu.test(after)) return [];
    return [match[0]];
  }).join(', ');
}
