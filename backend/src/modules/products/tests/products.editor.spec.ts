jest.mock('../../commissions/commission-settings', () => { const actual = jest.requireActual('../../commissions/commission-settings'); return { ...actual, readCommissionSettings: jest.fn(async () => ({ ...actual.DEFAULT_COMMISSION_SETTINGS, version: 'default', effectiveAt: null })) }; });
import { UserRole } from '@prisma/client';
import { ProductsService } from '../products.service';

describe('Atomic product editor', () => {
  let product: any;
  let conflict: boolean;
  let tx: any;
  let prisma: any;
  let cache: any;
  let service: ProductsService;
  const dto = { title: 'Updated product', stockQuantity: 5, variants: [{
    sku: 'NEW-SKU', name: 'Blue', attributes: { color: 'Blue' }, price: 100000,
    stockQuantity: 5, imageUrl: 'https://example.com/blue.jpg',
  }] };

  it('does not allow different photo galleries to disguise duplicate variant attributes', () => {
    expect(() => (service as any).assertDistinctVariantAttributes([
      { color:'Blue', variantImageGallery:'["https://example.com/one.jpg"]' },
      { color:'Blue', variantImageGallery:'["https://example.com/two.jpg"]' },
    ])).toThrow('Có phân loại trùng tổ hợp thuộc tính');
    expect(() => (service as any).assertDistinctVariantAttributes([
      { color:'Blue', variantImageGallery:'["https://example.com/one.jpg"]' },
      { color:'Red', variantImageGallery:'["https://example.com/one.jpg"]' },
    ])).not.toThrow();
  });

  beforeEach(() => {
    product = { id: 'p1', title: 'Original', price: 100000, storeId: 's1',
      isDeleted: false, moderationStatus: 'APPROVED', sampleGrantedCount: 0, variants: [], mediaAssets: [],
      store: { ownerId: 'owner', isVerified: true, onboardingStatus: 'VERIFIED' } };
    conflict = false;
    tx = {
      auditLog:{findMany:jest.fn(async()=>[])},
      store:{findUnique:jest.fn(async()=>({id:'s1',categoryName:null}))},
      $queryRaw: jest.fn(async () => []),
      exclusiveDealProposal: { findMany: jest.fn(async () => []) },
      coupon: { findMany: jest.fn(async () => []) },
      productPricePromotion: { count: jest.fn(async () => 0) },
      product: {
        findMany: jest.fn(async () => [structuredClone(product)]),
        findUnique: jest.fn(async () => structuredClone(product)),
        findUniqueOrThrow: jest.fn(async () => structuredClone(product)),
        findFirst: jest.fn(async () => structuredClone(product)),
        update: jest.fn(async ({ data }) => Object.assign(product, data)),
      },
      mediaAsset: { findMany: jest.fn(async () => []) },
      productVariant: {
        findMany: jest.fn(async () => conflict ? [{ sku: 'NEW-SKU' }] : []),
        create: jest.fn(async ({ data }) => ({ id: 'new-id', ...data })),
        updateMany: jest.fn(async () => ({ count: 0 })),
      },
    };
    prisma = { $transaction: jest.fn(async (callback) => {
      const before = structuredClone(product);
      try { return await callback(tx); }
      catch (error) { product = before; throw error; }
    }) };
    cache = { delPrefix: jest.fn(async () => {}) };
    service = new ProductsService(prisma, {} as any, cache);
  });

  it('rolls back an edit that violates an existing combined Deal and voucher', async () => {
    product.price = 150000; product.floorPrice = 100000; product.isAffiliateEnabled = true;
    tx.exclusiveDealProposal.findMany.mockResolvedValue([{ storeId:'s1',productId:'p1',collaboratorId:'kol',approvedCommissionRate:25 }]);
    tx.coupon.findMany.mockResolvedValue([{ storeId:'s1',collaboratorId:'kol',scopeType:'STORE_WIDE',discountType:'PERCENTAGE',discountValue:10 }]);
    await expect(service.updateEditor('owner', UserRole.SHOP_MANAGER, 'p1', dto)).rejects.toThrow('2.500');
    expect(product.title).toBe('Original');
    expect(cache.delPrefix).not.toHaveBeenCalled();
  });

  it('persists product and SKUs through one transaction and invalidates cache after success', async () => {
    const result = await service.updateEditor('owner', UserRole.SHOP_MANAGER, 'p1', dto);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.product.update).toHaveBeenCalled();
    expect(tx.productVariant.create).toHaveBeenCalled();
    expect(product.title).toBe('Updated product');
    expect(result.requiresModeration).toBe(true);
    expect(cache.delPrefix).toHaveBeenCalled();
  });

  it('persists the complete variant gallery alongside its selected cover', async () => {
    const gallery = JSON.stringify(['https://example.com/blue.jpg', 'https://example.com/blue-side.jpg']);
    await service.updateEditor('owner', UserRole.SHOP_MANAGER, 'p1', {
      ...dto, variants:[{...dto.variants[0],attributes:{color:'Blue',variantImageGallery:gallery}}],
    });
    expect(tx.productVariant.create).toHaveBeenCalledWith(expect.objectContaining({
      data:expect.objectContaining({imageUrl:'https://example.com/blue.jpg',attributes:expect.objectContaining({variantImageGallery:gallery})}),
    }));
  });

  it('saves distinct SKU measurements, shelf life and registration in the atomic editor', async () => {
    const metadata = {shelfLife:'36 tháng',notificationNumber:'123/CBMP',shippingMode:'PER_VARIANT',packageLength:'15',packageWidth:'10',packageHeight:'5'};
    await service.updateEditor('owner', UserRole.SHOP_MANAGER, 'p1', {...dto, variants:[
      {...dto.variants[0],attributes:{color:'Blue',...metadata,packageWeight:'200'}},
      {...dto.variants[0],sku:'SECOND-SKU',name:'Red',attributes:{color:'Red',...metadata,packageWeight:'300'}},
    ]});
    expect(tx.productVariant.create.mock.calls.map(([arg]: any[]) => arg.data.attributes)).toEqual([
      expect.objectContaining({...metadata,packageWeight:'200'}), expect.objectContaining({...metadata,packageWeight:'300'}),
    ]);
  });

  it('records a server-resolved entry policy instead of trusting a client policy snapshot', async () => {
    const policy={version:'authoritative',scope:'PRODUCT_CATEGORY_POLICY_V1',actual:{baseRate:12}};
    const entry={forStore:jest.fn(async()=>policy),assertSubmission:jest.fn(async()=>policy)};
    service=new ProductsService(prisma,{} as any,cache,undefined,entry as any);
    await service.updateEditor('owner',UserRole.SHOP_MANAGER,'p1',{...dto,variants:[{...dto.variants[0],attributes:{color:'Blue',entryPolicySnapshot:'forged'}}]});
    expect(entry.forStore).toHaveBeenCalledWith('owner',UserRole.SHOP_MANAGER,'s1');
    const attributes=tx.productVariant.create.mock.calls[0][0].data.attributes;
    expect(JSON.parse(attributes.entryPolicySnapshot).version).toBe('authoritative');
    expect(Number(product.customCommissionRate)).toBe(12);
    expect(entry.assertSubmission).toHaveBeenCalledWith('owner',UserRole.SHOP_MANAGER,'s1',expect.any(Array),tx);
  });

  it('rolls back the editor and keeps caches intact when safe-price validation fails', async () => {
    const entry={forStore:jest.fn(async()=>({version:'v1'})),assertSubmission:jest.fn(async()=>{throw new Error('SAFE_PRICE_REJECTED');})};
    service=new ProductsService(prisma,{} as any,cache,undefined,entry as any);
    await expect(service.updateEditor('owner',UserRole.SHOP_MANAGER,'p1',dto)).rejects.toThrow('SAFE_PRICE_REJECTED');
    expect(product.title).toBe('Original');
    expect(tx.productVariant.create).not.toHaveBeenCalled();
    expect(cache.delPrefix).not.toHaveBeenCalled();
  });

  it('does not let differing parcel metadata hide duplicate option combinations', async () => {
    await expect(service.updateEditor('owner', UserRole.SHOP_MANAGER, 'p1', {...dto, variants:[
      {...dto.variants[0],attributes:{color:'Blue',shelfLife:'12 tháng'}},
      {...dto.variants[0],sku:'SECOND-SKU',attributes:{color:'Blue',shelfLife:'24 tháng'}},
    ]})).rejects.toThrow('trùng tổ hợp');
    expect(product.title).toBe('Original');
  });

  it('rolls back the product when a variant SKU conflicts, and does not invalidate cache', async () => {
    conflict = true;
    await expect(service.updateEditor('owner', UserRole.SHOP_MANAGER, 'p1', dto)).rejects.toThrow('SKU');
    expect(tx.product.update).toHaveBeenCalled();
    expect(product.title).toBe('Original');
    expect(product.moderationStatus).toBe('APPROVED');
    expect(cache.delPrefix).not.toHaveBeenCalled();
  });

  it('saves a product group independently of the locked store industry and requires review', async () => {
    Object.assign(product, { categoryName: 'Mỹ phẩm & Chăm sóc da', productGroup: null });
    const result = await service.updateEditor('owner', UserRole.SHOP_MANAGER, 'p1', { productGroup: '  Serum  ' });
    expect(product.productGroup).toBe('Serum');
    expect(product.categoryName).toBe('Mỹ phẩm & Chăm sóc da');
    expect(result.requiresModeration).toBe(true);
  });

  it('preserves an existing group when an older client omits it, and allows explicitly clearing it', async () => {
    product.productGroup = 'Serum';
    await service.updateEditor('owner', UserRole.SHOP_MANAGER, 'p1', { origin: 'Việt Nam' });
    expect(product.productGroup).toBe('Serum');
    await service.updateEditor('owner', UserRole.SHOP_MANAGER, 'p1', { productGroup: '' });
    expect(product.productGroup).toBeNull();
  });

  it('rejects activating an incomplete legacy parcel before any product write', async () => {
    await expect(service.updateEditor('owner', UserRole.SHOP_MANAGER, 'p1', {
      isActive: true,
    })).rejects.toThrow('đóng gói');
    expect(tx.product.update).not.toHaveBeenCalled();
  });

  it('rejects clearing a shipping measurement on a live product', async () => {
    Object.assign(product, { isActive: true, packageWeight: 150,
      packageLength: 10, packageWidth: 8, packageHeight: 15 });
    await expect(service.updateEditor('owner', UserRole.SHOP_MANAGER, 'p1', {
      packageHeight: null,
    } as any)).rejects.toThrow('đóng gói');
    expect(tx.product.update).not.toHaveBeenCalled();
  });
});
