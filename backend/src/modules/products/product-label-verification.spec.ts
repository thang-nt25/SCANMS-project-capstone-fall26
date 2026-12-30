import {assertLabelSubmission,productLabelAssessment,reviewProductLabel,labelFields} from './product-label-verification';
describe('label evidence verification',()=>{
 const variant={sku:'S1',attributes:{labelReadText:'Tên sản phẩm: Serum A\nXuất xứ: Việt Nam',labelReadImage:'/proof',labelReviewNote:''}};
 it('always assesses all six fields and distinguishes missing from unread',()=>{
  const rows=productLabelAssessment({title:'Serum A'},[variant])[0].fields;
  expect(rows).toHaveLength(6);expect(rows.find(row=>row.field==='title')?.status).toBe('MATCH');expect(rows.find(row=>row.field==='origin')?.status).toBe('MISSING');expect(rows.find(row=>row.field==='ingredients')?.status).toBe('UNREAD');
 });
 it('cannot bypass disagreement by submitting a browser match flag',()=>{
  expect(()=>assertLabelSubmission({title:'Fake'},[variant])).toThrow('giải thích');
  expect(()=>assertLabelSubmission({title:'Fake'},[{...variant,attributes:{...variant.attributes,labelReviewNote:'OCR đọc sai, xem nhãn phụ.'}}])).not.toThrow();
  expect(()=>assertLabelSubmission({},[{...variant,attributes:{...variant.attributes,labelReadImage:''}}])).toThrow('ảnh nhãn nguồn');
 });
 it('requires each reviewer field, a conclusion and a reason for non-applicable fields',()=>{
  const checks=labelFields.map(field=>({field,result:'CONFIRMED',note:'Đối chiếu ảnh nhãn và chứng từ.'}));
  expect(()=>reviewProductLabel({variants:[variant]},[])).toThrow();
  expect(()=>reviewProductLabel({variants:[variant]},checks.map(()=>checks[0]))).toThrow();
  expect(()=>reviewProductLabel({variants:[variant]},checks.map(check=>({...check,result:'NOT_APPLICABLE',note:''})))).toThrow();
  expect(()=>reviewProductLabel({variants:[variant]},checks.map(check=>({...check,note:''})))).not.toThrow();
  const result=reviewProductLabel({title:'Serum A',variants:[variant]},checks);
  expect(result.fields).toHaveLength(6);expect(result.assessments[0].rawText).toContain('Xuất xứ');
 });
 it('matches upgraded standalone headings, INCI, no-colon HSD/Shelf life, and extended origins',()=>{
  const raw=[
   'Tên sản phẩm: Trà Hoa Cúc Thảo Mộc GreenBio',
   'Made in: Thailand',
   'INCI',
   'Chamomilla Recutita Flower Extract, Aqua',
   'Cách sử dụng',
   'Pha 1 túi lọc với 200ml nước sôi trong 5 phút',
   'Notification No. 4512/2026/DKSP',
   'HSD 24 tháng kể từ NSX',
  ].join('\n');
  const assessment=productLabelAssessment({
   title:'Trà Hoa Cúc Thảo Mộc GreenBio',
   origin:'Thái Lan',
   ingredients:'Chamomilla Recutita Flower Extract, Aqua',
   labelInfo:'Cách sử dụng: Pha 1 túi lọc với 200ml nước sôi trong 5 phút',
  },[{sku:'S2',attributes:{labelReadText:raw,labelReadImage:'/proof',notificationNumber:'4512/2026/DKSP',shelfLife:'24 tháng kể từ NSX'}}])[0].fields;
  expect(assessment.every(row=>row.status==='MATCH')).toBe(true);
 });
 it('strips real-world OCR noise (trailing pipes, stray digits, inline section boundaries)',()=>{
  const noisy=[
   'Product Name: Trà Hoa Cúc Thảo Mộc Hữu Cơ',
   'Made in: Thailand 4',
   '5 Ingredients | Organic Chamomile Flowers 70%, Dried Lemongrass 15%.',
   'Storage: Store in a cool, dry place. | Notification No. 4512/2026/DKSP mà —',
   'Shelf life 18 months |',
  ].join('\n');
  const assessment=productLabelAssessment({
   title:'Trà Hoa Cúc Thảo Mộc Hữu Cơ',
   origin:'Thái Lan',
   ingredients:'Organic Chamomile Flowers 70%, Dried Lemongrass 15%.',
   labelInfo:'Storage: Store in a cool, dry place.',
  },[{sku:'S3',attributes:{labelReadText:noisy,labelReadImage:'/proof',notificationNumber:'4512/2026/DKSP',shelfLife:'18 months'}}])[0].fields;
  expect(assessment.every(row=>row.status==='MATCH')).toBe(true);
 });
});
