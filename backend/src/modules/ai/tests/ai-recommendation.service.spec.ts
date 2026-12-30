import { ForbiddenException, BadRequestException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { AiRecommendationService } from '../ai-recommendation.service';
import { KolRecommendationMode, PriceRangeFilter } from '../dto/ai-recommendation.dto';

describe('KOL recommendations from real attribution records', () => {
  const creator = (id: string, tier = 'Vàng') => ({
    id,
    fullName: id,
    email: `${id}@example.test`,
    collaboratorProfile: {
      tier: { name: tier },
      kycStatus: 'VERIFIED',
      bio: 'Chuyên mỹ phẩm & skincare',
    },
    socialChannels: [],
  });
  const item = (collaboratorId: string, price: number, quantity = 1) => ({
    unitPrice: price,
    quantity,
    product: { categoryName: 'Mỹ phẩm & Làm đẹp' },
    referralLink: { collaboratorId },
  });
  let prisma: any;
  let service: AiRecommendationService;
  const semantic: any = { rank: jest.fn(async (category: string, candidates: Array<{ id: string; title: string }>) => ({
    items: candidates.map(candidate => ({ ...candidate, similarity:
      (/công nghệ|điện tử/i.test(category) ? /công nghệ|tai nghe/i.test(candidate.title) : /beauty|skincare|mỹ phẩm/i.test(candidate.title)) ? 88 : 5,
    })),
  })) };
  beforeEach(() => {
    prisma = {
      product: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'product',
          title: 'Sản phẩm',
          price: 350000,
          categoryName: 'Mỹ phẩm & Làm đẹp',
          customCommissionRate: 0,
          store: { id: 'store', ownerId: 'owner', defaultCommissionRate: 10 },
        }),
      },
      user: {
        findMany: jest.fn().mockResolvedValue([creator('a'), creator('b')]),
      },
      store: { findFirst: jest.fn().mockResolvedValue(null) },
      order: { findMany: jest.fn().mockResolvedValue([]) },
      clickTrafficLog: { groupBy: jest.fn().mockResolvedValue([]) },
      sampleProductRequest: { findMany: jest.fn().mockResolvedValue([]) },
      collaboratorTier: { findMany: jest.fn().mockResolvedValue(['Đồng','Bạc','Vàng','Kim Cương'].map((name,i)=>({id:`tier-${i}`,name}))) },
    };
    service = new AiRecommendationService(prisma, undefined, semantic);
  });

  it('separates approved video evidence from specialty and excludes pending or removed content', async () => {
    prisma.user.findMany.mockResolvedValue(['a','b'].map(id => {
      const user = creator(id, 'Đồng');
      return {...user, collaboratorProfile:{...user.collaboratorProfile,
        socialLinksJson:{specialtyCategories:['Mỹ phẩm & Làm đẹp']}}};
    }));
    prisma.sampleProductRequest.findMany.mockResolvedValue([
      {collaboratorId:'a',status:'COMPLETED',videoAssets:[{title:'Sản phẩm',caption:'Serum dưỡng da'}]},
      {collaboratorId:'b',status:'COMPLETED',videoTitle:'Bếp điện',videoAssets:[]},
      {collaboratorId:'b',status:'REVISION_REQUIRED',videoTitle:'Không dùng'},
      {collaboratorId:'b',status:'COMPLETED',videoTitle:'Đã xóa',_count:{videoAssets:1},videoAssets:[]},
    ]);
    semantic.rank.mockResolvedValueOnce({items:[
      {id:'a',similarity:70},{id:'b',similarity:70},
      {id:'video:a',similarity:90},{id:'video:b',similarity:10},
    ]});
    const result = await service.getRecommendedKols({productId:'product',mode:KolRecommendationMode.COLD_START},'owner',UserRole.SHOP_MANAGER);
    const [first,second] = result.recommendedKols;
    expect(first.evidence).toMatchObject({contentCount:1,contentSimilarity:90,contentMatches:['sản','phẩm']});
    expect(second.evidence).toMatchObject({contentCount:1,contentSimilarity:10});
    expect(first.scoreBreakdown.categoryScore - second.scoreBreakdown.categoryScore).toBeGreaterThan(20);
    expect(JSON.stringify(result)).not.toContain('Serum dưỡng da');
  });

  it('uses declared specialty separately from text similarity under unified 3-axis WSM scoring', async () => {
    const kol = creator('focus', 'Đồng');
    prisma.user.findMany.mockResolvedValue([{...kol, collaboratorProfile:{...kol.collaboratorProfile,
      socialLinksJson:{specialtyCategories:['Mỹ phẩm & Làm đẹp']}}}]);
    semantic.rank.mockResolvedValueOnce({items:[{id:'focus', similarity:20}]});
    const result = await service.getRecommendedKols({productId:'product',mode:KolRecommendationMode.COLD_START}, 'owner',UserRole.SHOP_MANAGER);
    const row = result.recommendedKols[0];
    expect(row.evidence).toMatchObject({specialtyMatch:'EXACT',industryWeight:0});
    expect(row.scoreBreakdown.categoryScore).toBeGreaterThanOrEqual(68);
    expect(row.scoringWeights).toMatchObject({categoryScore:.4,conversionRateScore:.45,priceFitScore:.15,tierAndSocialScore:0,trustAndReliabilityScore:0});
    expect(row.isRisingStar).toBe(true);
  });

  it('scores creators with four and five orders uniformly under continuous 3-axis WSM', async () => {
    const orders = (id:string,n:number) => Array.from({length:n},(_,i)=>({
      id:id+i,createdAt:new Date(),status:'COMPLETED',orderItems:[item(id,350000)],
    }));
    prisma.order.findMany.mockResolvedValue([...orders('a',4), ...orders('b',5)]);
    const scan = () => service.getRecommendedKols({productId:'product'},'admin',UserRole.SYSTEM_ADMIN,undefined,true);
    const both = await scan();
    expect(both.summaryCounts).toEqual({performanceCount:2,coldStartCount:0});
    expect(both.recommendedKols.find(k=>k.collaboratorId==='a')?.scoringWeights?.conversionRateScore).toBe(.45);
    expect(both.recommendedKols.find(k=>k.collaboratorId==='b')?.scoringWeights?.conversionRateScore).toBe(.45);
    prisma.user.findMany.mockResolvedValue([creator('a')]);
    const alone = await scan();
    expect(alone.recommendedKols.map(k=>k.collaboratorId)).toEqual(['a']);
    expect(alone.recommendedKols[0].matchScore).toBe(both.recommendedKols.find(k=>k.collaboratorId==='a')?.matchScore);
  });

  it('requires active, undeleted, verified creators and valid unique traffic', async () => {
    await service.getRecommendedKols({}, 'owner', UserRole.SHOP_MANAGER);
    expect(prisma.user.findMany.mock.calls[0][0].where).toMatchObject({
      isActive: true,
      isDeleted: false,
      collaboratorProfile: { is: { kycStatus: 'VERIFIED' } },
    });
    expect(prisma.clickTrafficLog.groupBy.mock.calls[0][0].where).toMatchObject(
      { isValid: true, isUnique: true },
    );
  });

  it('surfaces refunded orders, late samples and observed traffic risks as warnings without a synthetic trust score', async () => {
    const now = new Date();
    prisma.order.findMany.mockResolvedValue([
      {id:'clean',createdAt:now,status:'COMPLETED',refunds:[],returnRequests:[],attributedCollaboratorId:'a',orderItems:[item('a',350000)]},
      {id:'returned',createdAt:now,status:'RETURNED',refunds:[],returnRequests:[],attributedCollaboratorId:'a',orderItems:[item('a',350000)]},
      {id:'exchange',createdAt:now,status:'COMPLETED',refunds:[],returnRequests:[],attributedCollaboratorId:'b',orderItems:[item('b',350000)]},
    ]);
    prisma.sampleProductRequest.findMany.mockResolvedValue([{collaboratorId:'a',deadlineAt:new Date(now.getTime()-86400000),videoSubmittedAt:null,status:'OVERDUE'}]);
    const fraud:any={matchingRiskSignals:jest.fn().mockResolvedValue(new Map([['a',.2]]))};
    const engine=new AiRecommendationService(prisma,undefined,semantic,fraud);
    const result=await engine.getRecommendedKols({productId:'product'},'owner',UserRole.SHOP_MANAGER);
    const a=result.recommendedKols.find(row=>row.collaboratorId==='a')!;
    const b=result.recommendedKols.find(row=>row.collaboratorId==='b')!;
    expect(a.evidence).toMatchObject({returnRate:.5,fraudPenalty:.2,sampleSla:.5});
    expect(a.scoreBreakdown.trustAndReliabilityScore).toBe(0);
    expect(b.scoreBreakdown.trustAndReliabilityScore).toBe(0);
    expect(a.trustMultiplier).toBe(1);
    expect(a.lifetimeStats).toMatchObject({totalOrders:1,grossRevenue:350000});
    expect(a.evidence?.warnings.join(' ')).toContain('1/2 đơn bị hoàn trả');
    expect(a.evidence?.warnings.join(' ')).toContain('trễ hạn 1/1 video mẫu (hạn 14 ngày)');
    expect(a.evidence?.warnings.join(' ')).toContain('lưu lượng truy cập bất thường');
    expect(prisma.order.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.sampleProductRequest.findMany).toHaveBeenCalledTimes(1);
    expect(fraud.matchingRiskSignals).toHaveBeenCalledTimes(1);
  });

  it('keeps scores stable across search and single-KOL analysis, and separates goal caches', async () => {
    const full=await service.getRecommendedKols({productId:'product'},'owner',UserRole.SHOP_MANAGER);
    const filtered=await service.getRecommendedKols({productId:'product',search:'a@example.test'},'owner',UserRole.SHOP_MANAGER);
    const one=await service.analyzeMatch({productId:'product',collaboratorId:'a'},'owner',UserRole.SHOP_MANAGER);
    const score=full.recommendedKols.find(row=>row.collaboratorId==='a')!.matchScore;
    expect(filtered.recommendedKols[0].matchScore).toBe(score);
    expect(one.collaborator.matchScore).toBe(score);
    await expect(service.getRecommendedKols({weights:{semantic:1,conversion:1,priceFit:0,social:0,trust:0}},'owner',UserRole.SHOP_MANAGER)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('exposes semantic failures explicitly instead of claiming model inference', async () => {
    semantic.rank.mockRejectedValueOnce(new Error('model not installed'));
    const result=await service.getRecommendedKols({productId:'product'},'owner',UserRole.SHOP_MANAGER);
    expect(result.matchingModel?.semanticSource).toBe('PROFILE_LEXICAL_FALLBACK');
    expect(result.recommendedKols[0].evidence?.warnings.some(text=>text.includes('từ khóa'))).toBe(true);
  });

  it('returns every matching creator only for the administrative all-results option', async () => {
    prisma.user.findMany.mockResolvedValue(Array.from({ length: 15 }, (_, i) => creator('kol' + i)));
    const all = { resultScope: 'all' as const };
    expect((await service.getRecommendedKols(all, 'admin', UserRole.SYSTEM_ADMIN)).recommendedKols).toHaveLength(15);
    expect((await service.getRecommendedKols({ limit: 3 }, 'admin', UserRole.SYSTEM_ADMIN)).recommendedKols).toHaveLength(3);
    await expect(service.getRecommendedKols(all, 'shop', UserRole.SHOP_MANAGER)).rejects.toThrow();
  });

  it('finds a verified creator by an accentless name or email before applying the result limit', async () => {
    const kol = { ...creator('nhi', 'Đồng'), fullName: 'Lê Hoàng Yến Nhi' };
    const leader = creator('top');
    const channel = {
      platformName: 'TIKTOK',
      channelName: '@skincare.top',
      channelUrl: 'https://www.tiktok.com/@skincare.top',
      followerCount: 500000,
      isPrimary: true,
    };
    prisma.user.findMany.mockResolvedValue([{ ...leader, socialChannels: [channel] }, kol]);

    const find = (search?: string) => service.getRecommendedKols(
      { category: 'Mỹ phẩm & Chăm sóc da', limit: 1, search },
      'owner',
      UserRole.SHOP_MANAGER,
    );
    expect((await find()).recommendedKols).toHaveLength(1);
    for (const search of ['Le Hoang Yen Nhi', 'nhi@example.test']) {
      const result = await find(search);
      expect(result.recommendedKols.map((k) => k.collaboratorId)).toEqual(['nhi']);
      expect(result.summaryCounts?.coldStartCount).toBe(1);
    }
    expect((await find('@skincare.top')).recommendedKols[0].collaboratorId).toBe('top');
  });

  it('uses verified onboarding specialties when filtering by the shop category', async () => {
    const tech = creator('tech');
    prisma.user.findMany.mockResolvedValue([
      {
        ...tech,
        collaboratorProfile: {
          ...tech.collaboratorProfile,
          bio: '',
          socialLinksJson: { specialtyCategories: ['Công nghệ & Thiết bị số'], idCardNumber: 'private' },
        },
      },
      creator('beauty'),
    ]);

    const result = await service.getRecommendedKols(
      { category: 'Thiết bị điện tử & Phụ kiện' },
      'owner',
      UserRole.SHOP_MANAGER,
    );
    expect(result.recommendedKols.map((k) => k.collaboratorId)).toEqual(['tech']);
    expect(result.recommendedKols[0]).toMatchObject({
      categoryMatchSource: 'PROFILE',
      specialtyCategories: ['Công nghệ & Thiết bị số'],
      scoreBreakdown: { categoryScore: expect.any(Number) },
    });
    expect(JSON.stringify(result)).not.toContain('private');
  });

  it('uses the account avatar first and falls back to the profile avatar', async () => {
    prisma.user.findMany.mockResolvedValue([
      {
        ...creator('a'),
        avatarUrl: '/account-a.jpg',
        collaboratorProfile: {
          ...creator('a').collaboratorProfile,
          avatarUrl: '/profile-a.jpg',
        },
      },
      { ...creator('b'), avatarUrl: null, collaboratorProfile: { ...creator('b').collaboratorProfile, avatarUrl: '/profile-b.jpg' } },
      creator('c'),
    ]);
    const result = await service.getRecommendedKols(
      {},
      'owner',
      UserRole.SHOP_MANAGER,
    );
    expect(
      result.recommendedKols.find((k) => k.collaboratorId === 'a')?.avatarUrl,
    ).toBe('/account-a.jpg');
    expect(
      result.recommendedKols.find((k) => k.collaboratorId === 'b')?.avatarUrl,
    ).toBe('/profile-b.jpg');
    expect(
      result.recommendedKols.find((k) => k.collaboratorId === 'c')?.avatarUrl,
    ).toBeUndefined();
  });

  it('separates the dev cold-start scoring priors from actual sales history', async () => {
    const result = await service.getRecommendedKols(
      { productId: 'product' },
      'owner',
      UserRole.SHOP_MANAGER,
    );
    const kol = result.recommendedKols[0];
    expect(kol.scoreBreakdown).toMatchObject({
      categoryScore: expect.any(Number),
      priceFitScore: 0,
    });
    expect(kol.scoringWeights?.conversionRateScore).toBe(0.45);
    expect(kol.isRisingStar).toBe(true);
    expect(kol.matchLevel).toBe('Cần cân nhắc');
    expect(kol.lifetimeStats).toMatchObject({
      totalOrders: 0,
      grossRevenue: 0,
      conversionRate: 0,
      totalClicks: 0,
    });
    expect(kol.aiReasoning).toContain('chưa có đơn');
    expect(result.targetProduct?.commissionRate).toBe(0);
    expect(kol.categoryMatchSource).toBe('PROFILE');
    expect(kol.dataConfidence).toBe('LOW');
  });

  it('ranks all eligible creators relatively instead of silently excluding another industry', async () => {
    const tech = creator('tech', 'Kim cương');
    tech.collaboratorProfile.bio = 'Chuyên review công nghệ và tai nghe';
    prisma.user.findMany.mockResolvedValue([tech, creator('beauty')]);
    prisma.order.findMany.mockResolvedValue([
      {
        orderItems: [
          {
            ...item('tech', 350000),
            product: { categoryName: 'Phụ kiện Âm thanh' },
          },
        ],
      },
    ]);
    prisma.clickTrafficLog.groupBy.mockResolvedValue([
      { collaboratorId: 'tech', _count: { _all: 1 } },
    ]);
    const result = await service.getRecommendedKols(
      { productId: 'product' },
      'owner',
      UserRole.SHOP_MANAGER,
    );
    const beautyRow = result.recommendedKols.find((k) => k.collaboratorId === 'beauty')!;
    const techRow = result.recommendedKols.find((k) => k.collaboratorId === 'tech')!;
    expect(result.recommendedKols).toHaveLength(2);
    expect(beautyRow.scoreBreakdown.categoryScore).toBeGreaterThan(
      techRow.scoreBreakdown.categoryScore,
    );
  });

  it('matches skincare sales to the broader beauty catalog category', async () => {
    const seller = creator('seller');
    seller.collaboratorProfile.bio = '';
    prisma.user.findMany.mockResolvedValue([seller]);
    prisma.order.findMany.mockResolvedValue([
      {
        orderItems: [
          {
            ...item('seller', 350000),
            product: { categoryName: 'Chăm sóc da' },
          },
        ],
      },
    ]);
    const result = await service.getRecommendedKols(
      { productId: 'product' },
      'owner',
      UserRole.SHOP_MANAGER,
    );
    expect(result.recommendedKols[0].categoryMatchSource).toBe('SALES');
    expect(result.recommendedKols[0].scoreBreakdown.categoryScore).toBeGreaterThanOrEqual(0);
    expect(result.recommendedKols[0].scoreBreakdown.categoryScore).toBeLessThanOrEqual(100);
  });

  it('does not replace the product category with a conflicting category filter', async () => {
    const result = await service.getRecommendedKols(
      { productId: 'product', category: 'Công nghệ & Thiết bị số' },
      'owner',
      UserRole.SHOP_MANAGER,
    );
    expect(result.targetProduct?.category).toBe('Mỹ phẩm & Làm đẹp');
    expect(result.recommendedKols).toEqual([]);
  });

  it('shows a zero category score without inventing profile evidence', async () => {
    const unknown = creator('unknown');
    unknown.collaboratorProfile.bio = '';
    prisma.user.findMany.mockResolvedValue([unknown]);
    const result = await service.getRecommendedKols(
      { productId: 'product' },
      'owner',
      UserRole.SHOP_MANAGER,
    );
    expect(result.recommendedKols).toHaveLength(1);
    expect(result.recommendedKols[0]).toMatchObject({ categoryMatchSource: 'NONE', scoreBreakdown: { categoryScore: 0 } });
  });

  it('requires a category for an uncategorized product instead of ranking all creators', async () => {
    prisma.product.findFirst.mockResolvedValue({
      id: 'product',
      price: 350000,
      store: { ownerId: 'owner' },
    });
    await expect(
      service.getRecommendedKols(
        { productId: 'product' },
        'owner',
        UserRole.SHOP_MANAGER,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.user.findMany).not.toHaveBeenCalled();
    const result = await service.getRecommendedKols(
      { productId: 'product', category: 'Mỹ phẩm' },
      'owner',
      UserRole.SHOP_MANAGER,
    );
    expect(result.recommendedKols).toHaveLength(2);
  });

  it('uses channel descriptions as profile evidence without counting them as sales', async () => {
    const channelCreator: any = creator('channel');
    channelCreator.collaboratorProfile.bio = '';
    channelCreator.socialChannels = [
      {
        id: 'channel',
        platformName: 'TIKTOK',
        channelName: 'Linh Beauty',
        channelUrl: '',
        followerCount: 0,
      },
    ];
    prisma.user.findMany.mockResolvedValue([channelCreator]);
    const result = await service.getRecommendedKols(
      { productId: 'product' },
      'owner',
      UserRole.SHOP_MANAGER,
    );
    expect(result.recommendedKols[0].categoryMatchSource).toBe('PROFILE');
    expect(result.recommendedKols[0].lifetimeStats.totalOrders).toBe(0);
  });

  it('counts a multi-KOL order once per KOL and attributes only their own items', async () => {
    prisma.order.findMany.mockResolvedValue([
      {
        attributedCollaboratorId: 'a',
        orderItems: [
          item('a', 350000, 2),
          item('a', 350000),
          item('b', 120000),
        ],
      },
    ]);
    const result = await service.getRecommendedKols(
      {},
      'owner',
      UserRole.SHOP_MANAGER,
    );
    expect(
      result.recommendedKols.find((k) => k.collaboratorId === 'a')
        ?.lifetimeStats,
    ).toMatchObject({ totalOrders: 1, grossRevenue: 1050000 });
    expect(
      result.recommendedKols.find((k) => k.collaboratorId === 'b')
        ?.lifetimeStats,
    ).toMatchObject({ totalOrders: 1, grossRevenue: 120000 });
  });

  it('filters price by KOL sales history instead of the selected product price', async () => {
    prisma.order.findMany.mockResolvedValue([
      {
        attributedCollaboratorId: 'a',
        orderItems: [item('a', 100000), item('b', 350000)],
      },
    ]);
    const result = await service.getRecommendedKols(
      { productId: 'product', priceRange: PriceRangeFilter.UNDER_200K },
      'owner',
      UserRole.SHOP_MANAGER,
    );
    expect(result.recommendedKols.map((k) => k.collaboratorId)).toEqual(['a']);
  });

  it('discounts an apparently perfect conversion ratio with only one click', async () => {
    prisma.order.findMany.mockResolvedValue([
      { attributedCollaboratorId: 'a', orderItems: [item('a', 350000)] },
    ]);
    prisma.clickTrafficLog.groupBy.mockResolvedValue([
      { collaboratorId: 'a', _count: { _all: 1 } },
    ]);
    const result = await service.getRecommendedKols(
      {},
      'owner',
      UserRole.SHOP_MANAGER,
    );
    expect(
      result.recommendedKols.find((k) => k.collaboratorId === 'a')!
        .scoreBreakdown.conversionRateScore,
    ).toBeLessThan(40);
  });

  it('rejects another shop product before scanning the database', async () => {
    await expect(
      service.getRecommendedKols(
        { productId: 'product' },
        'other-owner',
        UserRole.SHOP_MANAGER,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.user.findMany).not.toHaveBeenCalled();
  });

  it('does not inflate followers or repeat the same social channel', async () => {
    const c: any = creator('a', 'Chưa xếp hạng');
    c.socialChannels = [0, 1].map((id) => ({
      id: String(id),
      platformName: 'TIKTOK',
      channelUrl: 'https://www.tiktok.com/@test',
      channelName: '@test',
      followerCount: 60000,
    }));
    prisma.user.findMany.mockResolvedValue([c]);
    const result = await service.getRecommendedKols(
      {},
      'owner',
      UserRole.SHOP_MANAGER,
    );
    expect(result.recommendedKols[0].socialChannels).toHaveLength(1);
    expect(result.recommendedKols[0].socialChannels[0].followerCount).toBe(
      60000,
    );
    // Follower count is an auxiliary filter only in V3, not part of the score.
    expect(result.recommendedKols[0].scoreBreakdown.tierAndSocialScore).toBe(0);
    expect(result.recommendedKols[0].evidence?.followers).toBe(60000);
  });

  it('does not lower a Gold profile score when its cold-start follower count increases', async () => {
    const c: any = creator('gold', 'Vàng');
    prisma.user.findMany.mockResolvedValue([c]);
    const original = await service.getRecommendedKols(
      {},
      'owner',
      UserRole.SHOP_MANAGER,
    );
    c.socialChannels = [
      {
        id: 'social',
        platformName: 'TIKTOK',
        channelName: 'Beauty',
        channelUrl: 'https://tiktok.com/@fixture',
        followerCount: 60000,
      },
    ];
    const updated = await service.getRecommendedKols(
      {},
      'owner',
      UserRole.SHOP_MANAGER,
    );
    expect(
      updated.recommendedKols[0].scoreBreakdown.tierAndSocialScore,
    ).toBeGreaterThanOrEqual(
      original.recommendedKols[0].scoreBreakdown.tierAndSocialScore,
    );
  });

  it('keeps the caller permissions and scopes detailed analysis to the requested KOL', async () => {
    prisma.user.findMany.mockResolvedValue([creator('b')]);
    const result = await service.analyzeMatch(
      { productId: 'product', collaboratorId: 'b' },
      'owner',
      UserRole.SHOP_MANAGER,
    );
    expect(result.collaborator.collaboratorId).toBe('b');
    expect(prisma.user.findMany.mock.calls[0][0].where.id).toBeUndefined(); // Whole cohort keeps analysis and search scores comparable.
    await expect(
      service.analyzeMatch(
        { productId: 'product', collaboratorId: 'b' },
        'other-owner',
        UserRole.SHOP_MANAGER,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  describe('authorization and cached recommendations', () => {
    let cache: { get: jest.Mock; set: jest.Mock };
    beforeEach(() => {
      const values = new Map<string, unknown>();
      cache = {
        get: jest.fn(async (key: string) => values.get(key)),
        set: jest.fn(async (key: string, value: unknown) => {
          values.set(key, value);
        }),
      };
      service = new AiRecommendationService(prisma, cache as any, semantic);
    });

    it('shares one scan across concurrent controls and reranks each query independently', async () => {
      semantic.rank.mockClear();
      const results = await Promise.all([1,2,3].map(limit =>
        service.getRecommendedKols({productId:'product',limit},'owner',UserRole.SHOP_MANAGER)));
      expect(results.map(r=>r.recommendedKols.length)).toEqual([1,2,2]);
      expect(prisma.user.findMany).toHaveBeenCalledTimes(1);
      expect(semantic.rank).toHaveBeenCalledTimes(1);
    });

    it('recalculates a manual refresh with the same filters instead of returning the cache', async () => {
      const query = { productId: 'product' };
      await service.getRecommendedKols(query, 'owner', UserRole.SHOP_MANAGER);
      await service.getRecommendedKols(query, 'owner', UserRole.SHOP_MANAGER);
      expect(prisma.user.findMany).toHaveBeenCalledTimes(1);
      await service.getRecommendedKols(query, 'owner', UserRole.SHOP_MANAGER, undefined, true);
      expect(prisma.user.findMany).toHaveBeenCalledTimes(2);
      expect(cache.set).toHaveBeenCalledTimes(2);
      await service.getRecommendedKols(query, 'owner', UserRole.SHOP_MANAGER);
      expect(prisma.user.findMany).toHaveBeenCalledTimes(2);
      await expect(service.getRecommendedKols(query, 'stranger', UserRole.SHOP_MANAGER, undefined, true)).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.user.findMany).toHaveBeenCalledTimes(2);
    });

    it('rejects a foreign shop even after an authorized caller warmed the cache', async () => {
      await service.getRecommendedKols(
        { productId: 'product' },
        'owner',
        UserRole.SHOP_MANAGER,
      );
      cache.get.mockClear();
      await expect(
        service.getRecommendedKols(
          { productId: 'product' },
          'stranger',
          UserRole.SHOP_MANAGER,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(cache.get).not.toHaveBeenCalled();
      expect(prisma.user.findMany).toHaveBeenCalledTimes(1);
    });

    it('allows assigned staff but rechecks their assignment on a cache hit', async () => {
      prisma.store.findFirst.mockResolvedValueOnce({ id: 'store' });
      const result = await service.getRecommendedKols(
        { productId: 'product' },
        'staff',
        UserRole.SHOP_MANAGER,
      );
      expect(result.targetProduct?.productId).toBe('product');
      expect(prisma.store.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: 'store',
            OR: expect.arrayContaining([
              {
                staffMembers: {
                  some: {
                    id: 'staff',
                    role: 'SHOP_MANAGER',
                    isActive: true,
                    isDeleted: false,
                  },
                },
              },
            ]),
          }),
        }),
      );
      // A subsequent request after removal from the store cannot reuse old data.
      await expect(
        service.getRecommendedKols(
          { productId: 'product' },
          'staff',
          UserRole.SHOP_MANAGER,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(cache.get).toHaveBeenCalledTimes(1);
    });

    it('does not return cached results after the target product becomes unavailable', async () => {
      await service.getRecommendedKols(
        { productId: 'product' },
        'owner',
        UserRole.SHOP_MANAGER,
      );
      prisma.product.findFirst.mockResolvedValue(null);
      await expect(
        service.getRecommendedKols(
          { productId: 'product' },
          'owner',
          UserRole.SHOP_MANAGER,
        ),
      ).rejects.toThrow('Không tìm thấy sản phẩm');
      expect(cache.get).toHaveBeenCalledTimes(1);
    });

    it('separates price, conversion, category, tier, limit, actor and detailed-analysis results', async () => {
      const variants = [
        {},
        { priceRange: PriceRangeFilter.UNDER_200K },
        { minConversionRate: 1 },
        { category: 'Mỹ phẩm' },
        { minTier: 'GOLD' },
        { limit: 1 },
      ];
      for (const query of variants) {
        await service.getRecommendedKols(query, 'owner', UserRole.SHOP_MANAGER);
      }
      await service.getRecommendedKols({}, 'staff', UserRole.SHOP_MANAGER);
      await service.getRecommendedKols({}, 'owner', UserRole.SYSTEM_ADMIN);
      await service.getRecommendedKols({}, 'owner', UserRole.SHOP_MANAGER, 'a');
      expect(new Set(cache.set.mock.calls.map(([key]) => key)).size).toBe(9);
      const scanCount = prisma.user.findMany.mock.calls.length;
      await service.getRecommendedKols({}, 'owner', UserRole.SHOP_MANAGER);
      expect(prisma.user.findMany).toHaveBeenCalledTimes(scanCount);
    });

    it('does not reuse an unfiltered result when the conversion threshold changes', async () => {
      const initial = await service.getRecommendedKols(
        {},
        'owner',
        UserRole.SHOP_MANAGER,
      );
      const filtered = await service.getRecommendedKols(
        { minConversionRate: 5 },
        'owner',
        UserRole.SHOP_MANAGER,
      );
      expect(initial.recommendedKols).toHaveLength(2);
      expect(filtered.recommendedKols).toEqual([]);
    });
  });

  it('distinguishes high Net GMV volume vs small volume and rewards achieved Exclusive Deal KPIs', async () => {
    const now = new Date();
    const kolA = creator('high-gmv', 'Vàng');
    const kolB = creator('low-gmv', 'Đồng');
    prisma.user.findMany.mockResolvedValue([kolA, kolB]);
    const orderDate = new Date(now.getTime() - 2 * 86400000);
    prisma.order.findMany.mockResolvedValue([
      ...Array.from({ length: 20 }, (_, i) => ({
        id: `a-${i}`,
        storeId: 'store',
        createdAt: orderDate,
        status: 'COMPLETED',
        refunds: [],
        returnRequests: [],
        attributedCollaboratorId: 'high-gmv',
        orderItems: [{ productId: 'product', ...item('high-gmv', 1_000_000) }],
      })),
      ...Array.from({ length: 2 }, (_, i) => ({
        id: `b-${i}`,
        storeId: 'store',
        createdAt: orderDate,
        status: 'COMPLETED',
        refunds: [],
        returnRequests: [],
        attributedCollaboratorId: 'low-gmv',
        orderItems: [{ productId: 'product', ...item('low-gmv', 250_000) }],
      })),
    ]);
    prisma.clickTrafficLog.groupBy.mockResolvedValue([
      { collaboratorId: 'high-gmv', _count: { _all: 40 } },
      { collaboratorId: 'low-gmv', _count: { _all: 4 } },
    ]);
    prisma.exclusiveDealProposal = {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'deal-1',
          collaboratorId: 'high-gmv',
          storeId: 'store',
          productId: 'product',
          scopeType: 'SINGLE_PRODUCT',
          targetOrders: 10,
          targetRevenue: null,
          commitmentStartedAt: new Date(now.getTime() - 10 * 86400000),
          commitmentEndsAt: new Date(now.getTime() - 1000),
          closedAt: new Date(now.getTime() - 1000),
          scopeProducts: [],
        },
        {
          id: 'deal-2',
          collaboratorId: 'low-gmv',
          storeId: 'store',
          productId: 'product',
          scopeType: 'SINGLE_PRODUCT',
          targetOrders: 10,
          targetRevenue: null,
          commitmentStartedAt: new Date(now.getTime() - 10 * 86400000),
          commitmentEndsAt: new Date(now.getTime() - 1000),
          closedAt: new Date(now.getTime() - 1000),
          scopeProducts: [],
        },
      ]),
    };

    const result = await service.getRecommendedKols({ productId: 'product' }, 'owner', UserRole.SHOP_MANAGER);
    const high = result.recommendedKols.find((k) => k.collaboratorId === 'high-gmv')!;
    const low = result.recommendedKols.find((k) => k.collaboratorId === 'low-gmv')!;
    expect(high.scoreBreakdown.conversionRateScore).toBeGreaterThan(low.scoreBreakdown.conversionRateScore);
    expect(high.evidence?.dealAchievedCount).toBe(1);
    expect(low.evidence?.dealFailedCount).toBe(1);
    expect(high.evidence?.industryWeight).toBeGreaterThan(0.5);
  });

  it('filters minConversionRate using link clicks + voucher saves and removes the 5-order cliff on matchLevel', async () => {
    const now = new Date();
    const voucherKol = {
      ...creator('voucher-kol'),
      collaboratorProfile: {
        tier: { name: 'Vàng' },
        kycStatus: 'VERIFIED',
        bio: 'Chuyên mỹ phẩm & skincare',
        socialLinksJson: { specialtyCategories: ['Mỹ phẩm & Làm đẹp'] },
      },
    };
    const nonMatch = (id: string) => ({
      ...creator(id),
      collaboratorProfile: { tier: { name: 'Đồng' }, kycStatus: 'VERIFIED', bio: 'Chuyên đồ gia dụng & bếp' },
    });
    prisma.user.findMany.mockResolvedValue([voucherKol, nonMatch('other-1'), nonMatch('other-2'), nonMatch('other-3')]);
    prisma.order.findMany.mockResolvedValue([
      ...Array.from({ length: 3 }, (_, i) => ({
        id: `vk-${i}`,
        storeId: 'store',
        createdAt: now,
        status: 'COMPLETED',
        refunds: [],
        returnRequests: [],
        attributedCollaboratorId: 'voucher-kol',
        orderItems: [{ productId: 'product', ...item('voucher-kol', 350_000) }],
      })),
    ]);
    prisma.customerSavedCoupon = {
      findMany: jest.fn().mockResolvedValue(
        Array.from({ length: 20 }, (_, i) => ({
          userId: `u-${i}`,
          coupon: { collaboratorId: 'voucher-kol' },
        })),
      ),
    };
    const res = await service.getRecommendedKols(
      { productId: 'product', minConversionRate: 5, weights: { semantic: 1, conversion: 0, priceFit: 0, social: 0, trust: 0 } },
      'owner',
      UserRole.SHOP_MANAGER,
    );
    expect(res.recommendedKols.map((k) => k.collaboratorId)).toContain('voucher-kol');
    const vk = res.recommendedKols.find((k) => k.collaboratorId === 'voucher-kol')!;
    expect(vk.lifetimeStats.totalOrders).toBe(3);
    expect(vk.lifetimeStats.conversionRate).toBeCloseTo(15, 1);
    expect(vk.matchScore).toBeGreaterThanOrEqual(70);
    expect(vk.matchLevel).toBe('Rất phù hợp');
  });

  it('re-normalizes weights cleanly to performance in NO_TARGET mode without false 0-order price warning', async () => {
    const now = new Date();
    prisma.order.findMany.mockResolvedValue([
      {
        id: 'o-1',
        storeId: 'store',
        createdAt: now,
        status: 'COMPLETED',
        refunds: [],
        returnRequests: [],
        attributedCollaboratorId: 'a',
        orderItems: [{ productId: 'product', ...item('a', 350_000) }],
      },
    ]);
    const res = await service.getRecommendedKols({}, 'owner', UserRole.SHOP_MANAGER);
    const kolA = res.recommendedKols.find((k) => k.collaboratorId === 'a')!;
    expect(kolA.scoringWeights?.categoryScore).toBe(0);
    expect(kolA.scoringWeights?.priceFitScore).toBe(0);
    expect(kolA.scoringWeights?.trustAndReliabilityScore).toBe(0);
    expect(kolA.scoringWeights?.conversionRateScore).toBeCloseTo(1, 5);
    expect(kolA.evidence?.warnings.join(' ')).not.toContain('Chưa có đơn hàng thành công');
  });

  it('never invents 2.5 CR points or 50 trust points for 0-order creators, and surfaces SLA failures purely as warnings', async () => {
    const now = new Date();
    prisma.user.findMany.mockResolvedValue([creator('clean-new'), creator('late-new')]);
    prisma.clickTrafficLog.groupBy.mockResolvedValue([
      { collaboratorId: 'clean-new', _count: { _all: 10 } },
      { collaboratorId: 'late-new', _count: { _all: 10 } },
    ]);
    prisma.sampleProductRequest.findMany.mockResolvedValue([
      {
        collaboratorId: 'late-new',
        deadlineAt: new Date(now.getTime() - 86400000),
        videoSubmittedAt: null,
        status: 'OVERDUE',
      },
    ]);
    const res = await service.getRecommendedKols(
      { productId: 'product', campaignGoal: 'COLD_START' },
      'owner',
      UserRole.SHOP_MANAGER,
    );
    const clean = res.recommendedKols.find((k) => k.collaboratorId === 'clean-new')!;
    const late = res.recommendedKols.find((k) => k.collaboratorId === 'late-new')!;
    expect(clean.scoreBreakdown.conversionRateScore).toBe(0);
    expect(clean.scoreBreakdown.trustAndReliabilityScore).toBe(0);
    expect(clean.evidence?.conversionMarginOfError).toBeUndefined();
    expect(clean.evidence?.axisAvailability).toEqual({
      categoryScore: true,
      conversionRateScore: false,
      priceFitScore: false,
    });
    expect(clean.matchScore).toBe(Math.round(clean.scoreBreakdown.categoryScore));
    expect(late.scoreBreakdown.trustAndReliabilityScore).toBe(0);
    expect(late.trustMultiplier).toBe(1);
    expect(late.evidence?.warnings.join(' ')).toContain('trễ hạn 1/1 video mẫu (hạn 14 ngày)');
    expect(late.matchScore).toBe(Math.round(late.scoreBreakdown.categoryScore));
  });
});
