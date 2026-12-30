import { BadRequestException } from '@nestjs/common';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { ENTRY_CATEGORIES, entryCategory, type EntryCategory } from '../commissions/category-commission-policy';
import type { ProductSemanticMatcher } from './product-semantic-matcher.service';

export class CategoryCheckDto {
  @IsString() @MaxLength(255) title!: string;
  @IsString() @MaxLength(255) categoryName!: string;
  @IsOptional() @IsString() @MaxLength(100) productGroup?: string;
  @IsOptional() @IsString() @MaxLength(600) description?: string;
}
type Content = { title?:string|null; productGroup?:string|null; description?:string|null };
const rules: Record<EntryCategory,RegExp> = {
  COSMETICS: /\b(my pham|serum|kem (duong|chong nang|nen|tri mun|mat)|sua (rua mat|tam|duong the)|toner|nuoc tay trang|son (moi|li|duong|kem)|mascara|phan (phu|nen|trang diem)|dau goi|mat na( (giay|duong( da| am)?|phuc hoi|dat set|ngu))?|duong am|phuc hoi da|skincare|sunscreen|cleanser|lipstick)\b/,
  HEALTH: /\b(thuc pham (chuc nang|bo sung)|vien (uong|nang|nen|sui)|dau ca|men vi sinh|bot protein|whey protein|sua bot|nuoc uong collagen|omega 3|supplements?)\b/,
  FASHION: /\b(thoi trang|quan ao|ao (thun|so mi|khoac|polo|phong|the thao|dai)|quan (jean[s]?|kaki|short|tay|the thao)|giay (chay bo|the thao|cao got|sneaker)|chan vay|tui xach|hoodie|sneakers?|t shirt|leggings?)\b/,
  ELECTRONICS: /\b(do dien tu|thiet bi dien tu|dien thoai|iphone\s*\d*|smartphone|laptop|macbook|may tinh|tai nghe|loa bluetooth|sac du phong|pin du phong|ban phim|noi chien|noi com dien|robot hut bui|may hut bui|tu lanh|may giat|tivi|smart tv|air fryer|headphones?|earbuds?)\b/,
};
const crossover = /\b(may (rua mat|massage|cham soc da|xong mat|day tinh chat|triet long)|ban chai dien|dong ho (thong minh|the thao)|smartwatch|mat na led|facial cleanser device)\b/;
const clean=(s?:string|null)=>(s??'').normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/đ/g,'d').replace(/[\u200b-\u200d\ufeff]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const matches=(s:string)=>ENTRY_CATEGORIES.filter(c=>rules[c.code].test(s));

export function checkCategory(category:string|null|undefined,product:Content){
  const expected=entryCategory(category??'');
  const title=clean(product.title);
  const found=matches(title);
  const review=(message:string)=>({status:'REVIEW' as const,message});
  if(!expected)return review('Cần xác minh ngành hàng của cửa hàng.');
  if(crossover.test(title)||found.length>1)return review('Sản phẩm có thể thuộc nhiều ngành. Cần đối chiếu công dụng và nhãn sản phẩm.');
  if(found.length && found[0].code!==expected){
    return {status:'BLOCK' as const,message:'Tên sản phẩm thuộc nhóm '+found[0].name+', khác ngành '+category+' của cửa hàng. Hãy kiểm tra lại tên sản phẩm.'};
  }
  const group=matches(clean(product.productGroup));
  if(group.some(c=>c.code!==expected))return review('Nhóm sản phẩm có dấu hiệu khác ngành. Cần kiểm tra lại nhóm và công dụng.');
  if(!found.length)return review('Chưa xác định được ngành từ tên sản phẩm. Hãy bổ sung loại sản phẩm hoặc công dụng để kiểm duyệt.');
  const description=matches(clean(product.description?.slice(0,600)));
  if(description.length&&!description.some(c=>c.code===expected))return review('Mô tả có dấu hiệu khác ngành với tên sản phẩm. Cần kiểm tra lại nội dung.');
  return {status:'MATCH' as const,message:''};
}

export function assertCategory(category:string|null|undefined,product:Content){
  const result=checkCategory(category,product);
  if(result.status==='BLOCK')throw new BadRequestException(result.message);
}

const examples:Record<EntryCategory,string>={
  COSMETICS:'Mỹ phẩm, serum dưỡng da, trang điểm, làm sạch da và chăm sóc tóc',
  HEALTH:'Dinh dưỡng, thực phẩm bổ sung, viên uống vitamin và chăm sóc sức khỏe',
  FASHION:'Thời trang, quần áo, giày dép, túi xách và đồ thể thao',
  ELECTRONICS:'Đồ điện tử, điện thoại, máy tính, thiết bị điện và gia dụng thông minh',
};
// Semantic similarity is only a hint for reviewers, never an approval or rejection.
export async function previewCategory(dto:CategoryCheckDto,matcher?:ProductSemanticMatcher){
  const check=checkCategory(dto.categoryName,dto);
  if(check.status!=='REVIEW'||!matcher||!dto.title.trim())return check;
  try{
    const text=[dto.title,dto.productGroup,dto.description?.slice(0,240)].filter(Boolean).join(' · ');
    const {items}=await matcher.rank(text,ENTRY_CATEGORIES.map(c=>({name:c.name,title:examples[c.code]})));
    const [first,second]=items;
    if(first && second && first.similarity>=55 && first.similarity-second.similarity>=10)
      return {...check,suggestion:first.name};
  }catch{
    // Keep the manual verification prompt when the local model is unavailable.
  }
  return check;
}
