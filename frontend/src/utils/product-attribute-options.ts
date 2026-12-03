export interface ProductAttributeOption { name: string; displayName?: string; example?: string; presets: string[] }

export function productAttributeOptions(category: string, fallback: ProductAttributeOption[]): ProductAttributeOption[] {
  if (/mỹ phẩm|chăm sóc da|skincare|cosmetic|serum/i.test(category)) {
    return [
      { name: 'Dung tích', example: '30 ml, 50 ml, 100 ml', presets: ['30 ml', '50 ml', '100 ml', '150 ml'] },
      { name: 'Dòng', displayName: 'Dòng sản phẩm', example: 'Dịu nhẹ, dưỡng ẩm, làm sáng', presets: ['Dịu nhẹ', 'Dưỡng ẩm', 'Làm sáng', 'Kiểm soát dầu'] },
      { name: 'Mùi hương', example: 'Không mùi, hương đào, hoa hồng', presets: ['Không mùi', 'Hương đào', 'Hương trà xanh', 'Hương hoa hồng'] },
      { name: 'Quy cách', displayName: 'Dạng bao bì', example: 'Chai, tuýp, hũ, túi nạp', presets: ['Chai', 'Tuýp', 'Hũ', 'Túi nạp'] },
    ];
  }
  return fallback.filter((item, index, all) => item.name && all.findIndex((other) => other.name === item.name) === index);
}
