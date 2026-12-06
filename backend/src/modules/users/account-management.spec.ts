import { ConflictException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { UserRole } from '@prisma/client';
import { JwtStrategy } from '../../common/strategies/jwt.strategy';
import { UsersService } from './users.service';
import { AccountListQueryDto, ChangeAccountStatusDto } from './dto/account-management.dto';

describe('Admin account management', () => {
  it('rejects invalid role, page size and empty reason', () => {
    const list = plainToInstance(AccountListQueryDto, { role: 'SYSTEM_ADMIN', pageSize: 1000 });
    expect(validateSync(list).map(error => error.property)).toEqual(expect.arrayContaining(['role', 'pageSize']));
    const status = plainToInstance(ChangeAccountStatusDto, { isActive: false, reason: '   ' });
    expect(validateSync(status).map(error => error.property)).toContain('reason');
  });

  it('filters and pages only active, nondeleted customer accounts', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const count = jest.fn().mockResolvedValue(0);
    const prisma = { user: { findMany, count }, $transaction: jest.fn(async values => Promise.all(values)) };
    const service = new UsersService(prisma as any);
    await service.listAccounts({ role: 'CUSTOMER', status: 'ACTIVE', search: 'mai', page: 2, pageSize: 20 });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ role: UserRole.CUSTOMER, isDeleted: false, isActive: true, OR: expect.any(Array) }),
      skip: 20, take: 20,
    }));
    expect(count).toHaveBeenCalledWith({ where: findMany.mock.calls[0][0].where });
  });

  it('changes status and writes audit in one transaction, then invalidates the JWT cache', async () => {
    const tx = {
      user: {
        findFirst: jest.fn().mockResolvedValue({ id: 'target', role: UserRole.COLLABORATOR, isActive: true }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: jest.fn().mockResolvedValue({ id: 'target', isActive: false }),
      },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = { $transaction: jest.fn(async callback => callback(tx)) };
    const invalidate = jest.spyOn(JwtStrategy, 'invalidateUser').mockImplementation(() => {});
    const service = new UsersService(prisma as any);
    await expect(service.changeAccountStatus('target', { isActive: false, reason: 'Vi phạm điều khoản' }, 'admin')).resolves.toMatchObject({ isActive: false });
    expect(tx.user.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ role: UserRole.COLLABORATOR, isActive: true }), data: { isActive: false } }));
    expect(tx.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ userId: 'admin', action: 'ACCOUNT_STATUS_CHANGED', details: expect.objectContaining({ targetUserId: 'target', reason: 'Vi phạm điều khoản' }) }) });
    expect(invalidate).toHaveBeenCalledWith('target');
    invalidate.mockRestore();
  });

  it('does not mutate staff or duplicate a status change', async () => {
    const tx = { user: { findFirst: jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'customer', role: UserRole.CUSTOMER, isActive: false }), updateMany: jest.fn() }, auditLog: { create: jest.fn() } };
    const service = new UsersService({ $transaction: async callback => callback(tx) } as any);
    await expect(service.changeAccountStatus('staff', { isActive: false, reason: 'Lý do' }, 'admin')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.changeAccountStatus('customer', { isActive: false, reason: 'Lý do' }, 'admin')).rejects.toBeInstanceOf(ConflictException);
    expect(tx.user.updateMany).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it('does not report success or write audit if another request changed the account first', async () => {
    const tx = {
      user: {
        findFirst: jest.fn().mockResolvedValue({ id: 'customer', role: UserRole.CUSTOMER, isActive: true }),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        findUniqueOrThrow: jest.fn(),
      },
      auditLog: { create: jest.fn() },
    };
    const service = new UsersService({ $transaction: async callback => callback(tx) } as any);
    await expect(service.changeAccountStatus('customer', { isActive: false, reason: 'Kiểm tra trạng thái' }, 'admin')).rejects.toBeInstanceOf(ConflictException);
    expect(tx.auditLog.create).not.toHaveBeenCalled();
    expect(tx.user.findUniqueOrThrow).not.toHaveBeenCalled();
  });
});
