import { INestApplication, UnauthorizedException, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

describe('Account management HTTP authorization and validation (no database)', () => {
  let app: INestApplication;
  const id = '11111111-1111-4111-8111-111111111111';
  const service = {
    listAccounts: jest.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 }),
    getAccount: jest.fn().mockResolvedValue({ id }),
    changeAccountStatus: jest.fn().mockResolvedValue({ id, isActive: false }),
    resendStaffInvitation: jest.fn().mockResolvedValue({status:'SENT'}),
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [UsersController], providers: [RolesGuard, { provide: UsersService, useValue: service }],
    }).overrideGuard(JwtAuthGuard).useValue({ canActivate(context: any) {
      const req = context.switchToHttp().getRequest();
      if (!req.headers['x-test-role']) throw new UnauthorizedException();
      req.user = { id: 'admin', role: req.headers['x-test-role'] };
      return true;
    } }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
    await app.init();
  });
  afterAll(async () => { await app?.close(); });
  beforeEach(() => jest.clearAllMocks());

  it('requires authentication', async () => {
    await request(app.getHttpServer()).get('/users/accounts?role=CUSTOMER').expect(401);
    expect(service.listAccounts).not.toHaveBeenCalled();
  });
  it('allows only Admin to resend appointment emails', async () => {
    await request(app.getHttpServer()).post(`/users/staff/${id}/invitation`).expect(401);
    for (const role of ['CUSTOMER','COLLABORATOR','SHOP_MANAGER','SYSTEM_MANAGER']) await request(app.getHttpServer()).post(`/users/staff/${id}/invitation`).set('x-test-role',role).expect(403);
    expect(service.resendStaffInvitation).not.toHaveBeenCalled();
    await request(app.getHttpServer()).post(`/users/staff/${id}/invitation`).set('x-test-role','SYSTEM_ADMIN').expect(201);
    expect(service.resendStaffInvitation).toHaveBeenCalledWith(id);
  });
  it.each(['CUSTOMER', 'COLLABORATOR', 'SHOP_MANAGER', 'SYSTEM_MANAGER'])('denies %s access to list, detail and lock', async role => {
    await request(app.getHttpServer()).get('/users/accounts?role=CUSTOMER').set('x-test-role', role).expect(403);
    await request(app.getHttpServer()).get(`/users/accounts/${id}`).set('x-test-role', role).expect(403);
    await request(app.getHttpServer()).patch(`/users/accounts/${id}/status`).set('x-test-role', role).send({ isActive: false, reason: 'Kiểm tra' }).expect(403);
    expect(service.listAccounts).not.toHaveBeenCalled();
    expect(service.getAccount).not.toHaveBeenCalled();
    expect(service.changeAccountStatus).not.toHaveBeenCalled();
  });
  it('allows admin filters with transformed page numbers', async () => {
    await request(app.getHttpServer()).get('/users/accounts?role=COLLABORATOR&page=2&pageSize=20&search=yen').set('x-test-role', 'SYSTEM_ADMIN').expect(200);
    expect(service.listAccounts).toHaveBeenCalledWith(expect.objectContaining({ role: 'COLLABORATOR', page: 2, pageSize: 20, search: 'yen' }));
  });
  it('rejects staff roles, invalid identifiers and blank lock reasons before mutation', async () => {
    await request(app.getHttpServer()).get('/users/accounts?role=SYSTEM_ADMIN').set('x-test-role', 'SYSTEM_ADMIN').expect(400);
    await request(app.getHttpServer()).get('/users/accounts/invalid-id').set('x-test-role', 'SYSTEM_ADMIN').expect(400);
    await request(app.getHttpServer()).patch(`/users/accounts/${id}/status`).set('x-test-role', 'SYSTEM_ADMIN').send({ isActive: false, reason: '   ' }).expect(400);
    expect(service.listAccounts).not.toHaveBeenCalled();
    expect(service.changeAccountStatus).not.toHaveBeenCalled();
  });
  it('passes the authenticated actor and trimmed reason to the status change', async () => {
    await request(app.getHttpServer()).patch(`/users/accounts/${id}/status`).set('x-test-role', 'SYSTEM_ADMIN').send({ isActive: false, reason: '  Kiểm tra  ' }).expect(200);
    expect(service.changeAccountStatus).toHaveBeenCalledWith(id, expect.objectContaining({ isActive: false, reason: 'Kiểm tra' }), 'admin');
  });
});
