import { checkCategory, previewCategory } from './product-category-check';
import type { ProductSemanticMatcher } from './product-semantic-matcher.service';

describe('shop product category', () => {
  it.each([
    ['Mỹ phẩm & Chăm sóc da','Kem chống nắng SPF50','Laptop'],
    ['Dinh dưỡng & Sức khỏe','Viên uống bổ sung','Áo thun'],
    ['Thời trang & Đồ thể thao','Áo khoác','Serum'],
    ['Điện tử & Gia dụng thông minh','Robot hút bụi','Dầu cá'],
  ])('checks %s', (category, good, bad) => {
    expect(checkCategory(category,{title:good}).status).toBe('MATCH');
    expect(checkCategory(category,{title:bad}).status).toBe('BLOCK');
  });

  it.each(['ĐỒ ĐIỆN TỬ','do-dien tu','iPhone15 Pro','Tai nghe Bluetooth'])('rejects %s', title=>{
    expect(checkCategory('Mỹ phẩm',{title}).status).toBe('BLOCK');
  });

  it.each([{title:'Máy rửa mặt'}, {title:'ABC'}, {title:'Serum',description:'Điện thoại'},
    {title:'Serum',productGroup:'Áo khoác'}, {title:'Kem dưỡng tặng kèm túi xách'}])('flags %j for review', item=>{
    expect(checkCategory('Mỹ phẩm',item).status).toBe('REVIEW');
  });

  it('uses only distinct semantic matches as hints, and tolerates model failure', async()=>{
    const dto={title:'ABC',categoryName:'Mỹ phẩm'};
    const rank=jest.fn().mockResolvedValueOnce({items:[{name:'A',similarity:65},{name:'B',similarity:45}]})
      .mockResolvedValueOnce({items:[{name:'A',similarity:65},{name:'B',similarity:63}]})
      .mockRejectedValueOnce(new Error('offline'));
    const matcher={rank} as unknown as ProductSemanticMatcher;
    expect(await previewCategory(dto,matcher)).toMatchObject({status:'REVIEW',suggestion:'A'});
    for(let i=0;i<2;i++)expect(await previewCategory(dto,matcher)).toEqual(checkCategory(dto.categoryName,dto));
  });
});
