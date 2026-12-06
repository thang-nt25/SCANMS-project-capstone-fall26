import {
  Injectable,
  UnauthorizedException,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import * as bcrypt from 'bcryptjs';
import { Prisma, UserRole } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import { JwtStrategy } from '../../common/strategies/jwt.strategy';
import { AccountListQueryDto, ChangeAccountStatusDto } from './dto/account-management.dto';
import {
  CreateInternalStaffDto,
  ToggleUserStatusDto,
} from './dto/create-internal-staff.dto';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  private readonly accountSelect = {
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
        role: staff.role,
        phoneNumber: staff.phoneNumber,
        isActive: staff.isActive,
        createdAt: staff.createdAt,
        stores: assignedStore ? [assignedStore] : staff.stores,
      };
    });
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
    return this.findOneWithStore(userId);
  }

  async toggleUserStatus(id: string, dto?: ToggleUserStatusDto) {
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
