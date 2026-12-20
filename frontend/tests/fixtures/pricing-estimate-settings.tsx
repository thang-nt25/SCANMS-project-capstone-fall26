import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { PricingEstimateSettings } from '../../src/components/product/PricingEstimateSettings';
import { ProductPriceEstimate } from '../../src/components/product/ProductPriceEstimate';
import { getPricingEstimatePolicy, type PricingEstimatePolicy } from '../../src/services/pricing-estimate-policy.service';
import '../../src/index.css';
import '../../src/components/product/product-workspace.css';

function EstimatePreview() {
  const [policy, setPolicy] = useState<PricingEstimatePolicy | null>(null);
  const params = new URLSearchParams(location.search);
  const [price, setPrice] = useState(Number(params.get('price')) || 150000);
  const floor = Number(params.get('floor')) || 100000;
  useEffect(() => { void getPricingEstimatePolicy().then(setPolicy); }, []);
  return <div><p data-current-price>{price}</p><ProductPriceEstimate price={price} floor={floor} policy={policy} name="Phân loại tiêu chuẩn" onUse={setPrice}/></div>;
}
createRoot(document.getElementById('root')!).render(new URLSearchParams(location.search).has('preview') ? <EstimatePreview/> : <PricingEstimateSettings/>);
