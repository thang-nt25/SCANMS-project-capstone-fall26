import { ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { UserRole } from '@prisma/client';
import request from 'supertest';
import { CommissionSettingsService } from './commission-settings.service';
import { COMMISSION_SETTINGS_ACTION, DEFAULT_COMMISSION_SETTINGS, policyAt, validCommissionSettings } from './commission-settings';
import { tierBonusByName, precedenceCommissionRate } from './commission-policy';
import { ProductsController } from '../products/products.controller';
import { ProductEntryPolicyService } from '../products/product-entry-policy.service';
import { ProductEvidenceService } from '../products/product-evidence.service';
import { ProductsService } from '../products/products.service';
import { ReviewEvidenceService } from '../products/review-evidence.service';
import { PricingEstimatePolicyService } from '../pricing/pricing-estimate-policy.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';

describe('effective commission policy', () => {
  const settings = { baseRate: 12, approvalThreshold: 20, maxRate: 30, tierBonuses: { bronze: 0, silver: 2, gold: 4, diamond: 6 } };
  let db: any, events: any[], service: CommissionSettingsService;
  const body = () => ({ ...settings, tierBonuses: { ...settings.tierBonuses }, effectiveAt: new Date(Date.now() + 60000).toISOString(), expectedVersion: 'default', reason: 'Điều chỉnh chính sách quý mới' });
  beforeEach(() => {
    events = [];
    db = { $queryRaw: jest.fn(), auditLog: {
      findMany: jest.fn(async () => [...events].reverse()),
      create: jest.fn(async ({ data }) => { const row = { ...data, id: `policy-${events.length + 1}` }; events.push(row); return row; }),
    } };
    db.$transaction = jest.fn(async fn => fn(db)); service = new CommissionSettingsService(db);
  });
  it('uses defaults before first publication, then activates exactly at the scheduled time', async () => {
    const dto = body(); await service.publish('admin', UserRole.SYSTEM_ADMIN, dto);
    expect(await service.current()).toMatchObject(DEFAULT_COMMISSION_SETTINGS);
    expect(policyAt(events, new Date(Date.parse(dto.effectiveAt) - 1))).toMatchObject(DEFAULT_COMMISSION_SETTINGS);
    expect(policyAt(events, new Date(dto.effectiveAt))).toMatchObject(settings);
    expect(events[0]).toMatchObject({ action: COMMISSION_SETTINGS_ACTION, userId: 'admin', details: { before: DEFAULT_COMMISSION_SETTINGS, after: settings, reason: dto.reason } });
    expect(db.$transaction).toHaveBeenCalledTimes(1);
  });
  it('supports a configurable cap above 25 and configured bonuses without moving tiers', () => {
    expect(validCommissionSettings(settings)).toBe(true);
    expect(tierBonusByName('Kim Cương', settings)).toBe(6);
    expect(tierBonusByName('Silver', settings)).toBe(2);
    expect(precedenceCommissionRate(6, 28, 0, 12, 30)).toBe(28);
    expect(precedenceCommissionRate(6, 0, 80, 12, 30)).toBe(30);
  });
  it.each([UserRole.CUSTOMER, UserRole.COLLABORATOR, UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER])('rejects direct writes from %s', async role => {
    await expect(service.publish('user', role, body())).rejects.toThrow(); expect(events).toHaveLength(0);
  });
  it.each([{ maxRate: 17 }, { approvalThreshold: 31 }, { baseRate: NaN }, { baseRate: -1 }, { maxRate: 100 }, { baseRate: 12.001 }, { tierBonuses: { bronze: 1, silver: 0, gold: 4, diamond: 6 } }])('rejects inconsistent rates %p atomically', async patch => {
    await expect(service.publish('admin', UserRole.SYSTEM_ADMIN, { ...body(), ...patch })).rejects.toThrow(); expect(events).toHaveLength(0);
  });
  it('rejects past effective dates and stale writes while preserving the previous event', async () => {
    await expect(service.publish('admin', UserRole.SYSTEM_ADMIN, { ...body(), effectiveAt: '2020-01-01T00:00:00Z' })).rejects.toThrow();
    await service.publish('admin', UserRole.SYSTEM_ADMIN, body());
    await expect(service.publish('admin', UserRole.SYSTEM_ADMIN, body())).rejects.toThrow();
    expect(events).toHaveLength(1);
  });
  it('never rewrites historic settings when a later policy is published', async () => {
    const first = body(); await service.publish('admin', UserRole.SYSTEM_ADMIN, first);
    const next = { ...body(), baseRate: 14, maxRate: 40, expectedVersion: 'policy-1', effectiveAt: new Date(Date.parse(first.effectiveAt) + 60000).toISOString() };
    await service.publish('admin', UserRole.SYSTEM_ADMIN, next);
    expect(policyAt(events, new Date(first.effectiveAt)).baseRate).toBe(12);
    expect(policyAt(events, new Date(next.effectiveAt)).baseRate).toBe(14);
    expect(events[0].details.after.baseRate).toBe(12);
  });
  it('keeps the legacy general endpoint read-only and limits category writes to administrators', async () => {
    const module = await Test.createTestingModule({ controllers: [ProductsController], providers: [RolesGuard,
      { provide: ProductsService, useValue: {} }, { provide: ReviewEvidenceService, useValue: {} },
      { provide: ProductEntryPolicyService, useValue: {} }, { provide: ProductEvidenceService, useValue: {} },
      { provide: PricingEstimatePolicyService, useValue: {} }, { provide: CommissionSettingsService, useValue: service },
    ] }).overrideGuard(JwtAuthGuard).useValue({ canActivate(context) { const req = context.switchToHttp().getRequest(); req.user = { id: 'admin', role: req.headers['x-test-role'] || UserRole.SHOP_MANAGER }; return true; } }).compile();
    const app = module.createNestApplication(); app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })); await app.init();
    try {
      await request(app.getHttpServer()).get('/products/commission-policy').expect(200);
      await request(app.getHttpServer()).get('/products/commission-policy/admin').expect(403);
      await request(app.getHttpServer()).put('/products/commission-policy').send(body()).expect(403);
      await request(app.getHttpServer()).put('/products/commission-policy').set('x-test-role', 'SYSTEM_ADMIN').send(body()).expect(410);
      await request(app.getHttpServer()).put('/products/category-entry-policies/HEALTH').send(body()).expect(403);
      await request(app.getHttpServer()).post('/products/category-entry-policies/HEALTH/id/revoke').send({reason:'Test request'}).expect(403);
      await request(app.getHttpServer()).post('/products/category-entry-policies/HEALTH/id/feedback').set('x-test-role','CUSTOMER').send({message:'test'}).expect(403);
      expect(events).toHaveLength(0);
    } finally { await app.close(); }
  });
});
