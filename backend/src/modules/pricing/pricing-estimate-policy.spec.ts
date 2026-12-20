import { CommissionSettingsService } from '../commissions/commission-settings.service';
import { ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { UserRole } from '@prisma/client';
import request from 'supertest';
import { PricingEstimatePolicyService } from './pricing-estimate-policy.service';
import { ProductEntryPolicyService } from '../products/product-entry-policy.service';
import { ProductEvidenceService } from '../products/product-evidence.service';
import { ProductsController } from '../products/products.controller';
import { ProductsService } from '../products/products.service';
import { ReviewEvidenceService } from '../products/review-evidence.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';

describe('administrator pricing estimate settings', () => {
  let service: PricingEstimatePolicyService;
  let db: any;
  let events: any[];
  const body = { voucherPercent: 10, commissionPercent: 16, expectedVersion: 'default', reason: 'Dự toán theo kế hoạch kinh doanh' };
  beforeEach(() => {
    events = [];
    db = { $queryRaw: jest.fn().mockResolvedValue([{ locked: 1 }]),
      auditLog: { findMany: jest.fn().mockResolvedValue([]), findFirst: jest.fn(async () => events.at(-1) ?? null),
        create: jest.fn(async ({ data }) => { const event = { ...data, id: `revision-${events.length + 1}` }; events.push(event); return event; }) },
    };
    db.$transaction = jest.fn(async callback => callback(db));
    service = new PricingEstimatePolicyService(db);
  });
  it('defaults to the existing limits and persists edited estimates across service instances', async () => {
    expect(await service.read()).toMatchObject({ voucherPercent: 20, commissionPercent: 25, version: 'default' });
    const saved = await service.update('admin', UserRole.SYSTEM_ADMIN, body);
    expect(saved).toMatchObject({ voucherPercent: 10, commissionPercent: 16, version: 'revision-1' });
    expect(await new PricingEstimatePolicyService(db).read()).toMatchObject(saved);
    expect(events[0].details).toMatchObject({ scope: 'ESTIMATE_ONLY', before: { voucherPercent: 20, commissionPercent: 25 }, after: { voucherPercent: 10, commissionPercent: 16 }, reason: body.reason });
    expect(db.$queryRaw).toHaveBeenCalledTimes(1);
  });
  it.each([UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER, UserRole.COLLABORATOR, UserRole.CUSTOMER])('prevents %s from changing the policy', async role => {
    await expect(service.update('user', role, body)).rejects.toThrow('Chỉ Admin');
    expect(events).toHaveLength(0);
  });
  it.each([{ voucherPercent: 21 }, { voucherPercent: -1 }, { commissionPercent: 26 }, { commissionPercent: 12 }, { voucherPercent: 3.001 }, { commissionPercent: NaN }, { reason: 'short' }])('rejects unsafe/invalid settings %p', async patch => {
    await expect(service.update('admin', UserRole.SYSTEM_ADMIN, { ...body, ...patch })).rejects.toThrow();
    expect(events).toHaveLength(0);
  });
  it('rejects a stale edit without overwriting the new policy', async () => {
    await service.update('admin-a', UserRole.SYSTEM_ADMIN, body);
    await expect(service.update('admin-b', UserRole.SYSTEM_ADMIN, { ...body, voucherPercent: 15 })).rejects.toThrow('Admin khác');
    expect(events).toHaveLength(1);
    const first = events[0].createdAt;
    await service.update('admin-a', UserRole.SYSTEM_ADMIN, { ...body, expectedVersion: 'revision-1', voucherPercent: 0, commissionPercent: 13 });
    expect(events[1].createdAt.getTime()).toBeGreaterThan(first.getTime());
  });
  it('does not silently fall back if a stored policy is corrupt', async () => {
    events.push({ id: 'bad', createdAt: new Date(), details: { after: { voucherPercent: 99, commissionPercent: 25 } } });
    await expect(service.read()).rejects.toThrow('không hợp lệ');
  });
  it('enforces HTTP roles and DTO validation before writing', async () => {
    const module = await Test.createTestingModule({ controllers: [ProductsController], providers: [
      { provide: ProductEntryPolicyService, useValue: {} }, { provide: ProductEvidenceService, useValue: {} },
      { provide: ProductsService, useValue: {} }, { provide: ReviewEvidenceService, useValue: {} },
      { provide: PricingEstimatePolicyService, useValue: service }, { provide: CommissionSettingsService, useValue: {} }, RolesGuard,
    ] }).overrideGuard(JwtAuthGuard).useValue({ canActivate(context) { const req = context.switchToHttp().getRequest(); req.user = { id: 'admin', role: req.headers['x-test-role'] || UserRole.SHOP_MANAGER }; return true; } }).compile();
    const app = module.createNestApplication(); app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })); await app.init();
    try {
      await request(app.getHttpServer()).get('/products/pricing-policy').expect(200);
      await request(app.getHttpServer()).put('/products/pricing-policy').send(body).expect(403);
      await request(app.getHttpServer()).put('/products/pricing-policy').set('x-test-role', 'SYSTEM_ADMIN').send({ ...body, commissionPercent: 26 }).expect(400);
      expect(events).toHaveLength(0);
      await request(app.getHttpServer()).put('/products/pricing-policy').set('x-test-role', 'SYSTEM_ADMIN').send(body).expect(200);
      expect(events).toHaveLength(1);
    } finally { await app.close(); }
  });
});
