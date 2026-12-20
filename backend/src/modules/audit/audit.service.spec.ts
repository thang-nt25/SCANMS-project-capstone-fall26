import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { AuditService } from './audit.service';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { QueryAuditLogsDto } from './dto/audit.dto';

describe('Audit filters, export and complete statistics', () => {
  let prisma: any;
  let service: AuditService;
  beforeEach(() => {
    prisma = {
      auditLog: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        groupBy: jest.fn().mockResolvedValue([]),
      },
      user: { findMany: jest.fn().mockResolvedValue([]) },
    };
    service = new AuditService(prisma);
  });
  it('labels marketing decisions without exposing placement identifiers', async () => {
    const placementId = 'e3304789-20bc-4a69-8530-0e0036a764ef';
    prisma.sponsoredPlacement = { findMany: jest.fn().mockResolvedValue([
      { id: placementId, headline: 'Sale', store: { name: 'Sora' } },
    ]) };
    prisma.auditLog.findMany.mockResolvedValue([{ id: '1', action: 'SPONSORSHIP_REVIEWED',
      details: { placementId, decision: 'APPROVE' }, createdAt: new Date() }]);
    const result = await service.getAuditLogs({ reviewScope: 'sponsorship' });
    expect(result.data.items[0].details).toEqual({ headline: 'Sale', storeName: 'Sora', decision: 'APPROVE' });
  });
  it('resolves missing coupon codes without exposing internal identifiers', async () => {
    const couponId = 'e3304789-20bc-4a69-8530-0e0036a764ef';
    prisma.coupon = { findMany: jest.fn().mockResolvedValue([{ id: couponId, displayCode: 'PUN1' }]) };
    prisma.auditLog.findMany.mockResolvedValue([{ id: '1', action: 'COUPON_APPROVED_BY_MANAGER',
      details: { couponId }, createdAt: new Date() }]);
    const result = await service.getAuditLogs({ reviewScope: 'coupons' });
    expect(result.data.items[0].details).toEqual({ displayCode: 'PUN1' });
  });
  it.each(['', ' đăng nhập '])('accepts the search parameter from installed Android builds: %s', async search => {
    const query = plainToInstance(QueryAuditLogsDto, { page: '1', limit: '20', search });
    expect(await validate(query, { whitelist: true, forbidNonWhitelisted: true })).toEqual([]);
    await service.getAuditLogs(query);
    const where = prisma.auditLog.count.mock.calls[0][0].where;
    if (search.trim()) expect(where.AND[0].OR).toContainEqual({ action: { contains: search.trim(), mode: 'insensitive' } });
    else expect(where.AND[0].action.notIn).toContain('ANALYTICS_PAGE_VIEW');
  });
  it('prefers keyword when an older search parameter is also supplied', async () => {
    await service.getAuditLogs({ keyword: 'new', search: 'old' });
    expect(prisma.auditLog.count.mock.calls[0][0].where.AND[0].OR).toContainEqual({ action: { contains: 'new', mode: 'insensitive' } });
  });
  it('classifies automated flags as review warnings and login requests without inferring success', () => {
    expect(service.resolveActionMeta('AI_FRAUD_FLAG')).toMatchObject({
      category: 'AI_SECURITY',
      severity: 'WARN',
    });
    expect(
      service.resolveActionMeta('HTTP_POST_AuthController_login'),
    ).toMatchObject({ severity: 'INFO', nameVi: 'Yêu cầu đăng nhập' });
  });
  it('keeps product views available separately without returning technical request data', async () => {
    const action = 'HTTP_POST_PublicProductsController_trackAnalytics';
    prisma.auditLog.findMany.mockResolvedValue([{
      action, createdAt: new Date(), ipAddress: '127.0.0.1', user: null,
      details: {route:'/api/private', method:'POST', input:{event:'page_view', metadata:{sku:'SP-16108', storeName:'Vela Store', storeId:'internal'}}},
    }]);
    const result = await service.getAuditLogs({action});
    expect(prisma.auditLog.count.mock.calls[0][0].where.AND).toEqual([{action}]);
    expect(result.data.items[0].ipAddress).toBeNull();
    expect(result.data.items[0].details).toEqual({input:{event:'page_view',metadata:{sku:'SP-16108',storeName:'Vela Store'}}});
  });
  it('preserves missing IP and system actor data without inventing an address', async () => {
    prisma.auditLog.findMany.mockResolvedValue([
      {
        id: 'log',
        action: 'AI_FRAUD_FLAG',
        createdAt: new Date(),
        details: { riskScore: 80 },
        ipAddress: null,
        user: null,
      },
    ]);
    const result = await service.getAuditLogs({});
    expect(result.data.items[0]).toMatchObject({
      ipAddress: null,
      severity: 'WARN',
      actor: { email: '' },
    });
  });
  it('combines exact action, inferred category and severity instead of overriding them', async () => {
    prisma.auditLog.findMany.mockResolvedValueOnce([
      { action: 'FRAUD_MITIGATION_RESOLVE' },
    ]);
    await service.getAuditLogs({
      action: 'FRAUD_MITIGATION_RESOLVE',
      category: 'AI_SECURITY',
      severity: 'CRITICAL',
    });
    const where = prisma.auditLog.count.mock.calls[0][0].where;
    expect(where.AND).toContainEqual({ action: 'FRAUD_MITIGATION_RESOLVE' });
    expect(
      where.AND.some((condition: any) =>
        condition.action?.in?.includes('FRAUD_MITIGATION_RESOLVE'),
      ),
    ).toBe(true);
    expect(prisma.auditLog.findMany.mock.calls[1][0].where).toEqual(where);
  });
  it('exports the same category, severity and period filters as the list', async () => {
    const filters = {
      category: 'AI_SECURITY' as const,
      severity: 'CRITICAL' as const,
      startDate: '2026-10-01T00:00:00Z',
    };
    await service.getAuditLogs(filters);
    const where = prisma.auditLog.count.mock.calls[0][0].where;
    await service.exportAuditLogsCsv(filters);
    expect(prisma.auditLog.findMany.mock.calls.at(-1)[0].where).toEqual(where);
  });
  it('searches Log/Event UUIDs without sending malformed UUIDs to postgres', async () => {
    const id = '12345678-1234-1234-1234-123456789012';
    await service.getAuditLogs({ keyword: id });
    expect(
      prisma.auditLog.count.mock.calls[0][0].where.AND[0].OR,
    ).toContainEqual({ eventId: id });
  });
  it('rejects shop access to platform audit data', async () => {
    await expect(
      service.getAuditLogs({}, { role: 'SHOP_MANAGER' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
  it('rejects inverted date ranges', async () => {
    await expect(
      service.getAuditLogs({ startDate: '2026-10-20', endDate: '2026-10-18' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
  it('redacts legacy secrets and neutralizes formula cells in CSV exports', async () => {
    prisma.auditLog.findMany.mockResolvedValue([
      {
        id: 'id',
        action: 'USER_LOGIN',
        createdAt: new Date(),
        details: { password: 'legacy-secret' },
        user: { fullName: '=HYPERLINK("x")' },
      },
    ]);
    const result = await service.exportAuditLogsCsv({});
    expect(result.csvContent).not.toContain('legacy-secret');
    expect(result.csvContent).not.toMatch(/password|JSON|USER_LOGIN|Địa chỉ IP/);
    expect(result.csvContent).toContain('Đăng nhập hệ thống');
    expect(result.csvContent).toContain("'=HYPERLINK");
  });
  it('aggregates beyond the old 1000-record sample limit', async () => {
    prisma.auditLog.count.mockResolvedValue(2500);
    prisma.auditLog.groupBy.mockResolvedValue([
      { action: 'AI_FRAUD_FLAG', userId: null, _count: { _all: 2500 } },
    ]);
    const result = await service.getAuditStats('all');
    expect(result.data.securityEventsCount).toBe(2500);
    expect(result.data.recentSeverityCounts.warn).toBe(2500);
    expect(result.data.recentSeverityCounts.critical).toBe(0);
    expect(result.data.categoryBreakdown[0].percentage).toBe(100);
  });
});
