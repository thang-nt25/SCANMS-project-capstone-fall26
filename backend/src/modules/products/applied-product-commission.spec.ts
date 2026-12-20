import { appliedProductPolicy, resolveProductCommission, PRODUCT_CATEGORY_POLICY_SCOPE } from './applied-product-commission';
import { DEFAULT_COMMISSION_SETTINGS } from '../commissions/commission-settings';

const snapshot={scope:PRODUCT_CATEGORY_POLICY_SCOPE,version:'v1',categoryCode:'ELECTRONICS',categoryPolicy:{baseRate:4,adminCeilingRate:10,tierMultipliers:{bronze:1,silver:1.08,gold:1.16,diamond:1.25}}};
const attributes={entryPolicySnapshot:JSON.stringify(snapshot)};
describe('applied product commission policies',()=>{
  it('uses the category base and multiplier for new products',()=>{
    expect(resolveProductCommission(attributes,'Kim Cương',DEFAULT_COMMISSION_SETTINGS)).toEqual(expect.objectContaining({baseRate:4,standardRate:5,maxRate:10,multiplier:1.25,tierCode:'diamond',version:'v1'}));
    expect(resolveProductCommission(attributes,'Bạc',DEFAULT_COMMISSION_SETTINGS).standardRate).toBe(4.3);
  });
  it('keeps legacy estimates and products on the existing policy',()=>{
    expect(appliedProductPolicy({entryPolicySnapshot:JSON.stringify({...snapshot,scope:'PRODUCT_ENTRY_ESTIMATE_ONLY'})})).toBeNull();
    expect(resolveProductCommission({},'Kim Cương',DEFAULT_COMMISSION_SETTINGS).standardRate).toBe(13);
  });
  it('retains a saved product policy when later configuration changes',()=>{
    expect(resolveProductCommission(attributes,'Vàng',{...DEFAULT_COMMISSION_SETTINGS,baseRate:15}).standardRate).toBe(4.6);
  });
  it('rejects malformed authoritative rates instead of producing incorrect money',()=>{
    expect(()=>appliedProductPolicy({entryPolicySnapshot:JSON.stringify({...snapshot,categoryPolicy:{...snapshot.categoryPolicy,baseRate:-1}})})).toThrow();
  });
});
