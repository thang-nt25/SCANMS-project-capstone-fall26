import {
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
  BadRequestException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { ShippingController } from './shipping.controller';
import { GhnService } from './ghn.service';
import { PrismaService } from '../../core/database/prisma.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { HttpExceptionFilter } from '../../common/filters/http-exception.filter';
import { managedStoreWhere } from '../../common/policies/store-access.policy';

// HTTP/controller test with stubbed authentication and persistence: never connects to the group DB.
describe('shipping simulation HTTP authorization and error contract', () => {
  let app: INestApplication;
  const orderId = '00000000-0000-4000-8000-000000000001';
  const service = {
    createShippingOrder: jest.fn(),
    startCustomerSimulation: jest.fn(),
    completeCustomerSimulation: jest.fn(),
    sandboxSampleState: jest.fn(),
    generatePrintToken: jest.fn(),
  };
  const prisma = { store: { findFirst: jest.fn() }, order: { findMany: jest.fn() } };
  it('groups authorized labels by GHN environment and never requests a token for a foreign order', async () => {
    const otherId = '00000000-0000-4000-8000-000000000002';
    prisma.order.findMany.mockResolvedValueOnce([
      { rawPayload: { ghnOrderCode: 'LIVE123', ghnEnvironment: 'LIVE' } },
      { rawPayload: { ghnOrderCode: 'STAGE123', ghnEnvironment: 'TEST' } },
    ]);
    service.generatePrintToken.mockResolvedValue({ printA6Url: 'https://fixture.test/label' });
    await request(app.getHttpServer()).post('/api/shipping/ghn/print-batch')
      .set('x-test-role', 'SHOP_MANAGER').send({ orderIds: [orderId, otherId] }).expect(200);
    expect(prisma.order.findMany).toHaveBeenCalledWith({
      where: { id: { in: [orderId, otherId] }, store: managedStoreWhere('actor') },
      select: { rawPayload: true },
    });
    expect(service.generatePrintToken).toHaveBeenCalledWith(['LIVE123'], 'LIVE');
    expect(service.generatePrintToken).toHaveBeenCalledWith(['STAGE123'], 'TEST');
    service.generatePrintToken.mockClear();
    prisma.order.findMany.mockResolvedValueOnce([]);
    await request(app.getHttpServer()).post('/api/shipping/ghn/print-batch')
      .set('x-test-role', 'SHOP_MANAGER').send({ orderIds: [otherId] }).expect(403);
    await request(app.getHttpServer()).post('/api/shipping/ghn/print-batch')
      .set('x-test-role', 'CUSTOMER').send({ orderIds: [orderId] }).expect(403);
    expect(service.generatePrintToken).not.toHaveBeenCalled();
  });
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ShippingController],
      providers: [
        RolesGuard,
        { provide: GhnService, useValue: service },
        { provide: PrismaService, useValue: prisma },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          const req = context.switchToHttp().getRequest();
          const role = req.headers['x-test-role'];
          if (!role) throw new UnauthorizedException();
          req.user = { id: 'actor', role, storeId: 'stale-jwt-shop' };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({ transform: true, whitelist: true }),
    );
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });
  beforeEach(() => {
    jest.resetAllMocks();
    prisma.store.findFirst.mockResolvedValue({ id: 'own-shop' });
    service.createShippingOrder.mockResolvedValue({
      trackingNumber: 'TEST-WAYBILL',
    });
    service.startCustomerSimulation.mockResolvedValue({ isSimulation: true });
    service.completeCustomerSimulation.mockResolvedValue({
      status: 'DELIVERED',
      isSimulation: true,
    });
  });
  afterAll(async () => {
    await app?.close();
  });

  it('maps sandbox video review through Shop role and validated submission metadata', async () => {
    service.sandboxSampleState.mockResolvedValue({ simulated: true, status: 'COMPLETED' });
    const body = { status: 'APPROVED', videoUrl: 'https://www.tiktok.com/@kol/video/123', revision: 1 };
    await request(app.getHttpServer()).post('/api/shipping/ghn/sandbox-sample/TEST123/review-video')
      .set('x-test-role', 'SHOP_MANAGER').send(body).expect(201);
    expect(service.sandboxSampleState).toHaveBeenCalledWith('TEST123', 'actor', 'review-video', undefined, { review: body });
  });

  it.each(['CUSTOMER', 'COLLABORATOR', 'SYSTEM_ADMIN'])('rejects sandbox video decisions by %s', async role => {
    await request(app.getHttpServer()).post('/api/shipping/ghn/sandbox-sample/TEST123/review-video')
      .set('x-test-role', role).send({ status: 'APPROVED', videoUrl: 'https://example.test/video', revision: 1 }).expect(403);
    expect(service.sandboxSampleState).not.toHaveBeenCalled();
  });

  it.each([
    { status: 'PENDING', videoUrl: 'https://example.test/video', revision: 1 },
    { status: 'APPROVED', revision: 1 },
    { status: 'APPROVED', videoUrl: 'https://example.test/video', revision: 0 },
    { status: 'APPROVED', videoUrl: 'https://example.test/video', revision: '1' },
  ])('rejects malformed sandbox review payload %j', async body => {
    await request(app.getHttpServer()).post('/api/shipping/ghn/sandbox-sample/TEST123/review-video')
      .set('x-test-role', 'SHOP_MANAGER').send(body).expect(400);
    expect(service.sandboxSampleState).not.toHaveBeenCalled();
  });

  it.each(['TEST', 'LIVE'])(
    'allows current assigned managers to create a %s waybill',
    async (environment) => {
      // An owner of another Shop or a stale JWT must not select the shipping scope.
      prisma.store.findFirst.mockResolvedValueOnce({
        id: 'assigned-order-shop',
      });
      await request(app.getHttpServer())
        .post(`/api/shipping/ghn/create-order/${orderId}`)
        .set('x-test-role', 'SHOP_MANAGER')
        .send({ environment })
        .expect(201);
      expect(prisma.store.findFirst).toHaveBeenCalledWith({
        where: {
          ...managedStoreWhere('actor'),
          orders: { some: { id: orderId } },
        },
        select: { id: true },
      });
      expect(service.createShippingOrder).toHaveBeenCalledWith(
        orderId,
        { environment },
        'assigned-order-shop',
      );
    },
  );

  it.each(['TEST', 'LIVE'])(
    'blocks %s creation for a foreign Shop or revoked assignment',
    async (environment) => {
      prisma.store.findFirst.mockResolvedValueOnce(null);
      await request(app.getHttpServer())
        .post(`/api/shipping/ghn/create-order/${orderId}`)
        .set('x-test-role', 'SHOP_MANAGER')
        .send({ environment })
        .expect(403);
      expect(service.createShippingOrder).not.toHaveBeenCalled();
    },
  );

  it('validates the waybill order UUID before querying Shop access', async () => {
    await request(app.getHttpServer())
      .post('/api/shipping/ghn/create-order/not-uuid')
      .set('x-test-role', 'SHOP_MANAGER')
      .send({ environment: 'TEST' })
      .expect(400);
    expect(prisma.store.findFirst).not.toHaveBeenCalled();
    expect(service.createShippingOrder).not.toHaveBeenCalled();
  });

  it('rejects an unsupported GHN environment before invoking the carrier service', async () => {
    await request(app.getHttpServer())
      .post(`/api/shipping/ghn/create-order/${orderId}`)
      .set('x-test-role', 'SHOP_MANAGER')
      .send({ environment: 'INVALID' })
      .expect(400);
    expect(prisma.store.findFirst).not.toHaveBeenCalled();
    expect(service.createShippingOrder).not.toHaveBeenCalled();
  });

  it('requires authentication to create waybills', async () => {
    await request(app.getHttpServer())
      .post(`/api/shipping/ghn/create-order/${orderId}`)
      .send({ environment: 'TEST' })
      .expect(401);
    expect(service.createShippingOrder).not.toHaveBeenCalled();
  });

  it.each(['CUSTOMER', 'COLLABORATOR'])(
    'blocks waybill creation by %s',
    async (role) => {
      await request(app.getHttpServer())
        .post(`/api/shipping/ghn/create-order/${orderId}`)
        .set('x-test-role', role)
        .send({ environment: 'TEST' })
        .expect(403);
      expect(service.createShippingOrder).not.toHaveBeenCalled();
    },
  );

  it.each(['start', 'complete'])('requires login for %s', async (action) => {
    await request(app.getHttpServer())
      .post(`/api/shipping/ghn/simulation/${orderId}/${action}`)
      .expect(401);
    expect(service.startCustomerSimulation).not.toHaveBeenCalled();
    expect(service.completeCustomerSimulation).not.toHaveBeenCalled();
  });

  it.each(['CUSTOMER', 'COLLABORATOR'])(
    'does not let %s manufacture delivery evidence',
    async (role) => {
      await request(app.getHttpServer())
        .post(`/api/shipping/ghn/simulation/${orderId}/complete`)
        .set('x-test-role', role)
        .expect(403);
      expect(service.completeCustomerSimulation).not.toHaveBeenCalled();
    },
  );

  it('validates UUID before querying the store or invoking the service', async () => {
    await request(app.getHttpServer())
      .post('/api/shipping/ghn/simulation/not-uuid/complete')
      .set('x-test-role', 'SHOP_MANAGER')
      .expect(400);
    expect(prisma.store.findFirst).not.toHaveBeenCalled();
    expect(service.completeCustomerSimulation).not.toHaveBeenCalled();
  });

  it('derives store and actor from authenticated identity, not submitted JSON', async () => {
    await request(app.getHttpServer())
      .post(`/api/shipping/ghn/simulation/${orderId}/complete`)
      .set('x-test-role', 'SHOP_MANAGER')
      .send({ storeId: 'other-shop', actorId: 'attacker' })
      .expect(201);
    expect(prisma.store.findFirst).toHaveBeenCalledWith({
      where: {
        ...managedStoreWhere('actor'),
        orders: { some: { id: orderId } },
      },
      select: { id: true },
    });
    expect(service.completeCustomerSimulation).toHaveBeenCalledWith(
      orderId,
      'actor',
      'own-shop',
    );
  });

  it('rejects a shop account without a store', async () => {
    prisma.store.findFirst.mockResolvedValueOnce(null);
    await request(app.getHttpServer())
      .post(`/api/shipping/ghn/simulation/${orderId}/complete`)
      .set('x-test-role', 'SHOP_MANAGER')
      .expect(403);
    expect(service.completeCustomerSimulation).not.toHaveBeenCalled();
  });

  it.each(['SYSTEM_ADMIN', 'SYSTEM_MANAGER'])(
    'allows authorized %s without inventing a shop scope',
    async (role) => {
      await request(app.getHttpServer())
        .post(`/api/shipping/ghn/simulation/${orderId}/complete`)
        .set('x-test-role', role)
        .expect(201);
      expect(service.completeCustomerSimulation).toHaveBeenCalledWith(
        orderId,
        'actor',
        undefined,
      );
    },
  );

  it('returns the disabled-feature explanation, not Internal server error', async () => {
    service.startCustomerSimulation.mockRejectedValueOnce(
      new BadRequestException('Mô phỏng vận chuyển đang tắt.'),
    );
    const result = await request(app.getHttpServer())
      .post(`/api/shipping/ghn/simulation/${orderId}/start`)
      .set('x-test-role', 'SHOP_MANAGER')
      .expect(400);
    expect(result.body.message).toBe('Mô phỏng vận chuyển đang tắt.');
  });
});
