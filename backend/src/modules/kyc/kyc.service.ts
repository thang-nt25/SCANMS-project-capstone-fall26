import { Cron } from '@nestjs/schedule';
import {
  enforcePolicy,
  forSubmission,
  originalRules,
  policyAction,
  PolicyInput,
  type Rules,
} from './review-policy';
import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';
import { JwtStrategy } from '../../common/strategies/jwt.strategy';
import { SubmitKycDto } from './dto/submit-kyc.dto';
import { ReviewKycDto } from './dto/review-kyc.dto';
import {
  ApplyKolUpgradeDto,
  ApplyShopUpgradeDto,
  ReviewUpgradeApplicationDto,
  ReviewShopApplicationDto,
} from './dto/apply-upgrade.dto';
import { KycStatus, UserRole, SocialPlatform, ShopOnboardingStatus } from '@prisma/client';
import { createHash } from 'node:crypto';
import { mergeChannelRubric } from './channel-rubric.policy';

const KOL_REVIEW_ACTION = 'KOL_APPLICATION_REVIEWED';
type KolReviewStatus = ReviewUpgradeApplicationDto['status'];

function legacyKolReview(value: unknown): {
  status: KolReviewStatus;
  reviewedAt: Date;
  reviewerId: string | null;
  note: string | null;
} | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const metadata = value as Record<string, unknown>;
  if (metadata.reviewHistoryRecorded) return null;
  const saved = metadata.legacyReview as Record<string, unknown> | undefined;
  const status = saved?.status ?? metadata.reviewStatus;
  if (status !== 'VERIFIED' && status !== 'NEEDS_INFO' && status !== 'REJECTED') return null;
  const time = saved?.reviewedAt ?? (status === 'VERIFIED' ? metadata.verifiedAt : metadata.reviewedAt);
  if (typeof time !== 'string' || !Number.isFinite(Date.parse(time))) return null;
  const actor = saved?.reviewerId ?? metadata.reviewedById;
  const reviewerId =
    status === 'VERIFIED' &&
    typeof actor === 'string' &&
    /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(actor)
      ? actor
      : null;
  const reason = saved?.note ?? metadata.rejectionReason;
  return {
    status,
    reviewedAt: new Date(time),
    reviewerId,
    note: status !== 'VERIFIED' && typeof reason === 'string' ? reason : null,
  };
}

function preserveLegacyKolReview(value: unknown) {
  const legacy = legacyKolReview(value);
  return legacy ? { legacyReview: { ...legacy, reviewedAt: legacy.reviewedAt.toISOString() } } : {};
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '');
}

@Injectable()
export class KycService {
  constructor(private readonly prisma: PrismaService) {}

  @Cron('0 */15 * * * *')
  async remindOverdue() {
    const profiles = await this.prisma.collaboratorProfile.findMany({
      where: {
        kycStatus: KycStatus.UNVERIFIED,
        user: { isDeleted: false },
        socialLinksJson: { path: ['reviewPolicy', 'reminders'], equals: true },
      },
      select: { id: true, userId: true, socialLinksJson: true },
    });
    if (!profiles.length) return;
    const reviewers = await this.prisma.user.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        role: { in: [UserRole.SYSTEM_ADMIN, UserRole.SYSTEM_MANAGER] },
      },
      select: { id: true },
    });
    for (const p of profiles) {
      const meta = p.socialLinksJson as any;
      const due = meta.needsInfo
        ? Date.parse(meta.reviewedAt) + meta.reviewPolicy.supplementDays * 86400000
        : Date.parse(meta.submittedAt) + meta.reviewPolicy.hours * 3600000;
      if (!Number.isFinite(due) || Date.now() < due) continue;
      const recipients = meta.needsInfo ? [{ id: p.userId }] : reviewers;
      const title = meta.needsInfo ? 'Hồ sơ KOL quá hạn bổ sung' : 'Hồ sơ KOL quá hạn thẩm định';
      await this.prisma.notification.createMany({
        skipDuplicates: true,
        data: recipients.map(({ id }) => {
          const hash = createHash('sha256').update(['kyc', p.id, due, id, title].join(':')).digest('hex');
          const key = [
            hash.slice(0, 8),
            hash.slice(8, 12),
            '5' + hash.slice(13, 16),
            '8' + hash.slice(17, 20),
            hash.slice(20, 32),
          ].join('-');
          return {
            id: key,
            userId: id,
            title,
            type: 'KOL_REVIEW_OVERDUE',
            data: { profileId: p.id },
            message: meta.needsInfo
              ? 'Vui lòng bổ sung hồ sơ theo yêu cầu của bộ phận vận hành.'
              : 'Vui lòng kiểm tra hồ sơ ' + p.id.slice(0, 8).toUpperCase() + ' trong Duyệt hồ sơ đối tác.',
          };
        }),
      });
    }
  }

  private async activeRules() {
    const rows = await this.prisma.auditLog.findMany({
      where: { action: policyAction },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true, createdAt: true, details: true },
    });
    return this.resolveRules(rows);
  }

  private resolveRules(rows: { id: string; createdAt: Date; details: unknown }[]): Rules {
    let cutoff = Date.now();
    for (const row of rows) {
      const entry = row.details as { rules: Rules; starts: string };
      if (Date.parse(entry.starts) <= cutoff) return { ...entry.rules, version: row.id };
      cutoff = Math.min(cutoff, row.createdAt.getTime());
    }
    // New submissions require a contact number. Keep originalRules for legacy supplements.
    return { ...originalRules, phone: true };
  }

  async policyHistory() {
    const rows = await this.prisma.auditLog.findMany({
      where: { action: policyAction },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: { user: { select: { fullName: true } } },
    });
    const history = rows.map((row) => {
      const { rules, reason, starts } = row.details as unknown as {
        rules: Rules;
        reason: string;
        starts: string;
      };
      return {
        rules: { ...rules, version: row.id },
        reason,
        starts,
        author: row.user?.fullName,
        createdAt: row.createdAt,
      };
    });
    const active = this.resolveRules(rows);
    return { active, history, platforms: originalRules.platforms };
  }

  async savePolicy(userId: string, input: PolicyInput) {
    const { reason, starts, ...rules } = input;
    if (reason.trim().length < 10) throw new BadRequestException('Nhập lý do ít nhất 10 ký tự.');
    if (rules.platforms.length < rules.channels)
      throw new BadRequestException('Chọn đủ nền tảng cho số kênh tối thiểu.');
    if (starts && (!starts.endsWith('Z') || Date.parse(starts) <= Date.now()))
      throw new BadRequestException('Chọn thời điểm áp dụng trong tương lai.');
    await this.prisma.auditLog.create({
      data: {
        action: policyAction,
        userId,
        details: { rules, reason: reason.trim(), starts: starts || new Date().toISOString() },
      },
    });
    return this.policyHistory();
  }

  async applicantPolicy(userId: string) {
    const profile = await this.prisma.collaboratorProfile.findUnique({ where: { userId } });
    const meta = profile?.socialLinksJson as any;
    const current = await this.activeRules();
    if (profile?.kycStatus === 'REJECTED' && meta?.reviewPolicy) {
      const previous = meta.reviewPolicy;
      return {
        ...current,
        retryAllowed: previous.retry,
        retryAfter: Date.parse(meta.reviewedAt) + previous.retryDays * 86400000,
      };
    }
    if (profile?.kycStatus === 'UNVERIFIED' && (meta?.submittedAt || meta?.needsInfo))
      return meta.reviewPolicy ?? originalRules;
    return current;
  }

  /**
   * Lấy hồ sơ KYC của chính KOL
   */
  async getMyKyc(userId: string) {
    const profile = await this.prisma.collaboratorProfile.findUnique({
      where: { userId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
            avatarUrl: true,
            phoneNumber: true,
            role: true,
            socialChannels: true,
          },
        },
        tier: true,
      },
    });

    return profile;
  }

  /**
   * KOL nộp hồ sơ KYC (CCCD, Ngân hàng)
   */
  async submitKyc(userId: string, dto: SubmitKycDto) {
    const platform = dto.platform?.trim().toUpperCase();
    if (platform && !Object.values(SocialPlatform).includes(platform as SocialPlatform)) {
      throw new BadRequestException('Nền tảng mạng xã hội không hợp lệ.');
    }
    const followers = dto.followerCount === undefined ? undefined : Number(dto.followerCount);
    if (
      followers !== undefined &&
      (!Number.isInteger(followers) || followers < 0 || followers > 2147483647)
    ) {
      throw new BadRequestException('Số người theo dõi phải là số nguyên không âm hợp lệ.');
    }
    dto = { ...dto, platform, followerCount: followers };
    if (!dto.frontCardUrl?.trim() || !dto.backCardUrl?.trim()) {
      throw new BadRequestException('Vui lòng tải lên đầy đủ ảnh CCCD mặt trước và mặt sau.');
    }

    const currentPolicy = await this.activeRules();
    return this.prisma.$transaction(async (tx) => {
      let profile = await tx.collaboratorProfile.findUnique({
        where: { userId },
      });

      const existingMeta = (profile?.socialLinksJson as any) || {};
      if (
        profile?.kycStatus === 'UNVERIFIED' &&
        existingMeta.submittedAt &&
        !existingMeta.needsInfo &&
        existingMeta.reviewStatus !== 'NEEDS_INFO'
      )
        throw new BadRequestException('Hồ sơ đang chờ thẩm định.');
      const reviewPolicy = forSubmission(currentPolicy, existingMeta, profile?.kycStatus);
      const saved =
        reviewPolicy.version === 'original'
          ? []
          : await tx.collaboratorSocialChannel.findMany({
              where: { collaboratorId: userId, platformName: { not: platform as SocialPlatform } },
            });
      const channels = [
        {
          platform,
          channelUrl: dto.channelUrl,
          channelName: dto.channelName,
          channelProofUrl: dto.channelProofUrl,
          followerCount: followers,
        },
        ...saved.map((ch) => ({
          platform: ch.platformName,
          channelUrl: ch.channelUrl,
          channelName: ch.channelName,
          followerCount: ch.followerCount,
          channelProofUrl: existingMeta.channels?.find((old: any) => old.channelUrl === ch.channelUrl)
            ?.channelProofUrl,
        })),
      ];
      const user = reviewPolicy.phone ? await tx.user.findUnique({ where: { id: userId } }) : null;
      enforcePolicy(reviewPolicy, dto, channels, user?.phoneNumber);
      const updatedMeta = {
        ...existingMeta,
        reviewPolicy,
        birthDate: dto.birthDate ?? null,
        ...(reviewPolicy.version !== 'original' ? { channels: JSON.parse(JSON.stringify(channels)) } : {}),
        ...preserveLegacyKolReview(existingMeta),
        reviewStatus: 'PENDING_APPROVAL',
        needsInfo: false,
        rejectionReason: null,
        requestedItems: [],
        ...(dto.frontCardUrl ? { frontCardUrl: dto.frontCardUrl } : {}),
        ...(dto.backCardUrl ? { backCardUrl: dto.backCardUrl } : {}),
        ...(dto.channelProofUrl ? { channelProofUrl: dto.channelProofUrl } : {}),
        ...(dto.platform ? { platform: dto.platform } : {}),
        ...(dto.channelName ? { channelName: dto.channelName.trim() } : {}),
        ...(dto.channelUrl ? { channelUrl: dto.channelUrl.trim() } : {}),
        ...(dto.followerCount !== undefined ? { followerCount: Number(dto.followerCount) } : {}),
        submittedAt: new Date().toISOString(),
      };

      if (!profile) {
        profile = await tx.collaboratorProfile.create({
          data: {
            userId,
            idCardNumber: dto.idCardNumber.trim(),
            taxCode: dto.taxCode?.trim() || null,
            bankName: dto.bankName?.trim() || '',
            bankAccountNumber: dto.bankAccountNumber?.trim() || '',
            bankAccountName: dto.bankAccountName?.trim().toUpperCase() || '',
            bio: dto.bio?.trim() || null,
            socialLinksJson: updatedMeta,
            totalFollowers: dto.followerCount !== undefined ? Number(dto.followerCount) : 0,
            kycStatus: KycStatus.UNVERIFIED,
          },
        });
      } else {
        // A submitted identity/bank dossier must be reviewed again. Verification
        // of a previous dossier cannot authorize a replacement beneficiary.
        const targetStatus = KycStatus.UNVERIFIED;
        profile = await tx.collaboratorProfile.update({
          where: { userId },
          data: {
            idCardNumber: dto.idCardNumber.trim(),
            taxCode: dto.taxCode?.trim() || null,
            bankName: dto.bankName !== undefined ? dto.bankName.trim() : profile.bankName,
            bankAccountNumber:
              dto.bankAccountNumber !== undefined ? dto.bankAccountNumber.trim() : profile.bankAccountNumber,
            bankAccountName:
              dto.bankAccountName !== undefined
                ? dto.bankAccountName.trim().toUpperCase()
                : profile.bankAccountName,
            bio: dto.bio?.trim(),
            socialLinksJson: updatedMeta,
            ...(dto.followerCount !== undefined ? { totalFollowers: Number(dto.followerCount) } : {}),
            kycStatus: targetStatus,
          },
        });
      }

      // Tự động đồng bộ vào danh mục Kênh Mạng Xã Hội (FR-07)
      if (dto.platform && dto.channelUrl) {
        const platformEnum = dto.platform as SocialPlatform;
        const existingChannel = await tx.collaboratorSocialChannel.findFirst({
          where: { collaboratorId: userId, platformName: platformEnum },
        });

        if (existingChannel) {
          await tx.collaboratorSocialChannel.update({
            where: { id: existingChannel.id },
            data: {
              channelName: dto.channelName?.trim() || existingChannel.channelName,
              channelUrl: dto.channelUrl.trim(),
              followerCount:
                dto.followerCount !== undefined ? Number(dto.followerCount) : existingChannel.followerCount,
              isPrimary: true,
            },
          });
        } else {
          await tx.collaboratorSocialChannel.create({
            data: {
              collaboratorId: userId,
              platformName: platformEnum,
              channelName: dto.channelName?.trim() || `${dto.platform} Creator`,
              channelUrl: dto.channelUrl.trim(),
              followerCount: dto.followerCount !== undefined ? Number(dto.followerCount) : 0,
              isPrimary: true,
            },
          });
        }
      }

      return {
        message: 'Hồ sơ KYC đã được nộp thành công! Hệ thống sẽ xem xét và phê duyệt.',
        profile,
      };
    });
  }

  /**
   * Khách Hàng nộp đơn nâng cấp tài khoản lên KOL
   */
  async applyKolUpgrade(userId: string, dto: ApplyKolUpgradeDto) {
    if (!dto.frontCardUrl?.trim() || !dto.backCardUrl?.trim()) {
      throw new BadRequestException('Vui lòng tải lên đầy đủ ảnh CCCD mặt trước và mặt sau.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { collaboratorProfile: true },
    });

    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    if (user.collaboratorProfile) {
      const existingJson =
        user.collaboratorProfile.socialLinksJson &&
        typeof user.collaboratorProfile.socialLinksJson === 'object'
          ? (user.collaboratorProfile.socialLinksJson as Record<string, any>)
          : {};
      if (user.collaboratorProfile.kycStatus === KycStatus.VERIFIED) {
        throw new BadRequestException('Hồ sơ đối tác của bạn đã được xác minh.');
      }
      if (
        user.collaboratorProfile.kycStatus === KycStatus.UNVERIFIED &&
        existingJson.submittedAt &&
        existingJson.needsInfo !== true &&
        existingJson.reviewStatus !== 'NEEDS_INFO'
      ) {
        throw new BadRequestException(
          'Hồ sơ đang trong quá trình thẩm định, không thể chỉnh sửa cho đến khi có phản hồi từ Ban Quản Trị.',
        );
      }
    }

    const incomingChannels =
      dto.channels && dto.channels.length > 0
        ? dto.channels
        : dto.platform && dto.channelUrl
          ? [
              {
                platform: dto.platform,
                channelName: dto.channelName || '',
                channelUrl: dto.channelUrl,
                followerCount: Number(dto.followerCount) || 0,
                channelProofUrl: dto.channelProofUrl || '',
                isPrimary: true,
              },
            ]
          : [];

    if (incomingChannels.length === 0) {
      throw new BadRequestException('Vui lòng thêm ít nhất một kênh mạng xã hội');
    }

    const totalFollowers = incomingChannels.reduce((sum, ch) => sum + (Number(ch.followerCount) || 0), 0);
    const primaryChannel = incomingChannels.find((ch) => ch.isPrimary) || incomingChannels[0];

    const reviewPolicy = forSubmission(
      await this.activeRules(),
      user.collaboratorProfile?.socialLinksJson,
      user.collaboratorProfile?.kycStatus,
    );
    enforcePolicy(
      reviewPolicy,
      dto,
      [primaryChannel, ...incomingChannels.filter((c) => c !== primaryChannel)],
      user.phoneNumber,
    );
    const proofData = {
      reviewPolicy,
      birthDate: dto.birthDate ?? null,
      platform: primaryChannel.platform,
      channelName: primaryChannel.channelName.trim(),
      channelUrl: primaryChannel.channelUrl.trim(),
      followerCount: Number(primaryChannel.followerCount) || 0,
      channelProofUrl: primaryChannel.channelProofUrl || null,
      channels: incomingChannels.map((ch) => ({
        platform: ch.platform,
        channelName: ch.channelName.trim(),
        channelUrl: ch.channelUrl.trim(),
        followerCount: Number(ch.followerCount) || 0,
        channelProofUrl: ch.channelProofUrl || null,
        isPrimary: Boolean(ch.isPrimary || ch === primaryChannel),
      })),
      specialtyCategories: dto.specialtyCategories || [],
      contentStyles: dto.contentStyles || [],
      frontCardUrl: dto.frontCardUrl || null,
      backCardUrl: dto.backCardUrl || null,
      submittedAt: new Date().toISOString(),
      ...preserveLegacyKolReview(user.collaboratorProfile?.socialLinksJson),
      reviewStatus: 'PENDING_APPROVAL',
      needsInfo: false,
      rejectionReason: null,
    };

    const profile = await this.prisma.$transaction(
      async (tx) => {
        const latest = await tx.collaboratorProfile.findUnique({ where: { userId } });
        if (latest?.updatedAt.getTime() !== user.collaboratorProfile?.updatedAt.getTime())
          throw new BadRequestException('Hồ sơ đã thay đổi. Vui lòng tải lại.');
        // 1. Upsert CollaboratorProfile
        const profile = await tx.collaboratorProfile.upsert({
          where: { userId },
          create: {
            userId,
            idCardNumber: dto.idCardNumber.trim(),
            taxCode: dto.taxCode?.trim() || null,
            bankName: dto.bankName?.trim() || '',
            bankAccountNumber: dto.bankAccountNumber?.trim() || '',
            bankAccountName: dto.bankAccountName?.trim().toUpperCase() || '',
            bio: dto.bio?.trim() || null,
            socialLinksJson: proofData,
            totalFollowers,
            kycStatus: KycStatus.UNVERIFIED,
          },
          update: {
            idCardNumber: dto.idCardNumber.trim(),
            taxCode: dto.taxCode?.trim() || null,
            bankName: dto.bankName?.trim() || '',
            bankAccountNumber: dto.bankAccountNumber?.trim() || '',
            bankAccountName: dto.bankAccountName?.trim().toUpperCase() || '',
            bio: dto.bio?.trim() || null,
            socialLinksJson: proofData,
            totalFollowers,
            kycStatus: KycStatus.UNVERIFIED,
          },
        });

        // 2. Tạo/cập nhật tất cả kênh mạng xã hội của KOL
        for (let i = 0; i < incomingChannels.length; i++) {
          const ch = incomingChannels[i];
          const isPrimary = Boolean(ch.isPrimary || (i === 0 && !incomingChannels.some((c) => c.isPrimary)));
          const existingChannel = await tx.collaboratorSocialChannel.findFirst({
            where: { collaboratorId: userId, platformName: ch.platform },
          });

          if (existingChannel) {
            await tx.collaboratorSocialChannel.update({
              where: { id: existingChannel.id },
              data: {
                channelName: ch.channelName.trim(),
                channelUrl: ch.channelUrl.trim(),
                followerCount: Number(ch.followerCount) || 0,
                isPrimary,
              },
            });
          } else {
            await tx.collaboratorSocialChannel.create({
              data: {
                collaboratorId: userId,
                platformName: ch.platform,
                channelName: ch.channelName.trim(),
                channelUrl: ch.channelUrl.trim(),
                followerCount: Number(ch.followerCount) || 0,
                isPrimary,
              },
            });
          }
        }

        return profile;
      },
      { isolationLevel: 'Serializable' },
    );

    return {
      success: true,
      message:
        'Đã gửi hồ sơ KOL.' +
        (reviewPolicy.hours ? ' Thời hạn thẩm định: ' + reviewPolicy.hours + ' giờ.' : ''),
      profile,
    };
  }

  /**
   * Khách Hàng nộp đơn nâng cấp mở Gian Hàng (Shop Manager)
   */
  async applyShopUpgrade(userId: string, dto: ApplyShopUpgradeDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { stores: true },
    });

    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    if (
      !dto.idCardNumber?.trim() ||
      !dto.frontCardUrl?.trim() ||
      !dto.backCardUrl?.trim() ||
      !dto.businessLicenseUrl?.trim()
    ) {
      throw new BadRequestException(
        'Hồ sơ bắt buộc có số CCCD, ảnh hai mặt CCCD người đại diện và giấy phép đăng ký kinh doanh.',
      );
    }

    const existingStore = user.stores.find((item) => !item.isDeleted);
    if (
      existingStore &&
      !(<ShopOnboardingStatus[]>[
        ShopOnboardingStatus.DRAFT,
        ShopOnboardingStatus.NEEDS_INFO,
        ShopOnboardingStatus.REJECTED,
      ]).includes(existingStore.onboardingStatus)
    ) {
      throw new BadRequestException(
        existingStore.onboardingStatus === ShopOnboardingStatus.VERIFIED
          ? 'Gian hàng đã được xác minh.'
          : 'Hồ sơ đang chờ Ban Quản Trị xử lý, vui lòng chờ kết quả trước khi gửi lại.',
      );
    }

    const baseSlug = slugify(dto.shopName) || 'shop';
    const uniqueSlug = `${baseSlug}-${Math.random().toString(36).substring(2, 6)}`;
    const submittedAt = new Date();

    const legalDocs = {
      representativeName: user.fullName?.trim() || dto.bankAccountName.trim().toUpperCase(),
      businessType: dto.businessType,
      taxCode: dto.taxCode.trim(),
      bankName: dto.bankName.trim(),
      bankAccountNumber: dto.bankAccountNumber.trim(),
      bankAccountName: dto.bankAccountName.trim().toUpperCase(),
      idCardNumber: dto.idCardNumber?.trim() || null,
      frontCardUrl: dto.frontCardUrl || null,
      backCardUrl: dto.backCardUrl || null,
      businessLicenseUrl: dto.businessLicenseUrl || null,
      brandAuthorizationUrl: dto.brandAuthorizationUrl || null,
      contactPhone: dto.contactPhone.trim(),
      contactEmail: dto.contactEmail.trim(),
      warehouseAddress: dto.warehouseAddress.trim(),
      submittedAt: submittedAt.toISOString(),
    };

    let store;
    if (existingStore) {
      store = await this.prisma.store.update({
        where: { id: existingStore.id },
        data: {
          name: dto.shopName.trim(),
          description: dto.description?.trim() || null,
          onboardingData: legalDocs,
          onboardingStatus: ShopOnboardingStatus.PENDING_APPROVAL,
          onboardingSubmittedAt: submittedAt,
          onboardingReviewedAt: null,
          onboardingReviewedById: null,
          onboardingReviewNote: null,
          isVerified: false,
          isActive: false,
        },
      });
    } else {
      store = await this.prisma.store.create({
        data: {
          ownerId: userId,
          name: dto.shopName.trim(),
          slug: uniqueSlug,
          description: dto.description?.trim() || null,
          onboardingData: legalDocs,
          onboardingStatus: ShopOnboardingStatus.PENDING_APPROVAL,
          onboardingSubmittedAt: submittedAt,
          isVerified: false,
          isActive: false,
        },
      });
    }

    return {
      success: true,
      message:
        'Hồ sơ mở Gian Hàng đã được gửi thành công. Ban Quản Trị SCANMS sẽ thẩm định giấy phép kinh doanh & kho hàng theo Nghị định 85/2021/NĐ-CP.',
      store,
    };
  }

  /**
   * Khách hàng lấy trạng thái các đơn xin nâng cấp của mình
   */
  async getMyUpgradeStatus(userId: string) {
    const [kolProfile, userStores, user] = await Promise.all([
      this.prisma.collaboratorProfile.findUnique({
        where: { userId },
        include: {
          tier: true,
          user: {
            include: { socialChannels: true },
          },
        },
      }),
      this.prisma.store.findMany({
        where: { ownerId: userId, isDeleted: false },
      }),
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, role: true, email: true, fullName: true },
      }),
    ]);

    const kolMeta =
      kolProfile?.socialLinksJson && typeof kolProfile.socialLinksJson === 'object'
        ? (kolProfile.socialLinksJson as Record<string, any>)
        : {};
    const kolReviewStatus =
      kolProfile?.kycStatus === KycStatus.VERIFIED
        ? 'VERIFIED'
        : kolProfile?.kycStatus === KycStatus.REJECTED
          ? 'REJECTED'
          : kolMeta.needsInfo === true || kolMeta.reviewStatus === 'NEEDS_INFO'
            ? 'NEEDS_INFO'
            : kolMeta.submittedAt || kolProfile?.idCardNumber
              ? 'PENDING_APPROVAL'
              : 'DRAFT';

    return {
      userRole: user?.role || 'CUSTOMER',
      kolApplication: kolProfile
        ? {
            id: kolProfile.id,
            status: kolProfile.kycStatus,
            reviewStatus: kolReviewStatus,
            rejectionReason: kolMeta.rejectionReason || null,
            idCardNumber: kolProfile.idCardNumber,
            taxCode: kolProfile.taxCode,
            bankName: kolProfile.bankName,
            bankAccountNumber: kolProfile.bankAccountNumber,
            bankAccountName: kolProfile.bankAccountName,
            bio: kolProfile.bio,
            tier: kolProfile.tier?.name,
            totalFollowers: kolProfile.totalFollowers,
            socialLinksJson: kolProfile.socialLinksJson,
            channels: kolProfile.user?.socialChannels || [],
            submittedAt: kolMeta.submittedAt || kolProfile.createdAt,
            updatedAt: kolProfile.updatedAt,
          }
        : null,
      shopApplication:
        userStores && userStores.length > 0
          ? {
              id: userStores[0].id,
              name: userStores[0].name,
              description: userStores[0].description,
              slug: userStores[0].slug,
              isVerified: userStores[0].isVerified,
              onboardingStatus: userStores[0].onboardingStatus,
              onboardingData: userStores[0].onboardingData,
              onboardingSubmittedAt: userStores[0].onboardingSubmittedAt,
              onboardingReviewedAt: userStores[0].onboardingReviewedAt,
              onboardingReviewNote: userStores[0].onboardingReviewNote,
              warehouseAddress:
                ((userStores[0].onboardingData as Record<string, any> | null)?.warehouseAddress as
                  string | undefined) || userStores[0].policyShipping,
              submittedAt: userStores[0].onboardingSubmittedAt || userStores[0].createdAt,
              updatedAt: userStores[0].updatedAt,
            }
          : null,
    };
  }

  /**
   * Lấy danh sách hồ sơ KYC chờ duyệt (Dành cho Admin / Shop)
   */
  async getPendingKycList() {
    return this.prisma.collaboratorProfile.findMany({
      where: {
        idCardNumber: { not: null },
        user: { isDeleted: false },
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
            phoneNumber: true,
            createdAt: true,
            role: true,
            socialChannels: true,
          },
        },
        tier: true,
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  /**
   * Lấy danh sách tổng hợp tất cả các đơn xin nâng cấp (KOL và Gian Hàng Shop)
   */
  async getUpgradeApplications() {
    const [kolApplications, shopApplications] = await Promise.all([
      this.prisma.collaboratorProfile.findMany({
        where: { user: { isDeleted: false } },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              fullName: true,
              avatarUrl: true,
              phoneNumber: true,
              role: true,
              socialChannels: true,
              createdAt: true,
            },
          },
          tier: true,
        },
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.store.findMany({
        where: {
          isDeleted: false,
          onboardingStatus: { not: ShopOnboardingStatus.DRAFT },
        },
        include: {
          owner: {
            select: {
              id: true,
              email: true,
              fullName: true,
              phoneNumber: true,
              role: true,
              createdAt: true,
            },
          },
          onboardingReviewer: {
            select: { id: true, fullName: true, email: true },
          },
        },
        orderBy: { updatedAt: 'desc' },
      }),
    ]);

    return {
      kolApplications,
      shopApplications,
    };
  }

  async getKolReviewDetail(id: string) {
    const log = await this.prisma.auditLog.findFirst({
      where: { id, action: KOL_REVIEW_ACTION },
      select: { details: true },
    });
    const details = log?.details as { profileId?: string } | null;
    // New events carry the immutable profile ID; legacy event IDs are profile IDs.
    // Never match by applicant name: different accounts can have the same name.
    if (log && !details?.profileId) return { profile: null, source: 'CURRENT_PROFILE' as const };
    const profile = await this.prisma.collaboratorProfile.findUnique({
      where: { id: details?.profileId || id },
      select: {
        id: true,
        userId: true,
        avatarUrl: true,
        idCardNumber: true,
        taxCode: true,
        bankName: true,
        bankAccountNumber: true,
        bankAccountName: true,
        bio: true,
        kycStatus: true,
        socialLinksJson: true,
        updatedAt: true,
        tier: { select: { id: true, name: true, extraBonusPercentage: true } },
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phoneNumber: true,
            avatarUrl: true,
            socialChannels: {
              select: {
                id: true,
                platformName: true,
                channelName: true,
                channelUrl: true,
                followerCount: true,
                isPrimary: true,
              },
            },
          },
        },
      },
    });
    if (!log && (!profile || !legacyKolReview(profile.socialLinksJson))) {
      throw new NotFoundException('Không tìm thấy lượt thẩm định');
    }
    return { profile, source: 'CURRENT_PROFILE' as const };
  }

  async getKolReviewHistory() {
    const [logs, profiles] = await this.prisma.$transaction(
      [
        this.prisma.auditLog.findMany({
          where: { action: KOL_REVIEW_ACTION },
          select: { id: true, createdAt: true, details: true, user: { select: { fullName: true } } },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        }),
        this.prisma.collaboratorProfile.findMany({
          select: { id: true, socialLinksJson: true, user: { select: { fullName: true } } },
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    const entries = logs.map((log) => {
      const details = log.details as {
        profileId?: string;
        submittedAt?: string;
        applicantName: string;
        status: KolReviewStatus;
        note: string | null;
        legacyReviewerId?: string | null;
      };
      return {
        id: log.id,
        profileId: details.profileId,
        submittedAt: details.submittedAt,
        applicantName: details.applicantName,
        status: details.status,
        note: details.note,
        reviewedAt: log.createdAt,
        reviewerName: log.user?.fullName ?? null,
        legacyReviewerId: details.legacyReviewerId ?? null,
      };
    });
    for (const profile of profiles) {
      const legacy = legacyKolReview(profile.socialLinksJson);
      if (!legacy) continue;
      entries.push({
        id: profile.id,
        profileId: profile.id,
        submittedAt: undefined,
        applicantName: profile.user.fullName,
        status: legacy.status,
        note: legacy.note,
        reviewedAt: legacy.reviewedAt,
        reviewerName: null,
        legacyReviewerId: legacy.reviewerId,
      });
    }
    const reviewerIds = [
      ...new Set(entries.flatMap((entry) => (entry.legacyReviewerId ? [entry.legacyReviewerId] : []))),
    ];
    const reviewers = reviewerIds.length
      ? await this.prisma.user.findMany({
          where: { id: { in: reviewerIds } },
          select: { id: true, fullName: true },
        })
      : [];
    const reviewerNames = new Map(reviewers.map((user) => [user.id, user.fullName]));
    return entries
      .sort((a, b) => b.reviewedAt.getTime() - a.reviewedAt.getTime() || b.id.localeCompare(a.id))
      .map(({ legacyReviewerId, ...entry }) => ({
        ...entry,
        reviewerName:
          entry.reviewerName ?? (legacyReviewerId ? (reviewerNames.get(legacyReviewerId) ?? null) : null),
      }));
  }

  /**
   * Admin duyệt hồ sơ KOL
   */
  async reviewKolApplication(profileId: string, dto: ReviewUpgradeApplicationDto, reviewerId?: string) {
    const profile = await this.prisma.collaboratorProfile.findUnique({
      where: { id: profileId },
      include: { user: true },
    });

    if (!profile) {
      throw new NotFoundException('Không tìm thấy hồ sơ đối tác');
    }

    if (reviewerId && reviewerId === profile.userId) {
      throw new ForbiddenException(
        'Vi phạm nguyên tắc Maker-Checker: Người duyệt hồ sơ eKYC không thể tự duyệt hồ sơ của chính mình.',
      );
    }

    if (dto.status !== 'VERIFIED' && (!dto.note || dto.note.trim().length < 10)) {
      throw new BadRequestException(
        'Vui lòng nhập lý do từ chối hoặc nội dung yêu cầu bổ sung chi tiết (tối thiểu 10 ký tự).',
      );
    }

    const currentJson =
      profile.socialLinksJson &&
      typeof profile.socialLinksJson === 'object' &&
      !Array.isArray(profile.socialLinksJson)
        ? profile.socialLinksJson
        : {};
    if (currentJson.reviewPolicy && (profile.kycStatus !== 'UNVERIFIED' || currentJson.needsInfo === true)) {
      throw new BadRequestException('Hồ sơ không ở trạng thái chờ thẩm định.');
    }
    const rules = currentJson.reviewPolicy as unknown as Rules | undefined;
    if (dto.status === 'NEEDS_INFO' && rules?.supplement === false)
      throw new BadRequestException('Chính sách hồ sơ này không cho phép yêu cầu bổ sung.');
    let bronzeTierId: string | undefined;
    const reviewedAt = new Date();
    const priorReview = legacyKolReview(currentJson);
    const recordReview = async (tx: Pick<PrismaService, 'auditLog'>, note: string | null) => {
      const applicantName = profile.user.fullName;
      if (priorReview) {
        const digest = createHash('sha256')
          .update(`${profileId}:${priorReview.reviewedAt.toISOString()}`)
          .digest('hex');
        const eventId = `${digest.slice(0, 8)}-${digest.slice(8, 12)}-${digest.slice(12, 16)}-${digest.slice(16, 20)}-${digest.slice(20, 32)}`;
        await tx.auditLog.upsert({
          where: { eventId },
          update: {},
          create: {
            eventId,
            action: KOL_REVIEW_ACTION,
            createdAt: priorReview.reviewedAt,
            details: {
              profileId,
              applicantName,
              status: priorReview.status,
              note: priorReview.note,
              legacyReviewerId: priorReview.reviewerId,
            },
          },
        });
      }
      await tx.auditLog.create({
        data: {
          action: KOL_REVIEW_ACTION,
          userId: reviewerId,
          createdAt: reviewedAt,
          details: {
            profileId, applicantName, status: dto.status, note,
            ...(typeof currentJson.submittedAt === 'string' ? { submittedAt: currentJson.submittedAt } : {}),
          },
        },
      });
    };

    if (dto.status === 'VERIFIED') {
      const bronzeTier = await this.prisma.collaboratorTier.findFirst({
        where: {
          OR: [
            { name: { contains: 'Đồng', mode: 'insensitive' } },
            { name: { contains: 'Bronze', mode: 'insensitive' } },
            { minRevenueThreshold: 0 },
          ],
        },
        orderBy: { minRevenueThreshold: 'asc' },
      });
      if (bronzeTier) {
        bronzeTierId = bronzeTier.id;
      }
    }

    if (dto.status === 'VERIFIED') {
      const updatedProfile = await this.prisma.$transaction(async (tx) => {
        if (profile.user.role === UserRole.CUSTOMER) {
          await tx.user.update({
            where: { id: profile.userId },
            data: { role: UserRole.COLLABORATOR },
          });
        }

        await tx.wallet.upsert({
          where: { collaboratorId: profile.userId },
          create: {
            collaboratorId: profile.userId,
            availableBalance: 0,
            pendingBalance: 0,
          },
          update: {},
        });

        const baseJson = dto.channelRubric
          ? mergeChannelRubric(currentJson, dto.channelRubric, reviewerId ?? 'SYSTEM', reviewedAt)
          : currentJson;

        const updated = await tx.collaboratorProfile.update({
          where: { id: profileId },
          data: {
            kycStatus: KycStatus.VERIFIED,
            ...(bronzeTierId ? { tierId: bronzeTierId } : {}),
            socialLinksJson: {
              ...baseJson,
              reviewStatus: 'VERIFIED',
              needsInfo: false,
              rejectionReason: null,
              requestedItems: [],
              channelsVerified: true,
              verifiedAt: reviewedAt.toISOString(),
              reviewHistoryRecorded: true,
              ...(reviewerId ? { reviewedById: reviewerId } : {}),
            },
          },
        });

        await tx.notification.create({
          data: {
            userId: profile.userId,
            title: 'Chúc mừng! Bạn đã trở thành Đối tác KOL chính thức',
            message:
              'Hồ sơ đối tác sáng tạo nội dung & liên kết tiếp thị của bạn đã được Admin SCANMS phê duyệt cấp Tích Xanh.',
            type: 'KOL_APPROVED',
          },
        });
        await recordReview(tx, dto.note?.trim() || null);

        return updated;
      });

      JwtStrategy.invalidateUser(profile.userId);
      return {
        success: true,
        message: 'Đã phê duyệt hồ sơ KOL thành công',
        profile: updatedProfile,
      };
    }

    const needsInfo = dto.status === 'NEEDS_INFO';
    const requestedItems = [
      ...new Set((dto.requestedItems ?? []).map((item) => item.trim()).filter(Boolean)),
    ];
    const note =
      dto.note?.trim() ||
      (needsInfo
        ? 'Vui lòng bổ sung thông tin để tiếp tục thẩm định.'
        : 'Hồ sơ nâng cấp KOL chưa đáp ứng điều kiện của SCANMS.');
    const message = requestedItems.length
      ? `${note}\n\nMục cần chỉnh sửa:\n${requestedItems.map((item) => `• ${item}`).join('\n')}`
      : note;

    const updatedProfile = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.collaboratorProfile.update({
        where: { id: profileId },
        data: {
          kycStatus: needsInfo ? KycStatus.UNVERIFIED : KycStatus.REJECTED,
          socialLinksJson: {
            ...currentJson,
            reviewStatus: dto.status,
            needsInfo,
            rejectionReason: note,
            requestedItems,
            reviewedAt: reviewedAt.toISOString(),
            reviewHistoryRecorded: true,
          },
        },
      });

      await tx.notification.create({
        data: {
          userId: profile.userId,
          title: needsInfo ? 'Hồ sơ đối tác KOL cần bổ sung thông tin' : 'Hồ sơ đối tác KOL đã bị từ chối',
          message,
          type: needsInfo ? 'KOL_NEEDS_INFO' : 'KOL_REJECTED',
        },
      });
      await recordReview(tx, note);

      return updated;
    });

    return {
      success: true,
      message: needsInfo ? 'Đã gửi yêu cầu bổ sung hồ sơ cho đối tác' : 'Đã từ chối hồ sơ KOL thành công',
      profile: updatedProfile,
    };
  }

  /**
   * Admin duyệt hồ sơ Gian Hàng (Shop)
   */
  async reviewShopApplication(reviewerId: string, storeId: string, dto: ReviewShopApplicationDto) {
    const store = await this.prisma.store.findUnique({
      where: { id: storeId },
      include: { owner: true },
    });

    if (!store) {
      throw new NotFoundException('Không tìm thấy gian hàng');
    }

    if (
      !(<ShopOnboardingStatus[]>[
        ShopOnboardingStatus.PENDING_APPROVAL,
        ShopOnboardingStatus.NEEDS_INFO,
      ]).includes(store.onboardingStatus)
    ) {
      throw new BadRequestException('Chỉ có thể xử lý hồ sơ đang chờ duyệt hoặc chờ bổ sung.');
    }

    if (dto.status !== 'VERIFIED' && !dto.note?.trim()) {
      throw new BadRequestException('Vui lòng ghi rõ lý do từ chối hoặc nội dung cần Shop bổ sung.');
    }

    const updatedStore = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM stores WHERE id = ${storeId}::uuid FOR UPDATE`;
      const current = await tx.store.findUnique({
        where: { id: storeId },
        include: { owner: true },
      });
      if (!current) throw new NotFoundException('Không tìm thấy gian hàng');
      if (
        !(<ShopOnboardingStatus[]>[
          ShopOnboardingStatus.PENDING_APPROVAL,
          ShopOnboardingStatus.NEEDS_INFO,
        ]).includes(current.onboardingStatus)
      ) {
        throw new BadRequestException('Hồ sơ đã được xử lý bởi một quản trị viên khác.');
      }

      const reviewedAt = new Date();
      const updated = await tx.store.update({
        where: { id: storeId },
        data: {
          isVerified: dto.status === 'VERIFIED',
          isActive: dto.status === 'VERIFIED',
          onboardingStatus: dto.status,
          onboardingReviewedAt: reviewedAt,
          onboardingReviewedById: reviewerId,
          onboardingReviewNote: dto.note?.trim() || null,
        },
      });
      await tx.auditLog.create({
        data: {
          userId: reviewerId,
          action: 'SHOP_ONBOARDING_REVIEWED',
          details: {
            storeId,
            ownerId: current.ownerId,
            previousStatus: current.onboardingStatus,
            status: dto.status,
            note: dto.note?.trim() || null,
          },
        },
      });

      if (dto.status === 'VERIFIED') {
        if (current.owner.role === UserRole.CUSTOMER) {
          await tx.user.update({
            where: { id: current.ownerId },
            data: { role: UserRole.SHOP_MANAGER },
          });
        }
        let ownerWallet = await tx.wallet.findUnique({
          where: { collaboratorId: current.ownerId },
        });
        if (!ownerWallet) {
          ownerWallet = await tx.wallet.create({
            data: {
              collaboratorId: current.ownerId,
              availableBalance: 0,
              pendingBalance: 0,
            },
          });
        }
        const existingStoreWallet = await tx.storeWallet.findUnique({
          where: {
            walletId_storeId: { walletId: ownerWallet.id, storeId: current.id },
          },
        });
        if (!existingStoreWallet) {
          await tx.storeWallet.create({
            data: {
              walletId: ownerWallet.id,
              storeId: current.id,
              availableBalance: 0,
              pendingBalance: 0,
            },
          });
        }
        await tx.notification.create({
          data: {
            userId: current.ownerId,
            title: 'Gian hàng của bạn đã được chứng thực!',
            message: `Gian hàng "${current.name}" đã được Ban Quản Trị SCANMS xác minh và kích hoạt.`,
            type: 'SHOP_APPROVED',
          },
        });
      } else {
        await tx.notification.create({
          data: {
            userId: current.ownerId,
            title:
              dto.status === 'NEEDS_INFO' ? 'Hồ sơ gian hàng cần bổ sung' : 'Hồ sơ gian hàng chưa được duyệt',
            message: dto.note!.trim(),
            type: dto.status === 'NEEDS_INFO' ? 'SHOP_NEEDS_INFO' : 'SHOP_REJECTED',
          },
        });
      }
      return updated;
    });

    return {
      success: true,
      message:
        dto.status === 'VERIFIED'
          ? 'Gian hàng đã được xác minh và kích hoạt.'
          : dto.status === 'NEEDS_INFO'
            ? 'Đã yêu cầu Shop bổ sung hồ sơ.'
            : 'Đã từ chối hồ sơ gian hàng.',
      store: updatedStore,
    };
  }

  /**
   * Phê duyệt hoặc từ chối KYC cũ
   */
  async reviewKyc(profileId: string, dto: ReviewKycDto, reviewerId: string) {
    return this.reviewKolApplication(
      profileId,
      {
        status: dto.status === KycStatus.VERIFIED ? 'VERIFIED' : 'REJECTED',
        note: dto.note,
      },
      reviewerId,
    );
  }
}
