import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../src/utils/product-highlight-options.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
const { productHighlightOptions, findWrittenProductHighlights, ingredientSuggestions, cosmeticHints, cosmeticGroupHints } = await import(`data:text/javascript,${encodeURIComponent(compiled)}`);

test('title and image hints distinguish generic names from named ingredients',()=>{
  const {presets}=productHighlightOptions('Mỹ phẩm');
  assert.deepEqual(cosmeticHints('Serum',presets),[]);
  assert.ok(cosmeticGroupHints('Serum','').includes('Vitamin C'));
  assert.deepEqual(cosmeticHints('Serum Niacinamide 10% không chứa Retinol',presets),['Niacinamide 10%']);
  assert.deepEqual(cosmeticHints('VITAMIN A\nCeramide NP',presets),['Ceramide NP','VITAMIN A']);
});

test('cosmetic choices require a complete ingredient name and preserve stated concentrations',()=>{
  const {presets}=productHighlightOptions('Mỹ phẩm');
  assert.deepEqual(ingredientSuggestions('',presets),[]);
  assert.deepEqual(ingredientSuggestions('Nước, glycerin, chiết xuất hoa cúc.',presets),['Glycerin']);
  assert.deepEqual(ingredientSuggestions('INCI: Ceramide NP, Allantoin 0,5%, Niacinamide 5%, glycerin, Glycerin',presets),
    ['Ceramide NP','Allantoin 0,5%','Niacinamide 5%','Glycerin']);
  assert.deepEqual(ingredientSuggestions('Không chứa Retinol, Vitamin C. Panthenol-free, Glycerin Stearate, proretinol',presets),[]);
});

test('offers highlights appropriate to each store industry', () => {
  const beauty = productHighlightOptions('Mỹ phẩm & Chăm sóc da chuyên sâu');
  const fashion = productHighlightOptions('Thời trang & Phụ kiện');
  const electronics = productHighlightOptions('Thiết bị điện tử & Phụ kiện');
  const health = productHighlightOptions('Dinh dưỡng, Thảo mộc & Sức khỏe thiên nhiên');
  assert.equal(beauty.label, 'Hoạt chất nổi bật');
  assert.equal(fashion.label, 'Chất liệu');
  assert.equal(electronics.label, 'Đặc tính nổi bật');
  assert.equal(health.label, 'Thành phần nổi bật');
  assert.ok(fashion.presets.includes('Cotton'));
  assert.ok(electronics.presets.includes('Bluetooth'));
  assert.ok(!fashion.presets.includes('Retinol'));
  assert.ok(!electronics.presets.includes('Panthenol'));
});

test('unknown industries allow free entry without irrelevant ingredient suggestions', () => {
  assert.deepEqual(productHighlightOptions('Ngành khác').presets, []);
  assert.equal(findWrittenProductHighlights('Panthenol', []), '');
});

test('extracts only explicitly written names and keeps a written concentration', () => {
  const presets = productHighlightOptions('Mỹ phẩm').presets;
  assert.equal(findWrittenProductHighlights('Panthenol 5%, niacinamide 10% và nước', presets), 'Panthenol 5%, niacinamide 10%');
  assert.equal(findWrittenProductHighlights('Glycerin, Panthenol 0,5%', presets), 'Panthenol 0,5%, Glycerin');
  assert.equal(findWrittenProductHighlights('Ảnh tuýp sữa rửa mặt màu trắng', presets), '');
  assert.equal(findWrittenProductHighlights('proretinol', presets), '');
  assert.equal(findWrittenProductHighlights('Không chứa Retinol. Niacinamide 5%', presets), 'Niacinamide 5%');
  assert.equal(findWrittenProductHighlights('Retinol-free, without Panthenol', presets), '');
});

test('does not carry cosmetic highlights into another industry', () => {
  assert.equal(findWrittenProductHighlights('Panthenol, Cotton', productHighlightOptions('Thời trang').presets), 'Cotton');
  assert.equal(findWrittenProductHighlights('Wi-Fi và Bluetooth', productHighlightOptions('Điện tử').presets), 'Wi-Fi, Bluetooth');
});
