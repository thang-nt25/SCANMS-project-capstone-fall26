import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import api from '../../services/api';

export type CategoryCheck = {status:'BLOCK'|'MATCH'|'REVIEW';message:string;suggestion?:string};

// Only unambiguous names are blocked locally. The API handles full content and AI review.
const industries = [
  { name:'Điện tử & Gia dụng thông minh', category:/dien tu|gia dung|cong nghe|thiet bi|smart|living|electronics/,
    title:/\b(do dien tu|thiet bi dien tu|dien thoai|iphone\s*\d*|smartphone|laptop|macbook|may tinh|tai nghe|loa bluetooth|sac du phong|pin du phong|ban phim|noi chien|noi com dien|robot hut bui|may hut bui|tu lanh|may giat|tivi|smart tv)\b/ },
  { name:'Mỹ phẩm & Chăm sóc da', category:/my pham|cham soc|trang diem|skincare|beauty|cosmetics/,
    title:/\b(my pham|serum|kem (duong|chong nang|nen|tri mun|mat)|sua (rua mat|tam|duong the)|toner|nuoc tay trang|son (moi|li|duong|kem)|mascara|phan (phu|nen|trang diem)|dau goi|mat na (giay|duong da)|skincare|sunscreen|cleanser|lipstick)\b/ },
  { name:'Dinh dưỡng & Sức khỏe', category:/suc khoe|dinh duong|thuc pham|nutrition|health/,
    title:/\b(thuc pham (chuc nang|bo sung)|vien (uong|nang|nen|sui)|dau ca|men vi sinh|bot protein|whey protein|sua bot|nuoc uong collagen|omega 3|supplements?)\b/ },
  { name:'Thời trang & Đồ thể thao', category:/thoi trang|do tap|the thao|apparel|activewear|fashion/,
    title:/\b(thoi trang|quan ao|ao (thun|so mi|khoac|polo|phong|the thao|dai)|quan (jeans?|kaki|short|tay|the thao)|giay (chay bo|the thao|cao got|sneaker)|chan vay|tui xach|hoodie|sneakers?|t shirt|leggings?)\b/ },
];
const normalize = (s:string) => s.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'')
  .replace(/đ/g,'d').replace(/[\u200b-\u200d\ufeff]/g,'').replace(/[^a-z0-9]+/g,' ').trim();

function localMismatch(title:string, categoryName?:string|null):CategoryCheck|undefined {
  if(!title || !categoryName)return;
  const text=normalize(title);
  if(/\b(may (rua mat|massage|cham soc da|xong mat|day tinh chat|triet long)|ban chai dien|dong ho (thong minh|the thao)|smartwatch|mat na led|facial cleanser device)\b/.test(text))return;
  const found=industries.filter(item=>item.title.test(text));
  const expected=industries.filter(item=>item.category.test(normalize(categoryName)));
  if(found.length===1 && expected.length===1 && found[0]!==expected[0]){
    return {status:'BLOCK',message:`Sản phẩm thuộc ngành ${found[0].name}, khác ngành ${categoryName} của cửa hàng. Hãy kiểm tra lại tên sản phẩm.`};
  }
}

export function useCategoryCheck(title:string,categoryName?:string|null,productGroup?:string|null,description?:string){
  const mismatch=localMismatch(title,categoryName);
  const payload=!mismatch && title.trim() && categoryName ? JSON.stringify({
    title:title.trim().slice(0,255),categoryName,productGroup:productGroup?.slice(0,100),description:description?.slice(0,600)
  }) : '';
  const [last,setLast]=useState<{payload:string;result?:CategoryCheck}>();
  useEffect(()=>{
    if(!payload)return;
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      try{
        const response:any=await api.post('/products/category-check',JSON.parse(payload),{signal:controller.signal,timeout:5000});
        const result=response?.data??response;
        if(!controller.signal.aborted)setLast({payload,result});
      }catch{
        // The server still validates the submitted product if live preview is unavailable.
        if(!controller.signal.aborted)setLast({payload});
      }
    },180);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[payload]);
  return {checking:Boolean(payload && last?.payload!==payload),result:mismatch ?? (last?.payload===payload?last.result:undefined)};
}

export function CategoryWarning({check}:{check?:CategoryCheck}){
  if(!check?.message||check.status==='MATCH')return null;
  const blocked=check.status==='BLOCK';
  return <div id="product-category-warning" role={blocked?'alert':'status'}
    className={`mt-1.5 flex items-start gap-1.5 text-xs leading-5 ${blocked?'text-[#B91C1C]':'text-[#805B27]'}`}>
    <AlertTriangle className="mt-0.5 shrink-0" size={15} aria-hidden/>
    <span>{check.message}{check.suggestion&&<strong className="block">AI gợi ý ngành {check.suggestion}</strong>}</span>
  </div>;
}
