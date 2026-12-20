import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const moduleFrom=async(path)=>import(`data:text/javascript,${encodeURIComponent(ts.transpileModule(readFileSync(new URL(path,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText)}`);
const {extractProductLabel,productDescriptionFromFacts}=await moduleFrom('../src/utils/product-label.ts');
const {productEditorDraftKey,readProductEditorDraft}=await moduleFrom('../src/utils/product-editor-draft.ts');
test('label extraction uses text present on the image and does not invent missing facts',()=>{
  assert.deepEqual(extractProductLabel('SORA\n100 ml'),{});
  assert.deepEqual(extractProductLabel('Tên sản phẩm: Sữa rửa mặt\nXuất xứ: Hàn Quốc\nThành phần: Glycerin, Panthenol\nBảo quản: Nơi khô ráo'),{title:'Sữa rửa mặt',origin:'Hàn Quốc',ingredients:'Glycerin, Panthenol',labelInfo:'Bảo quản: Nơi khô ráo'});
  assert.equal(extractProductLabel('Made in Korea').origin,'Hàn Quốc');
  assert.equal(extractProductLabel('Thành phan: Glycerin, Panthenol\nBảo quan: Nơi khô ráo').ingredients,'Glycerin, Panthenol');
});
test('description assembly preserves facts without adding performance claims',()=>{
  assert.equal(productDescriptionFromFacts({title:'Serum'}),'Serum');
  assert.equal(productDescriptionFromFacts({title:'Serum',ingredients:'Panthenol'}),'Serum\nThành phần / cấu tạo: Panthenol');
});
test('drafts are isolated by account, store and product, and reject malformed state',()=>{
  const key=productEditorDraftKey('u1','s1');
  assert.notEqual(key,productEditorDraftKey('u2','s1'));
  assert.notEqual(key,productEditorDraftKey('u1','s2'));
  assert.notEqual(key,productEditorDraftKey('u1','s1','p1'));
  assert.equal(productEditorDraftKey(undefined,'s1'),null);
  const shape={formTitle:'',formPrice:'',formVariants:[]};
  const storage={getItem:()=>JSON.stringify({version:1,savedAt:'2026-12-10T01:00:00Z',value:{formTitle:'Serum',formPrice:100,formVariants:[]}})};
  assert.equal(readProductEditorDraft(storage,key,shape).value.formTitle,'Serum');
  assert.equal(readProductEditorDraft({getItem:()=>'{broken'},key,shape),null);
  assert.equal(readProductEditorDraft({getItem:()=>JSON.stringify({version:1,savedAt:'2026-12-10T01:00:00Z',value:{formTitle:123,formPrice:100,formVariants:[]}})},key,shape),null);
});

const {parcelIssues,productEntryAttributes,compareLabelValues}=await moduleFrom('../src/utils/product-entry-check.ts');
test('each SKU retains its own physical parcel, shelf life and notification without a price-derived default',()=>{
 const metadata={shelfLife:'36 tháng',notificationNumber:'123/CBMP',keyActives:'',labelReadText:'Xuất xứ: Hàn Quốc',labelReadImage:'/api/products/evidence/images/123',labelReadName:'nhan.jpg',labelReviewNote:''};
 const a=productEntryAttributes(metadata,{packageWeight:200,packageLength:14,packageWidth:9,packageHeight:5},false);
 const b=productEntryAttributes(metadata,{packageWeight:300,packageLength:16,packageWidth:10,packageHeight:6},false);
 assert.equal(a.packageWeight,'200');assert.equal(b.packageWeight,'300');assert.equal(b.notificationNumber,'123/CBMP');assert.equal(a.shelfLife,'36 tháng');
 assert.equal(a.shippingMode,'PER_VARIANT');assert.equal(a.labelReadText,metadata.labelReadText);
 assert.equal(productEntryAttributes(metadata,{packageWeight:250,packageLength:15,packageWidth:10,packageHeight:5},true).shippingMode,'COMMON');
});
test('parcel checks reject fractions, missing measurements and GHN limit violations',()=>{
 const valid={packageWeight:250,packageLength:15,packageWidth:10,packageHeight:5};
 assert.deepEqual(parcelIssues(valid,'GHN'),[]);
 for(const bad of [{packageWeight:1.5},{packageWidth:151},{packageHeight:''},{packageWeight:30001}])assert.ok(parcelIssues({...valid,...bad},'GHN').length>0);
});
test('comparison catches edited facts and never marks unread fields as verified',()=>{
 assert.equal(compareLabelValues({}, {origin:'Việt Nam'}).length,6);
 assert.ok(compareLabelValues({},{}).every(item=>item.status==='UNREAD'));
 const result=compareLabelValues({origin:'Hàn Quốc',ingredients:'Glycerin'}, {origin:'Việt Nam',ingredients:'  GLYCERIN '});
 assert.equal(result.find(item=>item.field==='origin').status,'DIFFERENT');assert.equal(result.find(item=>item.field==='ingredients').status,'MATCH');
 assert.equal(extractProductLabel('Hạn sử dụng: 36 tháng').shelfLife,'36 tháng');
});

test('older saved drafts restore product data before OCR provenance existed',()=>{
 const storage={getItem:()=>JSON.stringify({version:1,savedAt:'2026-12-10T01:00:00Z',value:{formTitle:'Serum'}})};
 assert.deepEqual(readProductEditorDraft(storage,'draft',{formTitle:'',labelReadText:'',labelReadImage:'',labelReadName:'',labelReviewNote:''}).value,{formTitle:'Serum',labelReadText:'',labelReadImage:'',labelReadName:'',labelReviewNote:''});
});

test('keeps multiline directions and storage separate from ingredients and other facts',()=>{
  const result=extractProductLabel('THÀNH PHẦN\nAqua, Glycerin,\nPanthenol\nHướng dẫn sử dụng: Thoa đều\nlên da sạch.\nBảo quản: Nơi khô ráo.\nHạn sử dụng: 24 tháng');
  assert.equal(result.ingredients,'Aqua, Glycerin, Panthenol');
  assert.equal(result.labelInfo,'Hướng dẫn sử dụng: Thoa đều lên da sạch.\nBảo quản: Nơi khô ráo.');
  assert.equal(result.shelfLife,'24 tháng');
  assert.deepEqual(extractProductLabel('Ingredients: Aqua, Niacinamide Directions: Apply daily. Storage: Keep dry.'),{ingredients:'Aqua, Niacinamide',labelInfo:'Directions: Apply daily.\nStorage: Keep dry.'});
  assert.deepEqual(extractProductLabel('Vitamin C 10%'),{});
  assert.deepEqual(extractProductLabel('Thành phần:\nBảo quản: Giữ khô'),{labelInfo:'Bảo quản: Giữ khô'});
});
