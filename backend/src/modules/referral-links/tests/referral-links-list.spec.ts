import { ReferralLinksService, computeEffectiveStatus } from '../referral-links.service';

describe('Collaborator link list scope and pagination', () => {
  const createService = () => {
    const referralLink = {
      count: jest.fn().mockResolvedValue(16),
      findMany: jest.fn().mockResolvedValue([]),
      aggregate: jest.fn().mockResolvedValue({ _sum: { totalClicks: 474, uniqueClicks: 8, totalOrders: 42 } }),
    };
    const service = Object.create(ReferralLinksService.prototype);
    const order = { count: jest.fn().mockResolvedValue(8), groupBy: jest.fn() };
    Object.assign(service, { prisma: { referralLink, order }, getCurrentApprovedDeals: jest.fn().mockResolvedValue(new Map()), getPublicAppUrl: () => 'http://localhost:5173' });
    return { service: service as ReferralLinksService, referralLink, order };
  };
  it('reads current totals on tab return even when the cache has an older snapshot', async () => {
    const { service, referralLink } = createService();
    const cacheService = { get: jest.fn().mockResolvedValue({ summary: { totalClicks: 1 } }), set: jest.fn() };
    Object.assign(service, { cacheService });
    const result = await service.getCollaboratorLinks('own-kol', {} as any, true);
    expect(referralLink.findMany).toHaveBeenCalled();
    expect(result.summary.totalClicks).toBe(474);
    expect(cacheService.get).not.toHaveBeenCalled();
  });
  it.each(['DEAL', 'STANDARD', 'CAMPAIGN'])('applies %s filter before paging and uses the same scope for totals', async remuneration => {
    const { service, referralLink, order } = createService();
    const result = await service.getCollaboratorLinks('own-kol', { page: 2, limit: 10, remuneration } as any);
    const query = referralLink.findMany.mock.calls[0][0];
    expect(query.where).toMatchObject({ collaboratorId: 'own-kol', deletedAt: null });
    expect(query.skip).toBe(10);
    expect(query.take).toBe(10);
    expect(query.where.exclusiveDealId).toEqual(remuneration === 'DEAL' ? { not: null } : null);
    if (remuneration !== 'DEAL') expect(query.where.campaignId).toEqual(remuneration === 'CAMPAIGN' ? { not: null } : null);
    expect(referralLink.aggregate).toHaveBeenCalledWith({ where: query.where, _sum: { totalClicks: true, uniqueClicks: true } });
    expect(order.count).toHaveBeenCalledWith({ where: { status: { not: 'CANCELLED' }, referralLink: { is: query.where } } });
    expect(result.summary).toEqual({ totalClicks: 474, uniqueClicks: 8, totalOrders: 8 });
    expect(result.meta.totalPages).toBe(2);
  });
  it('excludes date-expired links from active status even when their stored status is active', async () => {
    const { service, referralLink } = createService();
    await service.getCollaboratorLinks('own-kol', { status: 'ACTIVE' } as any);
    const available = { is: { isActive: true, isDeleted: false, deletedAt: null } };
    expect(referralLink.findMany.mock.calls[0][0].where).toMatchObject({
      product: available, store: available,
    });
    expect(referralLink.findMany.mock.calls[0][0].where.AND).toEqual([{ OR: [{ expiresAt: null }, { expiresAt: { gte: expect.any(Date) } }] }]);
  });
  it('preserves explicitly expired status without an expiry date', () => {
    expect(computeEffectiveStatus({ status: 'EXPIRED', expiresAt: null, deletedAt: null } as any)).toBe('EXPIRED');
  });
  it('replaces stale zero and inflated counters with actual non-cancelled order counts', async () => {
    const { service, referralLink } = createService();
    referralLink.findMany.mockResolvedValue([
      { id: 'zero-counter', totalOrders: 0, _count: { orders: 2 }, product: { customCommissionRate: null, store: { defaultCommissionRate: 10 } } },
      { id: 'inflated-counter', totalOrders: 37, _count: { orders: 2 }, product: { customCommissionRate: null, store: { defaultCommissionRate: 10 } } },
    ] as any);
    const result = await service.getCollaboratorLinks('own-kol', {} as any);
    expect(result.data.map(row => row.totalOrders)).toEqual([2, 2]);
    expect(referralLink.findMany.mock.calls[0][0].include._count.select.orders.where).toEqual({ status: { not: 'CANCELLED' } });
  });
  it('sorts actual counts before paging, including links without orders', async () => {
    const { service, referralLink, order } = createService();
    referralLink.findMany.mockResolvedValueOnce([{ id: 'zero' }, { id: 'two' }, { id: 'five' }] as any).mockResolvedValueOnce([]);
    order.groupBy.mockResolvedValue([{ referralLinkId: 'two', _count: { _all: 2 } }, { referralLinkId: 'five', _count: { _all: 5 } }]);
    await service.getCollaboratorLinks('own-kol', { sortBy: 'totalOrders', sortOrder: 'desc', page: 2, limit: 1 } as any);
    expect(referralLink.findMany.mock.calls[1][0]).toMatchObject({ where: { id: { in: ['two'] } }, skip: 0, take: 1 });
  });
  it('uses actual non-cancelled orders for admin rows while preserving click counters', async () => {
    const { service, referralLink } = createService();
    referralLink.findMany.mockResolvedValueOnce([
      { channel: 'TIKTOK', totalClicks: 3, _count: { orders: 2 } },
      { channel: null, totalClicks: 0, _count: { orders: 0 } },
      { channel: 'TIKTOK', totalClicks: 471, _count: { orders: 6 } },
    ]).mockResolvedValueOnce([
      { id: 'stale-link', shortCode: 'stale', totalOrders: 37, totalClicks: 3, uniqueClicks: 2, _count: { orders: 2 } },
      { id: 'new-link', shortCode: 'new', totalOrders: 0, totalClicks: 0, uniqueClicks: 0, _count: { orders: 0 } },
    ] as any);
    const result = await service.getAdminReferralLinks({ page: 1, limit: 10 } as any);
    expect(result.data.map(row => [row.totalClicks, row.uniqueClicks, row.totalOrders])).toEqual([[3, 2, 2], [0, 0, 0]]);
    expect(referralLink.findMany.mock.calls[1][0].include._count.select.orders.where).toEqual({ status: { not: 'CANCELLED' } });
    expect(result.meta.channels).toEqual([
      { channel: 'TIKTOK', count: 2, clicks: 474, orders: 8 },
      { channel: null, count: 1, clicks: 0, orders: 0 },
    ]);
    expect(result.meta).toMatchObject({ total: 3, limit: 10, totalClicks: 474, totalOrders: 8 });
  });
  it('exports only report fields in stable batches using the admin filters', async () => {
    const { service, referralLink } = createService();
    referralLink.findMany.mockResolvedValueOnce([{ id: 'a', shortCode: 'ref', _count: { orders: 2 } }]);
    const query = { page: 2, search: 'test', channel: 'TIKTOK', from: '2026-12-01' } as any;
    const result = await service.getAdminLinkReport(query);
    expect(result.data[0]).toMatchObject({ shortUrl: 'http://localhost:5173/r/ref', totalOrders: 2 });
    expect(referralLink.findMany).toHaveBeenCalledTimes(1);
    const report = referralLink.findMany.mock.calls[0][0];
    expect(report).toMatchObject({ skip: 500, take: 500, orderBy: [{createdAt:'desc'},{id:'desc'}] });
    expect(report.select._count.select.orders.where).toEqual({ status: { not: 'CANCELLED' } });
    await service.getAdminReferralLinks(query);
    expect(report.where).toEqual(referralLink.findMany.mock.calls[1][0].where);
  });
  it('uses the same Vietnam date range for admin rows, clicks and converted orders', async () => {
    const { service, referralLink } = createService();
    await service.getAdminReferralLinks({ from: '2026-12-01', to: '2026-12-02' } as any);
    const where = referralLink.findMany.mock.calls[0][0].where;
    expect(where.createdAt).toEqual({ gte: new Date('2026-11-30T17:00:00Z'), lt: new Date('2026-12-02T17:00:00Z') });
    expect(referralLink.findMany.mock.calls[1][0].where).toEqual(where);
    expect(referralLink.findMany.mock.calls[0][0].select._count.select.orders.where).toEqual({ status: { not: 'CANCELLED' } });
  });
});
describe('Referral status and sharing', () => {
  const active = { isActive: true, isDeleted: false, deletedAt: null };
  function setup(deleted = false) {
    const link = { id: 'x', shortCode: 'test', collaboratorId: 'kol', status: 'PAUSED', product: { ...active, isDeleted: deleted }, store: active };
    const tx = { referralLink: { findFirst: async () => link, update: jest.fn(({ data }) => ({ ...link, ...data })) }, auditLog: { create: jest.fn() } };
    const cacheService = { set: jest.fn(), del: jest.fn() };
    const service = Object.assign(Object.create(ReferralLinksService.prototype), {
      prisma: { ...tx, $transaction: (fn: any) => fn(tx) }, cacheService, getPublicAppUrl: () => 'https://scanms.io.vn',
    });
    return { service, cacheService, tx };
  }
  it('refreshes the list and redirect caches on activation', async () => {
    const { service, cacheService } = setup();
    expect((await service.toggleLinkStatus('x', 'kol')).status).toBe('ACTIVE');
    expect(cacheService.del).toHaveBeenCalledWith('ref_link:test');
    expect(cacheService.set).toHaveBeenCalledWith('ref:click-version:kol', expect.any(String), 120);
  });
  it('rejects reactivation for a removed product before writing', async () => {
    const { service, tx } = setup(true);
    await expect(service.toggleLinkStatus('x', 'kol')).rejects.toThrow(/Sản phẩm/);
    expect(tx.referralLink.update).not.toHaveBeenCalled();
  });
});
