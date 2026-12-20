import { BadRequestException, ForbiddenException, ConflictException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { UsersService } from './users.service';

describe('internal staff governance', () => {
  let tx: any, db: any, service: UsersService;
  const current = { id: 'staff', role: UserRole.SHOP_MANAGER, storeId: 'store-a', isActive: true, isDeleted: false };
  beforeEach(() => {
    tx = { $executeRaw: jest.fn(), user: {
      findUnique: jest.fn().mockResolvedValue(current), findFirst: jest.fn().mockResolvedValue({ id: 'successor' }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    }, store: { findFirst: jest.fn().mockResolvedValue({ id: 'store-b' }), findMany: jest.fn().mockResolvedValue([]), updateMany: jest.fn().mockResolvedValue({ count: 1 }) }, auditLog: { create: jest.fn() } };
    db = { $transaction: jest.fn((fn: any) => fn(tx)) }; service = new UsersService(db);
  });
  const change = () => ({ expectedRole: UserRole.SHOP_MANAGER, role: UserRole.SYSTEM_MANAGER, reason: 'Điều chuyển theo phân công nội bộ' });
  it('protects Admin from role or status changes', async () => {
    tx.user.findUnique.mockResolvedValue({ ...current, role: UserRole.SYSTEM_ADMIN });
    await expect(service.manageStaff('staff', change(), 'admin')).rejects.toBeInstanceOf(ForbiddenException);
    expect(tx.user.updateMany).not.toHaveBeenCalled();
  });
  it('rejects self-management and customer role targets', async () => {
    await expect(service.manageStaff('admin', change(), 'admin')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.manageStaff('staff', { ...change(), role: UserRole.CUSTOMER }, 'admin')).rejects.toBeInstanceOf(BadRequestException);
  });
  it('does not turn external partners into internal staff', async () => {
    tx.user.findUnique.mockResolvedValue({ ...current, role: UserRole.COLLABORATOR });
    await expect(service.manageStaff('staff', change(), 'admin')).rejects.toBeInstanceOf(ForbiddenException);
  });
  it('requires a successor when an outgoing manager owns stores', async () => {
    tx.store.findMany.mockResolvedValue([{ id: 'store-a' }]);
    await expect(service.manageStaff('staff', change(), 'admin')).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.user.updateMany).not.toHaveBeenCalled();
  });
  it('transfers store ownership before changing internal role and writes an audit record', async () => {
    tx.store.findMany.mockResolvedValue([{ id: 'store-a' }]);
    await expect(service.manageStaff('staff', { ...change(), successorId: 'successor' }, 'admin')).resolves.toMatchObject({ role: UserRole.SYSTEM_MANAGER, storeId: null });
    expect(tx.store.updateMany).toHaveBeenCalledWith({ where: { id: { in: ['store-a'] }, ownerId: 'staff' }, data: { ownerId: 'successor' } });
    expect(tx.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ userId: 'admin', action: 'STAFF_MANAGEMENT_CHANGED', details: expect.objectContaining({ targetUserId: 'staff', before: expect.any(Object), after: expect.any(Object), successorId: 'successor' }) }) });
  });
  it('refuses stale role changes', async () => {
    await expect(service.manageStaff('staff', { ...change(), expectedRole: UserRole.SYSTEM_MANAGER }, 'admin')).rejects.toBeInstanceOf(ConflictException);
  });
  it('requires a reason and a store for active Shop Managers', async () => {
    await expect(service.manageStaff('staff', { ...change(), reason: '' }, 'admin')).rejects.toBeInstanceOf(BadRequestException);
    tx.user.findUnique.mockResolvedValue({ ...current, role: UserRole.SYSTEM_MANAGER, storeId: null });
    await expect(service.manageStaff('staff', { ...change(), expectedRole: UserRole.SYSTEM_MANAGER, role: UserRole.SHOP_MANAGER }, 'admin')).rejects.toBeInstanceOf(BadRequestException);
  });
  it('changes employment status without deleting the account or financial history', async () => {
    await service.manageStaff('staff', { expectedRole: UserRole.SHOP_MANAGER, isActive: false, reason: 'Ngừng làm việc theo quyết định nhân sự' }, 'admin');
    expect(tx.user.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { role: UserRole.SHOP_MANAGER, storeId: 'store-a', isActive: false } }));
  });
});
