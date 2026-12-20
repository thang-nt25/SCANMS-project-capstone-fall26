import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {ProductVerificationReview,type VerificationCheck} from '../../src/components/product/ProductVerificationReview';
import '../../src/index.css';import '../../src/components/product/product-verification-review.css';
const product={id:'test-product',title:'Serum A',origin:'Việt Nam',ingredients:'Glycerin',labelInfo:'Bảo quản: Nơi khô ráo',variants:[{sku:'SERUM-1',name:'30 ml',attributes:{notificationNumber:'123/CB',shelfLife:'24 tháng',labelReadText:'Tên sản phẩm: Serum A\nXuất xứ: Việt Nam\nThành phần: Glycerin\nBảo quản: Nơi khô ráo',labelReviewNote:'Đã kiểm tra nhãn phụ.'}}]};
function Fixture(){const [checks,setChecks]=useState<VerificationCheck[]>([]);return <div style={{padding:20,maxWidth:1000,margin:'auto'}}><ProductVerificationReview product={product} checks={checks} onChange={setChecks} readOnly={false}/><output data-checks={JSON.stringify(checks)}/></div>};createRoot(document.getElementById('root')!).render(<Fixture/>);
