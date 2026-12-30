jest.mock('../commissions/commission-settings', () => { const actual = jest.requireActual('../commissions/commission-settings'); return { ...actual, readCommissionSettings: jest.fn(async () => ({ ...actual.DEFAULT_COMMISSION_SETTINGS, version: 'default', effectiveAt: null })) }; });
import { ForbiddenException } from '@nestjs/common';
import { AffiliateDealsService } from './affiliate-deals.service';
import { couponTerms } from './exclusive-deal-activation';

describe('AffiliateDealsService', () => {
  const collaboratorId = '11111111-1111-4111-8111-111111111111';
  const storeId = '22222222-2222-4222-8222-222222222222';
  const productId = '33333333-3333-4333-8333-333333333333';
  const proposalId = '44444444-4444-4444-8444-444444444444';
  const conversationId = '55555555-5555-4555-8555-555555555555';
  const shopOwnerId = '66666666-6666-4666-8666-666666666666';

  let service: AffiliateDealsService;
  let prisma: any;
  let chatGateway: any;
  let referralLinksService: any;
  let tx: any;

  it('counts legacy store-wide deals without a persisted settlement end and includes the purchased product', async () => {
    const now = Date.now();
    prisma.exclusiveDealProposal.findUnique.mockResolvedValue({
      id: proposalId, collaboratorId, storeId, productId, status: 'APPROVED', scopeType: 'STORE_WIDE', targetOrders: 51,
      commitmentStartedAt: new Date(now - 86400000), commitmentEndsAt: new Date(now + 86400000), settlementEndsAt: null, approvedCommissionRate: 16,
    });
    prisma.order = {
      count: jest.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(0),
      findMany: jest.fn().mockResolvedValue([{ attributedCollaboratorId: collaboratorId, orderItems: [
        { productId: 'another-product', unitPrice: 250000, quantity: 1, referralLinkId: null },
        { productId, unitPrice: 999000, quantity: 1, referralLinkId: 'another-kol-link', referralLink: { collaboratorId: 'another-kol' } },
      ] }]),
    };
    const result = await service.getProgress(proposalId, collaboratorId, 'COLLABORATOR');
    expect(result).toMatchObject({ completedOrders: 1, validSales: 250000, baseCommissionEarned: 25000, vipRebateEscrow: 15000 });
    expect(result.settlementEndsAt).toEqual(new Date(now + 15 * 86400000));
    expect(prisma.order.count).toHaveBeenCalledWith(expect.objectContaining({where: expect.objectContaining({ refundedAmount: 0, status: { in: ['COMPLETED', 'DELIVERED'] } })}));
  });

  it('sums recorded commission snapshots after tier changes and partial refunds, scoped to the actual deal', async () => {
    prisma.exclusiveDealProposal.findUnique.mockResolvedValue({
      id: proposalId, collaboratorId, storeId, productId, status: 'APPROVED', scopeType: 'STORE_WIDE', targetOrders: 51,
      commitmentStartedAt: new Date(Date.now() - 86400000), commitmentEndsAt: new Date(Date.now() + 86400000), settlementEndsAt: null, approvedCommissionRate: 16,
    });
    prisma.order = { count: jest.fn().mockResolvedValue(1), findMany: jest.fn().mockResolvedValue([]) };
    prisma.commission = { findMany: jest.fn().mockResolvedValue([
      { baseCommissionAmount: 30800, commissionAmount: 44800, dealBonusAmount: 14000 },
      { baseCommissionAmount: 25000, commissionAmount: 40000, dealBonusAmount: 15000 },
    ]) };
    expect(await service.getProgress(proposalId, collaboratorId, 'COLLABORATOR')).toMatchObject({ baseCommissionEarned: 55800, vipRebateEscrow: 29000 });
    expect(prisma.commission.findMany).toHaveBeenCalledWith({
      where: { dealProposalId: proposalId, collaboratorId, status: { not: 'REVERSED' } },
      select: { baseCommissionAmount: true, commissionAmount: true, dealBonusAmount: true },
    });
    prisma.commission.findMany.mockResolvedValue([]);
    expect(await service.getProgress(proposalId, collaboratorId, 'COLLABORATOR')).toMatchObject({ baseCommissionEarned: 0, vipRebateEscrow: 0 });
  });

  beforeEach(() => {
    tx = {
      coupon: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest
          .fn()
          .mockResolvedValue({ id: '88888888-8888-4888-8888-888888888888' }),
      },
      couponProduct: { create: jest.fn() },
      referralLink: { update: jest.fn() },
      exclusiveDealProposal: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      chatMessage: { create: jest.fn() },
      conversation: { update: jest.fn() },
      storeCollaborator: { findUnique: jest.fn().mockResolvedValue({ status: 'APPROVED' }) },
    };
    const productFindMock = jest.fn();
    prisma = {
      user: { findUnique: jest.fn() },
      store: {
        findUnique: jest.fn().mockResolvedValue({id:storeId,ownerId:shopOwnerId,isActive:true}),
        findFirst: jest.fn().mockResolvedValue({ id: storeId }),
        findMany: jest.fn().mockResolvedValue([{ id: storeId }]),
      },
      product: {
        findUnique: productFindMock,
        findFirst: productFindMock,
        findMany: jest.fn(async () => { const p = await productFindMock(); return p ? [p] : []; }),
      },
      collaboratorProfile: {
        findUnique: jest.fn().mockResolvedValue({ socialLinksJson: {} }),
      },
      exclusiveDealProposal: {
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      referralLink: { update: jest.fn() },
      storeCollaborator: { findUnique: jest.fn().mockResolvedValue({ status: 'APPROVED' }), findMany: jest.fn().mockResolvedValue([{ storeId }]) },
      conversation: {
        findFirst: jest.fn().mockResolvedValue({ id: conversationId }),
        create: jest.fn(),
      },
      $transaction: jest.fn((callback: (client: any) => unknown) =>
        callback(tx),
      ),
    };
    chatGateway = { broadcastNewMessage: jest.fn() };
    referralLinksService = {
      createReferralLink: jest.fn().mockResolvedValue({
        id: '77777777-7777-4777-8777-777777777777',
        productId,
        shortCode: 'VIP12345',
        shortUrl: 'http://localhost:5173/r/VIP12345',
      }),
    };
    service = new AffiliateDealsService(
      prisma,
      chatGateway,
      referralLinksService,
    );
    tx.product = { ...prisma.product, findMany: jest.fn(async () => [{ id: productId, storeId, title: 'Serum', sku: 'SERUM', price: 350000, floorPrice: 150000, variants: [], isAffiliateEnabled: true }]) };
    tx.user = { findUnique: jest.fn(async (args: any) => args.select ? { isActive: true, isDeleted: false, role: 'SHOP_MANAGER' } : prisma.user.findUnique(args)) };
    tx.store = prisma.store;
    tx.exclusiveDealProduct = { createMany: jest.fn(), upsert: jest.fn() };
    tx.couponProduct.createMany = jest.fn();
    tx.referralLink.updateMany = jest.fn();
    tx.$queryRaw = jest.fn().mockResolvedValue([{ locked: 1 }]);
    tx.auditLog = { create: jest.fn(),findMany:jest.fn(async()=>[]),findFirst:jest.fn(async()=>null) };
    prisma.auditLog=tx.auditLog;
    tx.conversation.findFirst = prisma.conversation.findFirst;
    tx.conversation.create = prisma.conversation.create;
    tx.exclusiveDealProposal.findFirst = prisma.exclusiveDealProposal.findFirst;
    tx.exclusiveDealProposal.updateMany =
      prisma.exclusiveDealProposal.updateMany;
    tx.exclusiveDealProposal.findUnique = jest.fn(async (args: any) => {
      const proposal = await prisma.exclusiveDealProposal.findUnique(args);
      if (!proposal) return proposal;
      return {
        ...proposal,
        collaborator: { fullName: 'Mai Anh', isActive: true, isDeleted: false, role: 'COLLABORATOR', collaboratorProfile: { kycStatus: 'VERIFIED' }, ...proposal.collaborator },
        store: { isActive: true, isDeleted: false, ...proposal.store },
        product: {
          isActive: true,
          isDeleted: false,
          isAffiliateEnabled: true,
          moderationStatus: 'APPROVED',
          ...proposal.product,
        },
      };
    });
  });

  it('requires explicit video review commitment before accepting a proposal', async () => {
    await expect(
      service.createProposal(collaboratorId, {
        targetRevenue: 10000000,
        commitmentDays: 30,
        productId,
        proposedCommissionRate: 12,
        salesCommitment: 'Review video',
        videoReviewCommitment: false,
      }),
    ).rejects.toThrow('video review');
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('blocks deal proposals until KOL KYC is verified', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: collaboratorId,
      role: 'COLLABORATOR',
      isActive: true,
      deletedAt: null,
      collaboratorProfile: { kycStatus: 'UNVERIFIED' },
    });

    await expect(
      service.createProposal(collaboratorId, {
        targetRevenue: 10000000,
        commitmentDays: 30,
        videoReviewCommitment: true,
        productId,
        proposedCommissionRate: 25,
        salesCommitment: 'Tạo 4 video, mục tiêu 80 đơn hàng.',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(tx.exclusiveDealProposal.create).not.toHaveBeenCalled();
  });

  it.each([null, 'PENDING', 'REJECTED'])(
    'refuses a KOL deal when cooperation is %s',
    async (status) => {
      prisma.user.findUnique.mockResolvedValue({
        id: collaboratorId,
        role: 'COLLABORATOR',
        isActive: true,
        isDeleted: false,
        collaboratorProfile: { kycStatus: 'VERIFIED' },
      });
      prisma.product.findUnique.mockResolvedValue({
        id: productId,
        storeId,
        store: { id: storeId, isActive: true, isDeleted: false },
      });
      tx.storeCollaborator.findUnique.mockResolvedValue(status ? { status } : null);

      await expect(service.createProposal(collaboratorId, {
        productId,
        targetOrders: 30,
        commitmentDays: 14,
        proposedCommissionRate: 16,
        salesCommitment: 'Review video và bán hàng',
        videoReviewCommitment: true,
      })).rejects.toThrow('hợp tác');
      expect(tx.exclusiveDealProposal.create).not.toHaveBeenCalled();
    },
  );

  it.each([
    [{ targetRevenue: 10000000, targetOrders: 80 }, { targetRevenue: 10000000, targetOrders: null }],
    [{ targetOrders: 80 }, { targetRevenue: null, targetOrders: 80 }],
  ])('sends a verified KOL proposal with KPI %j into chat without auto-approving', async (input, kpi) => {
    prisma.user.findUnique.mockResolvedValue({
      id: collaboratorId,
      role: 'COLLABORATOR',
      isActive: true,
      deletedAt: null,
      collaboratorProfile: { kycStatus: 'VERIFIED' },
    });
    prisma.product.findFirst.mockResolvedValue({
      id: productId,
      storeId,
      title: 'Serum',
      imageUrl: null,
      price: 350000,
      customCommissionRate: 15,
      isActive: true,
      isAffiliateEnabled: true,
      deletedAt: null,
      store: {
        id: storeId,
        name: 'Sora Skin',
        ownerId: shopOwnerId,
        isActive: true,
        deletedAt: null,
        defaultCommissionRate: 10,
      },
    });
    const createdProposal = {
      id: proposalId,
      collaboratorId,
      storeId,
      productId,
      conversationId,
      proposedCommissionRate: 12,
      salesCommitment: 'Tạo 4 video, mục tiêu 80 đơn hàng.',
      status: 'PENDING',
      product: { id: productId, title: 'Serum', imageUrl: null, price: 350000 },
      store: { id: storeId, name: 'Sora Skin' },
    };
    tx.exclusiveDealProposal.create.mockResolvedValue(createdProposal);
    tx.chatMessage.create.mockResolvedValue({
      id: 'message-1',
      messageText: 'deal card',
    });

    const result = await service.createProposal(collaboratorId, {
      ...input,
      commitmentDays: 30,
      videoReviewCommitment: true,
      productId,
      proposedCommissionRate: 12,
      salesCommitment: 'Tạo 4 video, mục tiêu 80 đơn hàng.',
    });

    expect(result.status).toBe('PENDING');
    expect(tx.exclusiveDealProposal.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          ...kpi,
          proposedCommissionRate: expect.anything(),
        }),
      }),
    );
    expect(tx.chatMessage.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ conversationId }),
      }),
    );
    expect(JSON.parse(tx.chatMessage.create.mock.calls[0][0].data.messageText)).toMatchObject(kpi);
    expect(chatGateway.broadcastNewMessage).toHaveBeenCalledWith(
      conversationId,
      expect.objectContaining({ id: 'message-1' }),
      shopOwnerId,
    );
    expect(prisma.conversation.create).not.toHaveBeenCalled();
  });

  it.each([{code:'COSMETICS',category:'Mỹ phẩm & Chăm sóc da',base:12,threshold:18,cap:25,rate:17,expected:'APPROVED'},
    {code:'COSMETICS',category:'Mỹ phẩm & Chăm sóc da',base:12,threshold:18,cap:30,rate:28,expected:'PENDING_ADMIN_APPROVAL'},
    {code:'ELECTRONICS',category:'Điện tử & Gia dụng',base:4,threshold:7,cap:10,rate:8,expected:'PENDING_ADMIN_APPROVAL'}])('routes $code approvals ($rate%) using the current industry threshold ($threshold%)',async f=>{
    prisma.store.findUnique.mockResolvedValue({id:storeId,categoryName:f.category,isActive:true});
    tx.auditLog.findFirst.mockResolvedValue({id:'industry-v1',details:{after:{baseRate:f.base,shopApprovalMaxRate:f.threshold,adminCeilingRate:f.cap,maxVoucherRate:5,maxMonthlyBonusRate:2,tierMultipliers:{bronze:1,silver:1.08,gold:1.16,diamond:1.25}}}});
    prisma.exclusiveDealProposal.findUnique.mockResolvedValue({id:proposalId,collaboratorId,storeId,productId,conversationId,status:'PENDING',proposedCommissionRate:f.rate,targetOrders:30,commitmentDays:14,
      store:{id:storeId,categoryName:f.category,ownerId:shopOwnerId,name:'Store'},product:{id:productId,title:'Product'},referralLink:null});
    tx.chatMessage.create.mockResolvedValue({id:'message'});
    tx.user.findMany=jest.fn(async()=>[]);
    const result=await service.approveProposal(proposalId,shopOwnerId,'SHOP_MANAGER');
    expect(result.status).toBe(f.expected);
    if(f.expected==='PENDING_ADMIN_APPROVAL')expect(referralLinksService.createReferralLink).not.toHaveBeenCalled();
  });

  it('blocks a pending Deal after Admin lowers the industry ceiling, but still permits rejection',async()=>{
    prisma.store.findUnique.mockResolvedValue({id:storeId,categoryName:'Điện tử & Gia dụng'});
    tx.auditLog.findFirst.mockResolvedValue({id:'new-policy',details:{after:{baseRate:4,shopApprovalMaxRate:7,adminCeilingRate:10,maxVoucherRate:5,maxMonthlyBonusRate:2,tierMultipliers:{bronze:1,silver:1.08,gold:1.16,diamond:1.25}}}});
    prisma.exclusiveDealProposal.findUnique.mockResolvedValue({id:proposalId,collaboratorId,storeId,productId,conversationId,status:'PENDING',proposedCommissionRate:11,store:{id:storeId},product:{id:productId},referralLink:null});
    await expect(service.approveProposal(proposalId,shopOwnerId,'SHOP_MANAGER')).rejects.toThrow('10%');
    expect(referralLinksService.createReferralLink).not.toHaveBeenCalled();
  });

  it('turns an approved proposal into one collaborator-bound VIP referral link', async () => {
    prisma.exclusiveDealProposal.findUnique.mockResolvedValue({
      id: proposalId,
      collaboratorId,
      storeId,
      productId,
      conversationId,
      proposedCommissionRate: 13,
      targetOrders: 80,
      commitmentDays: 30,
      status: 'PENDING',
      store: { id: storeId, ownerId: shopOwnerId, defaultCommissionRate: 10 },
      product: { id: productId, title: 'Serum', customCommissionRate: 15 },
      collaborator: { fullName: 'Mai Anh' },
      referralLink: null,
    });
    prisma.store.findUnique.mockResolvedValue({
      id: storeId,
      ownerId: shopOwnerId,
      name: 'Sora Skin',
      deletedAt: null,
    });
    prisma.exclusiveDealProposal.findFirst.mockResolvedValue({
      id: 'previous-deal',
      approvedCommissionRate: 12,
    });
    tx.chatMessage.create.mockResolvedValue({ id: 'decision-message' });

    const result = await service.approveProposal(
      proposalId,
      shopOwnerId,
      'SHOP_MANAGER',
      {
        discountPercent: 7,
        minimumOrderAmount: 250000,
        maximumDiscountAmount: 60000,
        usageLimitTotal: 30,
        budgetTotal: 1500000,
        validDays: 45,
      },
    );

    expect(tx.exclusiveDealProposal.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: proposalId },
        data: expect.objectContaining({
          status: 'APPROVED',
          approvedCommissionRate: 13,
        }),
      }),
    );
    expect(referralLinksService.createReferralLink).toHaveBeenCalledWith(
      collaboratorId,
      expect.objectContaining({ productId, exclusiveDealId: proposalId }),
      undefined,
      tx,
    );
    expect(result.approvedCommissionRate).toBe(13);
    expect(result.vipVoucherCode).toBeNull();
    expect(tx.coupon.create).not.toHaveBeenCalled();
    const decisionCard = JSON.parse(
      tx.chatMessage.create.mock.calls[0][0].data.messageText,
    );
    expect(decisionCard).toEqual(
      expect.objectContaining({
        previousCommissionRate: 12,
        approvedCommissionRate: 13,
      }),
    );
    expect(chatGateway.broadcastNewMessage).toHaveBeenCalledWith(
      conversationId,
      expect.objectContaining({ id: 'decision-message' }),
      collaboratorId,
    );
  });

  it('allows one higher-rate renegotiation while retaining the active deal during review', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: collaboratorId,
      role: 'COLLABORATOR',
      isActive: true,
      deletedAt: null,
      collaboratorProfile: { kycStatus: 'VERIFIED' },
    });
    prisma.product.findFirst.mockResolvedValue({
      id: productId,
      storeId,
      title: 'Serum',
      imageUrl: null,
      price: 350000,
      customCommissionRate: 25,
      isActive: true,
      isAffiliateEnabled: true,
      deletedAt: null,
      store: {
        id: storeId,
        name: 'Sora Skin',
        ownerId: shopOwnerId,
        isActive: true,
        deletedAt: null,
        defaultCommissionRate: 10,
      },
    });
    prisma.exclusiveDealProposal.findFirst.mockImplementation(
      ({ where }: any) =>
        where.status === 'APPROVED'
          ? { id: 'previous-deal', approvedCommissionRate: 12 }
          : null,
    );
    tx.exclusiveDealProposal.create.mockResolvedValue({
      id: proposalId,
      collaboratorId,
      storeId,
      productId,
      conversationId,
      proposedCommissionRate: 13,
      salesCommitment: 'Tăng doanh số trong tháng này',
      status: 'PENDING',
    });
    tx.chatMessage.create.mockImplementation(async ({ data }: any) => ({
      id: 'revision-message',
      messageText: data.messageText,
    }));

    const result = await service.createProposal(collaboratorId, {
        targetRevenue: 10000000,
        commitmentDays: 30,
      videoReviewCommitment: true,
      productId,
      proposedCommissionRate: 13,
      targetOrders: 80,

      salesCommitment: 'Tăng doanh số trong tháng này',
    });

    expect(result.status).toBe('PENDING');
    const proposalCard = JSON.parse(
      tx.chatMessage.create.mock.calls[0][0].data.messageText,
    );
    expect(proposalCard).toEqual(
      expect.objectContaining({
        currentCommissionRate: 12,
        proposedCommissionRate: 13,
        isRevision: true,
      }),
    );
  });

  it('does not approve a proposal below the current VIP rate', async () => {
    prisma.exclusiveDealProposal.findUnique.mockResolvedValue({
      id: proposalId,
      collaboratorId,
      storeId,
      productId,
      conversationId,
      proposedCommissionRate: 12,
      targetOrders: 30,
      commitmentDays: 30,
      status: 'PENDING',
      store: { id: storeId, ownerId: shopOwnerId, defaultCommissionRate: 10 },
      product: { id: productId, title: 'Serum', customCommissionRate: 30 },
      referralLink: null,
    });
    prisma.store.findUnique.mockResolvedValue({
      id: storeId,
      ownerId: shopOwnerId,
      name: 'Sora Skin',
      deletedAt: null,
    });
    prisma.exclusiveDealProposal.findFirst.mockResolvedValue({
      id: 'current',
      approvedCommissionRate: 13,
    });

    await expect(
      service.approveProposal(proposalId, shopOwnerId, 'SHOP_MANAGER'),
    ).rejects.toThrow('VIP');
    expect(prisma.exclusiveDealProposal.updateMany).not.toHaveBeenCalled();
    expect(referralLinksService.createReferralLink).not.toHaveBeenCalled();
  });
  it('Shop kết thúc deal lần thứ tư không được tự khóa quyền nhận mẫu toàn sàn', async () => {
    prisma.exclusiveDealProposal.findUnique.mockResolvedValue({
      id: proposalId,
      storeId,
      collaboratorId,
      status: 'APPROVED',
      targetOrders: 10,
      commitmentDays: 30,
      commitmentStartedAt: new Date('2020-01-01'),
      commitmentEndsAt: new Date('2020-02-01'),
      settlementEndsAt: new Date('2020-02-15'),
      closedAt: null,
      product: { title: 'Sản phẩm' },
    });
    prisma.exclusiveDealProposal.update = jest.fn().mockResolvedValue({});
    prisma.store.findUnique.mockResolvedValue({
      id: storeId,
      ownerId: shopOwnerId,
    });
    prisma.collaboratorProfile = {
      findUnique: jest.fn().mockResolvedValue({
        id: 'profile-1',
        socialLinksJson: { dealViolations: { count: 3 } },
        sampleRequestsBlockedAt: null,
      }),
      update: jest.fn().mockResolvedValue({}),
    };
    prisma.order = { count: jest.fn().mockResolvedValue(0) };
    tx.order = prisma.order;
    tx.$queryRaw = jest.fn().mockResolvedValue([]);
    tx.exclusiveDealProposal.findUnique =
      prisma.exclusiveDealProposal.findUnique;
    tx.exclusiveDealProposal.updateMany = jest
      .fn()
      .mockResolvedValue({ count: 1 });
    tx.collaboratorProfile = prisma.collaboratorProfile;
    tx.auditLog = { create: jest.fn(),findMany:jest.fn(async()=>[]),findFirst:jest.fn(async()=>null) };
    prisma.auditLog=tx.auditLog;
    jest
      .spyOn(service as any, 'appendDecisionMessage')
      .mockResolvedValue(undefined);
    const result = await service.terminateDeal(
      proposalId,
      shopOwnerId,
      'SHOP_MANAGER',
      { reason: 'Không hoàn thành cam kết', escalateDispute: true },
    );
    expect(result.sampleRequestsBlocked).toBe(false);
    const update = prisma.collaboratorProfile.update.mock.calls[0][0].data;
    expect(update).not.toHaveProperty('sampleRequestsBlockedAt');
    expect(update).not.toHaveProperty('sampleRequestsBlockReason');
  });

  it('allows shop manager to proactively propose an exclusive deal offer to a KOL', async () => {
    prisma.product.findFirst.mockResolvedValue({
      id: productId,
      storeId,
      title: 'Serum Phục Hồi',
      imageUrl: 'http://img.test/serum.png',
      price: 350000,
      customCommissionRate: 15,
      isActive: true,
      isAffiliateEnabled: true,
      deletedAt: null,
      store: {
        id: storeId,
        name: 'Sora Skin',
        ownerId: shopOwnerId,
        isActive: true,
        deletedAt: null,
        defaultCommissionRate: 10,
      },
    });
    prisma.store.findUnique.mockResolvedValue({
      id: storeId,
      ownerId: shopOwnerId,
      name: 'Sora Skin',
      deletedAt: null,
    });
    prisma.user.findUnique.mockResolvedValue({
      id: collaboratorId,
      role: 'COLLABORATOR',
      isActive: true,
      deletedAt: null,
      collaboratorProfile: { kycStatus: 'VERIFIED' },
    });
    const createdProposal = {
      id: proposalId,
      collaboratorId,
      storeId,
      productId,
      conversationId,
      proposedCommissionRate: 14,
      salesCommitment: 'Shop mời độc quyền 14%',
      status: 'PENDING',
      product: { id: productId, title: 'Serum Phục Hồi', imageUrl: 'http://img.test/serum.png', price: 350000 },
      store: { id: storeId, name: 'Sora Skin' },
    };
    tx.exclusiveDealProposal.create.mockResolvedValue(createdProposal);
    tx.chatMessage.create.mockResolvedValue({
      id: 'message-shop-offer',
      messageText: 'shop offer deal card',
    });

    const result = await service.createShopOffer(shopOwnerId, 'SHOP_MANAGER' as any, {
      collaboratorId,
      productId,
      proposedCommissionRate: 14,
      targetOrders: 50,
      commitmentDays: 14,
      salesCommitment: 'Shop mời độc quyền 14%',
    });

    expect(result.status).toBe('PENDING');
    expect(result.proposedCommissionRate).toBe(14);
    expect(tx.exclusiveDealProposal.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          collaboratorId,
          storeId,
          productId,
          initiatedById: shopOwnerId,
          offerTerms: expect.objectContaining({ discountPercent: 5 }),
          proposedCommissionRate: expect.anything(),
        }),
      }),
    );
    expect(chatGateway.broadcastNewMessage).toHaveBeenCalledWith(
      conversationId,
      expect.objectContaining({ id: 'message-shop-offer' }),
      collaboratorId,
    );
  });

  it('shows the recipient a legacy Shop offer with default coupon terms', async () => {
    prisma.exclusiveDealProposal.findUnique.mockResolvedValue({
      id: proposalId,
      status: 'PENDING',
      collaboratorId,
      storeId,
      initiatedById: shopOwnerId,
      offerTerms: null,
      store: { isDeleted: false },
      referralLink: null,
    });
    const state = await service.getProposalState(proposalId, collaboratorId, 'COLLABORATOR' as any);
    expect(state.initiatorRole).toBe('SHOP_MANAGER');
    expect(state.couponTerms).toMatchObject({ discountPercent: 5, usageLimitTotal: 20 });
    expect(couponTerms({})).toMatchObject({ discountPercent: 5, usageLimitTotal: 20 });
  });
  it('returns current product imagery and KPI terms for old chat cards', async () => {
    const product = { id: productId, title: 'Product', imageUrl: '/uploads/product.png', price: 390000 };
    prisma.exclusiveDealProposal.findUnique.mockResolvedValue({
      id: proposalId, collaboratorId, storeId, status: 'APPROVED',
      targetOrders: 30, targetRevenue: 20000000, commitmentDays: 14,
      salesCommitment: 'Review plan', store: { isDeleted: false, name: 'Store' },
      product, scopeProducts: [], referralLink: null,
    });
    const result = await service.getProposalState(proposalId, collaboratorId, 'COLLABORATOR' as any);
    expect(result).toMatchObject({ product, products: [product], targetOrders: 30, targetRevenue: 20000000, commitmentDays: 14, publicCommissionRate: 10 });
  });

  describe('store staff access', () => {
    beforeEach(() => {
      prisma.store.findUnique.mockResolvedValue({
        id: storeId,
        ownerId: shopOwnerId,
      });
      prisma.exclusiveDealProposal.findUnique.mockResolvedValue({
        id: proposalId,
        storeId,
        collaboratorId,
      });
      prisma.exclusiveDealProposal.findMany = jest.fn().mockResolvedValue([]);
    });

    it('allows assigned staff to read progress without pretending to be the owner', async () => {
      await expect(
        service.getProgress(proposalId, 'staff', 'SHOP_MANAGER'),
      ).resolves.toBeDefined();
      expect(prisma.store.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: storeId,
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
    });

    it('rejects an unassigned manager before updating or creating a referral', async () => {
      prisma.store.findFirst.mockResolvedValue(null);
      await expect(
        service.approveProposal(proposalId, 'stranger', 'SHOP_MANAGER'),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.exclusiveDealProposal.updateMany).not.toHaveBeenCalled();
      expect(referralLinksService.createReferralLink).not.toHaveBeenCalled();
    });

    it('rejects an unrelated collaborator without querying manager membership', async () => {
      await expect(
        service.getProgress(proposalId, 'other-kol', 'COLLABORATOR'),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.store.findFirst).not.toHaveBeenCalled();
    });

    it('does not expose a soft-deleted store', async () => {
      prisma.store.findUnique.mockResolvedValue({
        id: storeId,
        ownerId: shopOwnerId,
        isDeleted: true,
      });
      await expect(
        service.getProgress(proposalId, shopOwnerId, 'SHOP_MANAGER'),
      ).rejects.toThrow('Không tìm thấy');
    });

    it('scopes the proposal list to the stores managed by the current user', async () => {
      await service.getShopProposals('staff', 'SHOP_MANAGER');
      expect(prisma.exclusiveDealProposal.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            collaborator: { isDeleted: false },
            store: expect.objectContaining({
              isDeleted: false,
              OR: expect.any(Array),
            }),
          },
        }),
      );
    });

    it('does not reuse the active-partners cache after a store assignment is removed', async () => {
      const cache: any = { get: jest.fn(), set: jest.fn() };
      service = new AffiliateDealsService(
        prisma,
        chatGateway,
        referralLinksService,
        cache,
      );
      await service.getShopActivePartners('staff', 'SHOP_MANAGER');
      prisma.store.findMany.mockResolvedValue([]);
      await service.getShopActivePartners('staff', 'SHOP_MANAGER');
      expect(cache.get.mock.calls[0][0]).not.toBe(cache.get.mock.calls[1][0]);
      expect(
        prisma.exclusiveDealProposal.findMany.mock.calls[1][0].where.storeId,
      ).toEqual({ in: [] });
    });

    it('prioritizes pending or active deals over expired deals and includes commitmentDays and isExpired metadata', async () => {
      const now = Date.now();
      prisma.storeCollaborator.findMany.mockResolvedValue([{ storeId }]);
      prisma.product.findMany.mockResolvedValue([
        { id: 'p-pending', title: 'Trà Hoa Cúc', imageUrl: null, price: 135000, storeId, store: { id: storeId, name: 'GreenBio', categoryName: 'Dinh dưỡng & Sức khỏe' } },
        { id: 'p-expired', title: 'Vitamin C', imageUrl: null, price: 390000, storeId, store: { id: storeId, name: 'GreenBio', categoryName: 'Dinh dưỡng & Sức khỏe' } },
      ]);
      prisma.exclusiveDealProposal.findMany.mockResolvedValue([
        { id: 'deal-expired', storeId, productId: 'p-pending', scopeType: 'SINGLE_PRODUCT', scopeProducts: [], status: 'APPROVED', proposedCommissionRate: 14, approvedCommissionRate: 14, targetOrders: 30, commitmentDays: 14, commitmentStartedAt: new Date(now - 30 * 86400000), commitmentEndsAt: new Date(now - 2 * 86400000), createdAt: new Date(now - 30 * 86400000) },
        { id: 'deal-pending', storeId, productId: 'p-pending', scopeType: 'SINGLE_PRODUCT', scopeProducts: [], status: 'PENDING', proposedCommissionRate: 25, approvedCommissionRate: null, targetOrders: 30, commitmentDays: 14, commitmentStartedAt: null, commitmentEndsAt: null, createdAt: new Date(now - 86400000) },
        { id: 'deal-old', storeId, productId: 'p-expired', scopeType: 'SINGLE_PRODUCT', scopeProducts: [], status: 'APPROVED', proposedCommissionRate: 16, approvedCommissionRate: 16, targetOrders: 20, commitmentDays: 30, commitmentStartedAt: new Date(now - 45 * 86400000), commitmentEndsAt: new Date(now - 5 * 86400000), createdAt: new Date(now - 45 * 86400000) },
      ]);
      prisma.user.findUnique.mockResolvedValue({ id: collaboratorId, collaboratorProfile: { tier: { name: 'Đồng' } } });

      const rows = await service.getCollaboratorDealProducts(collaboratorId, storeId);
      const pendingRow = rows.find((r) => r.id === 'p-pending');
      const expiredRow = rows.find((r) => r.id === 'p-expired');
      expect(pendingRow?.activeDeal).toMatchObject({ id: 'deal-pending', status: 'PENDING', effectiveRate: 25, commitmentDays: 14, isLocked: true, isExpired: false });
      expect(expiredRow?.activeDeal).toMatchObject({ id: 'deal-old', status: 'APPROVED', effectiveRate: 16, commitmentDays: 30, isLocked: false, isExpired: true });
    });

  });
});
