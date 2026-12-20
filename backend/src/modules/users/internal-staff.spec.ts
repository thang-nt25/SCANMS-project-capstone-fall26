import { ForbiddenException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { PrismaService } from '../../core/database/prisma.service';
import { CreateInternalStaffDto, ToggleUserStatusDto } from './dto/create-internal-staff.dto';
import { UsersService } from './users.service';

const storeId = 'c02172dd-cbba-56d5-8c18-c243109ba220';
const staffInput = {
  fullName: '  Nguyễn Thị Mai  ',
  email: '  MAI@EXAMPLE.TEST ',
  password: 'initial-test-password',
  role: UserRole.SHOP_MANAGER,
};

describe('Admin internal staff inputs', () => {
  it('normalizes names and email and requires a store for shop managers', () => {
    const missingStore = plainToInstance(CreateInternalStaffDto, staffInput);
    expect(validateSync(missingStore).map(issue => issue.property)).toEqual(['storeId']);
    const withStore = plainToInstance(CreateInternalStaffDto, { ...staffInput, storeId });
    expect(validateSync(withStore)).toHaveLength(0);
    expect(withStore).toMatchObject({ email: 'mai@example.test', fullName: 'Nguyễn Thị Mai' });
    expect(validateSync(plainToInstance(CreateInternalStaffDto, {
      ...staffInput, role: UserRole.SYSTEM_MANAGER,
    }))).toHaveLength(0);
  });

  it('rejects whitespace-only names and passwords and an ambiguous status input', () => {
    const blank = plainToInstance(CreateInternalStaffDto, { ...staffInput, storeId, fullName: '  ', password: '      ' });
    expect(validateSync(blank).map(issue => issue.property)).toEqual(['fullName', 'password']);
    const toggle = plainToInstance(ToggleUserStatusDto, { isActive: 'false' });
    expect(validateSync(toggle).map(issue => issue.property)).toEqual(['isActive']);
  });

  it('protects administrator accounts from being changed in the staff screen', async () => {
    const user = { findUnique: jest.fn().mockResolvedValue({ role: UserRole.SYSTEM_ADMIN }), update: jest.fn() };
    const service = new UsersService({ user } as unknown as PrismaService);
    await expect(service.toggleUserStatus('admin-id', { isActive: false })).rejects.toBeInstanceOf(ForbiddenException);
    expect(user.update).not.toHaveBeenCalled();
  });

  it('requires the audited account route for KOL and customers', async () => {
    for (const role of [UserRole.COLLABORATOR, UserRole.CUSTOMER]) {
      const user = { findUnique: jest.fn().mockResolvedValue({ role }), update: jest.fn() };
      const service = new UsersService({ user } as unknown as PrismaService);
      await expect(service.toggleUserStatus('account-id', { isActive: false })).rejects.toBeInstanceOf(ForbiddenException);
      expect(user.update).not.toHaveBeenCalled();
    }
  });

  it('creates staff and conditionally updates ownership in the same transaction', async () => {
    const tx = {
      user: { create: jest.fn().mockResolvedValue({ id: 'new-manager' }) },
      store: {
        findFirst: jest.fn().mockResolvedValue({ id: storeId }),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    };
    const prisma = {
      user: { findUnique: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn(work => work(tx)),
    };
    const service = new UsersService(prisma as unknown as PrismaService);
    jest.spyOn(service, 'findOneWithStore').mockResolvedValueOnce({ id: 'new-manager' } as never);
    await expect(service.createInternalStaff({ ...staffInput, storeId })).resolves.toEqual({ id: 'new-manager', appointmentEmail: {status:'FAILED'} });
    expect(tx.user.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ storeId, email: 'mai@example.test', passwordHash: expect.any(String) }),
    }));
    expect(tx.store.updateMany).toHaveBeenCalledWith({
      where: { id: storeId, isDeleted: false, owner: { role: { in: [UserRole.SYSTEM_ADMIN, UserRole.SYSTEM_MANAGER] } } },
      data: { ownerId: 'new-manager' },
    });
  });
});
