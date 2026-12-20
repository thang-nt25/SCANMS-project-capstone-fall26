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
});
