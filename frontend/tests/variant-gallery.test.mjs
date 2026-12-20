import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
const compiled = ts.transpileModule(readFileSync(new URL('../src/utils/variant-gallery.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
const { variantGalleryImages, variantGalleryUpdate, VARIANT_GALLERY_KEY } = await import(`data:text/javascript,${encodeURIComponent(compiled)}`);
test('roundtrips five images, preserves cover order and supports legacy cover', () => {
  const images = Array.from({length:5},(_,i)=>`https://example.com/${i}.jpg`);
  const update = variantGalleryUpdate(images);
  assert.equal(update.imageUrl,images[0]);
  assert.deepEqual(variantGalleryImages({imageUrl:update.imageUrl,attributes:{[VARIANT_GALLERY_KEY]:update.galleryAttribute}}),images);
  assert.deepEqual(variantGalleryImages({imageUrl:images[0]}),[images[0]]);
  assert.deepEqual(variantGalleryImages({imageUrl:images[0],attributes:{[VARIANT_GALLERY_KEY]:'invalid'}}),[images[0]]);
});
test('removing all own images keeps the inherited cover out of the private gallery', () => {
  assert.deepEqual(variantGalleryImages({imageUrl:'https://example.com/product-cover.jpg',attributes:{[VARIANT_GALLERY_KEY]:'[]'}}),[]);
});
test('cloning a gallery does not link subsequent edits to its source', () => {
  const original = {attributes:{[VARIANT_GALLERY_KEY]:'["https://example.com/one.jpg","https://example.com/two.jpg"]'}};
  const clone = {...original,attributes:{...original.attributes}};
  clone.attributes[VARIANT_GALLERY_KEY] = variantGalleryUpdate(['https://example.com/other.jpg']).galleryAttribute;
  assert.deepEqual(variantGalleryImages(original),['https://example.com/one.jpg','https://example.com/two.jpg']);
  assert.deepEqual(variantGalleryImages(clone),['https://example.com/other.jpg']);
});
test('deduplicates and limits images, ignores unsafe saved URLs', () => {
  const update = variantGalleryUpdate(Array.from({length:7},(_,i)=>`https://example.com/${i}.jpg`));
  assert.equal(JSON.parse(update.galleryAttribute).length,5);
  assert.deepEqual(variantGalleryImages({attributes:{[VARIANT_GALLERY_KEY]:'["javascript:alert(1)","https://example.com/one.jpg","https://example.com/one.jpg"]'}}),['https://example.com/one.jpg']);
});
