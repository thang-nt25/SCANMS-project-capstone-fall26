import {
  Injectable,
  UnauthorizedException,
  NotFoundException,
  ConflictException,
  ForbiddenException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import * as bcrypt from 'bcryptjs';
import { Prisma, UserRole } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import { JwtStrategy } from '../../common/strategies/jwt.strategy';
import { AccountListQueryDto, ChangeAccountStatusDto } from './dto/account-management.dto';
import { ManageStaffDto } from './dto/staff-management.dto';
import { StaffInvitationService } from './staff-invitation.service';
import {
  CreateInternalStaffDto,
  ToggleUserStatusDto,
} from './dto/create-internal-staff.dto';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService, @Optional() private readonly invitations?: StaffInvitationService) {}

  private readonly accountSelect = {
    avatarUrl: true,
    id: true, email: true, fullName: true, phoneNumber: true, role: true,
    isActive: true, createdAt: true, updatedAt: true,
    collaboratorProfile: { select: {
      kycStatus: true, totalFollowers: true, totalOrdersReferred: true,
      totalEarnedCommission: true, tier: { select: { name: true } },
    } },
    wallet: { select: {
      availableBalance: true, pendingBalance: true, shoppingBalance: true,
      conditionalDealEscrowBalance: true,
    } },
    _count: { select: { customerOrders: true, commissions: true } },
  } as const;

  async listAccounts(query: AccountListQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const search = query.search?.trim();
    const where: Prisma.UserWhereInput = {
      role: query.role,
      isDeleted: false,
      ...(query.status === 'ACTIVE' ? { isActive: true } : query.status === 'LOCKED' ? { isActive: false } : {}),
      ...(search ? { OR: [
        { fullName: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { phoneNumber: { contains: search, mode: 'insensitive' } },
      ] } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({ where, select: this.accountSelect, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * pageSize, take: pageSize }),
      this.prisma.user.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }

  async getAccount(id: string) {
    const account = await this.prisma.user.findFirst({
      where: { id, role: { in: [UserRole.CUSTOMER, UserRole.COLLABORATOR] }, isDeleted: false },
      select: this.accountSelect,
    });
    if (!account) throw new NotFoundException('Không tìm thấy tài khoản');
    return account;
  }

  async changeAccountStatus(id: string, dto: ChangeAccountStatusDto, actorId: string) {
    const account = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.user.findFirst({
        where: { id, role: { in: [UserRole.CUSTOMER, UserRole.COLLABORATOR] }, isDeleted: false },
        select: { id: true, role: true, isActive: true },
      });
      if (!existing) throw new NotFoundException('Không tìm thấy tài khoản');
      if (existing.isActive === dto.isActive) throw new ConflictException('Tài khoản đã ở trạng thái này');
      const changed = await tx.user.updateMany({
        where: { id, role: existing.role, isDeleted: false, isActive: existing.isActive },
        data: { isActive: dto.isActive },
      });
      if (changed.count !== 1) throw new ConflictException('Trạng thái tài khoản vừa thay đổi, vui lòng tải lại');
      const updated = await tx.user.findUniqueOrThrow({ where: { id }, select: this.accountSelect });
      await tx.auditLog.create({ data: {
        userId: actorId,
        action: 'ACCOUNT_STATUS_CHANGED',
        details: { targetUserId: id, targetRole: existing.role, previousActive: existing.isActive, isActive: dto.isActive, reason: dto.reason },
      } });
      return updated;
    });
    JwtStrategy.invalidateUser(id);
    return account;
  }

  private async hashPassword(password: string): Promise<string> {
    try {
      return await argon2.hash(password, { type: argon2.argon2id });
    } catch {
      return bcrypt.hash(password, 10);
    }
  }

  async findAll() {
    return this.prisma.user.findMany({
      where: { isDeleted: false },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        phoneNumber: true,
        isActive: true,
        createdAt: true,
      },
    });
  }

  async findStaff() {
    const rawStaff = await this.prisma.user.findMany({
      where: {
        isDeleted: false,
        role: {
          in: [
            UserRole.SHOP_MANAGER,
            UserRole.SYSTEM_MANAGER,
            UserRole.SYSTEM_ADMIN,
          ],
        },
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        avatarUrl: true,
        role: true,
        phoneNumber: true,
        isActive: true,
        createdAt: true,
        storeId: true,
        managedStore: {
          select: {
            id: true,
            name: true,
            slug: true,
            isVerified: true,
            isActive: true,
          },
        },
        stores: {
          where: { isDeleted: false },
          select: {
            id: true,
            name: true,
            slug: true,
            isVerified: true,
            isActive: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return rawStaff.map((staff) => {
      const assignedStore = staff.managedStore || staff.stores?.[0] || null;
      return {
        id: staff.id,
        email: staff.email,
        fullName: staff.fullName,
        avatarUrl: staff.avatarUrl,
        role: staff.role,
        phoneNumber: staff.phoneNumber,
        isActive: staff.isActive,
        createdAt: staff.createdAt,
        stores: assignedStore ? [assignedStore] : staff.stores,
      };
    });
  }

  async staffHistory(id: string) {
    const staff = await this.prisma.user.findFirst({ where: { id, isDeleted: false,
      role: { in: [UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN] } }, select: { id: true } });
    if (!staff) throw new NotFoundException('Không tìm thấy nhân sự');
    return this.prisma.auditLog.findMany({
      where: { action: 'STAFF_MANAGEMENT_CHANGED', details: { path: ['targetUserId'], equals: id } },
      orderBy: { createdAt: 'desc' }, take: 50,
      select: { id: true, createdAt: true, details: true, user: { select: { fullName: true } } },
    });
  }

  async manageStaff(id: string, dto: ManageStaffDto, actorId: string) {
    if (!dto.reason?.trim() || dto.reason.trim().length < 10) throw new BadRequestException('Nhập lý do ít nhất 10 ký tự');
    if (id === actorId) throw new ForbiddenException('Không được tự điều chỉnh quyền làm việc của mình');
    const changed = await this.prisma.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(1731040, 1)`;
      const existing = await tx.user.findUnique({ where: { id }, select: { id: true, role: true, storeId: true, isActive: true, isDeleted: true } });
      if (!existing || existing.isDeleted) throw new NotFoundException('Không tìm thấy nhân sự');
      if (existing.role === UserRole.SYSTEM_ADMIN) throw new ForbiddenException('Tài khoản quản trị hệ thống được bảo vệ, không được thay đổi vai trò hoặc trạng thái');
      if (![UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER].includes(existing.role as any)) throw new ForbiddenException('Chỉ điều chỉnh nhân sự nội bộ tại đây');
      if (existing.role !== dto.expectedRole) throw new ConflictException('Vai trò vừa thay đổi. Hãy mở lại hồ sơ');
      const role = dto.role ?? existing.role;
      if (![UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER].includes(role as any)) throw new BadRequestException('Chỉ được điều chuyển giữa các vai trò nội bộ');
      const storeId = role === UserRole.SHOP_MANAGER ? dto.storeId ?? existing.storeId : null;
      const isActive = dto.isActive ?? existing.isActive;
      if (role === UserRole.SHOP_MANAGER && isActive && !storeId) throw new BadRequestException('Cần phân công cửa hàng trước khi kích hoạt quản lý');
      if (storeId && !await tx.store.findFirst({ where: { id: storeId, isDeleted: false }, select: { id: true } })) throw new NotFoundException('Cửa hàng không tồn tại');
      const outgoing = await tx.store.findMany({ where: { ownerId: id, isDeleted: false,
        ...(!isActive || role !== UserRole.SHOP_MANAGER ? {} : { id: { not: storeId! } }) }, select: { id: true, name: true } });
      if (outgoing.length) {
        if (!dto.successorId || dto.successorId === id) throw new BadRequestException('Cần chọn quản lý tiếp nhận cửa hàng trước khi điều chuyển hoặc ngừng hoạt động');
        const successor = await tx.user.findFirst({ where: { id: dto.successorId, role: UserRole.SHOP_MANAGER, isActive: true, isDeleted: false }, select: { id: true } });
        if (!successor) throw new BadRequestException('Người tiếp nhận phải là quản lý cửa hàng đang hoạt động');
        await tx.store.updateMany({ where: { id: { in: outgoing.map(s => s.id) }, ownerId: id }, data: { ownerId: successor.id } });
      }
      if (role === existing.role && storeId === existing.storeId && isActive === existing.isActive) throw new ConflictException('Chưa có thay đổi để lưu');
      const result = await tx.user.updateMany({ where: { id, role: existing.role, isActive: existing.isActive, storeId: existing.storeId, isDeleted: false }, data: { role, storeId, isActive } });
      if (result.count !== 1) throw new ConflictException('Hồ sơ vừa thay đổi. Vui lòng tải lại');
      await tx.auditLog.create({ data: { userId: actorId, action: 'STAFF_MANAGEMENT_CHANGED', details: {
        targetUserId: id, before: { role: existing.role, storeId: existing.storeId, isActive: existing.isActive },
        after: { role, storeId, isActive }, reason: dto.reason.trim(),
        transferredStoreIds: outgoing.map(s => s.id), successorId: outgoing.length ? dto.successorId : null,
      } } });
      return { id, role, storeId, isActive };
    });
    JwtStrategy.invalidateUser(id);
    if (dto.successorId) JwtStrategy.invalidateUser(dto.successorId);
    return changed;
  }

  async findOne(id: string) {
    return this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        phoneNumber: true,
        isActive: true,
        createdAt: true,
      },
    });
  }

  async findOneWithStore(id: string) {
    return this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        phoneNumber: true,
        isActive: true,
        createdAt: true,
        stores: {
          where: { isDeleted: false },
          select: {
            id: true,
            name: true,
            slug: true,
            isVerified: true,
            isActive: true,
          },
        },
      },
    });
  }

  async createInternalStaff(dto: CreateInternalStaffDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({
      where: { email },
    });
    if (existing) {
      throw new ConflictException(
        `Email ${email} đã được đăng ký trong hệ thống`,
      );
    }

    const storeId = dto.role === UserRole.SHOP_MANAGER ? dto.storeId : undefined;
    const passwordHash = await this.hashPassword(dto.password);
    let userId: string;
    try {
      userId = await this.prisma.$transaction(async (tx) => {
        if (storeId && !await tx.store.findFirst({ where: { id: storeId, isDeleted: false }, select: { id: true } })) {
          throw new NotFoundException('Cửa hàng trực thuộc không tồn tại');
        }
        const user = await tx.user.create({
          data: {
            email,
            fullName: dto.fullName.trim(),
            phoneNumber: dto.phoneNumber?.trim() || null,
            passwordHash,
            role: dto.role,
            storeId: storeId ?? null,
            isActive: true,
          },
          select: { id: true },
        });
        if (storeId) {
          // Keep the existing owner when several managers are assigned to the same store.
          await tx.store.updateMany({
            where: {
              id: storeId,
              isDeleted: false,
              owner: { role: { in: [UserRole.SYSTEM_ADMIN, UserRole.SYSTEM_MANAGER] } },
            },
            data: { ownerId: user.id },
          });
        }
        return user.id;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(`Email ${email} đã được đăng ký trong hệ thống`);
      }
      throw error;
    }
    const staff = await this.findOneWithStore(userId);
    const appointmentEmail = this.invitations ? await this.invitations.send(userId).catch(() => ({status:'FAILED' as const})) : {status:'FAILED' as const};
    return {...staff, appointmentEmail};
  }

  async resendStaffInvitation(id: string) {
    if (!this.invitations) return {status:'FAILED' as const};
    return this.invitations.send(id);
  }

  async toggleUserStatus(id: string, dto?: ToggleUserStatusDto, actorId?: string) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing || existing.isDeleted) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }
    if (existing.role === UserRole.SYSTEM_ADMIN) {
      throw new ForbiddenException('Không thể khóa hoặc mở khóa tài khoản Quản trị hệ thống tại đây.');
    }
    if (existing.role !== UserRole.SHOP_MANAGER && existing.role !== UserRole.SYSTEM_MANAGER) {
      throw new ForbiddenException('Tài khoản KOL và khách hàng phải được quản lý tại mục Tài khoản KOL & Khách hàng.');
    }

    const nextActive =
      typeof dto?.isActive === 'boolean' ? dto.isActive : !existing.isActive;

    if (actorId) return this.manageStaff(id, {
      expectedRole: existing.role, isActive: nextActive,
      reason: dto?.reason ?? '', successorId: dto?.successorId,
    }, actorId);

    const updated = await this.prisma.user.update({
      where: { id },
      data: { isActive: nextActive },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        isActive: true,
      },
    });
    JwtStrategy.invalidateUser(id);
    return updated;
  }

  async getMe(userId: string) {
    if (!userId) {
      throw new UnauthorizedException(
        'Không tìm thấy định danh người dùng trong token',
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        stores: { where: { isDeleted: false } },
        collaboratorProfile: {
          include: { tier: true },
        },
        socialChannels: true,
        wallet: true,
      },
    });

    if (!user || user.isDeleted || !user.isActive) {
      throw new UnauthorizedException(
        'Tài khoản không tồn tại, đã bị khóa hoặc bị xóa',
      );
    }

    const { passwordHash: _, ...safeUser } = user;
    return {
      ...safeUser,
      avatarUrl: user.avatarUrl || user.collaboratorProfile?.avatarUrl || null,
      storeId: user.storeId || user.stores?.[0]?.id || null,
    };
  }
}
