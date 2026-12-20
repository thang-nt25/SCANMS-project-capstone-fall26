import { Injectable, Logger, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';
import {
  QueryAuditLogsDto,
  ExportAuditLogsDto,
  AuditStatsResponse,
  AuditActionDefinition,
  AuditCategory,
  AuditSeverity,
} from './dto/audit.dto';
import { Prisma } from '@prisma/client';
import { sanitizeAuditDetails, auditCsvCell } from './audit-safety';
import { vietnamDayStart } from '../dashboard/analytics-time';

export const AUDIT_ACTIONS: AuditActionDefinition[] = [
  // AUTH
  {
    code: 'USER_REGISTER',
    nameVi: 'Đăng ký tài khoản',
    category: 'AUTH',
    severity: 'INFO',
    description: 'Người dùng mới đăng ký tham gia hệ thống',
  },
  {
    code: 'USER_LOGIN',
    nameVi: 'Đăng nhập hệ thống',
    category: 'AUTH',
    severity: 'INFO',
    description: 'Người dùng đăng nhập thành công vào hệ thống',
  },
  {
    code: 'USER_LOGOUT',
    nameVi: 'Đăng xuất',
    category: 'AUTH',
    severity: 'INFO',
    description: 'Người dùng kết thúc phiên đăng nhập',
  },
  {
    code: 'PASSWORD_CHANGED',
    nameVi: 'Đổi mật khẩu',
    category: 'AUTH',
    severity: 'WARN',
    description: 'Người dùng cập nhật mật khẩu đăng nhập',
  },
  {
    code: 'KYC_APPROVED',
    nameVi: 'Duyệt hồ sơ KYC',
    category: 'AUTH',
    severity: 'INFO',
    description: 'Admin hoặc Shop duyệt danh tính CTV',
  },
  {
    code: 'KYC_REJECTED',
    nameVi: 'Từ chối hồ sơ KYC',
    category: 'AUTH',
    severity: 'WARN',
    description: 'Từ chối hồ sơ danh tính do không hợp lệ',
  },
  {
    code: 'USER_STATUS_UPDATED',
    nameVi: 'Khóa / Mở tài khoản',
    category: 'AUTH',
    severity: 'CRITICAL',
    description: 'Thay đổi trạng thái hoạt động tài khoản',
  },

  // FINANCIAL
  {
    code: 'PAYOUT_REQUESTED',
    nameVi: 'Yêu cầu rút tiền',
    category: 'FINANCIAL',
    severity: 'INFO',
    description: 'KOL gửi yêu cầu rút hoa hồng',
  },
  {
    code: 'PAYOUT_APPROVED',
    nameVi: 'Duyệt lệnh rút tiền',
    category: 'FINANCIAL',
    severity: 'WARN',
    description: 'Chủ shop hoặc kế toán duyệt chuyển tiền hoa hồng',
  },
  {
    code: 'PAYOUT_REJECTED',
    nameVi: 'Từ chối rút tiền',
    category: 'FINANCIAL',
    severity: 'WARN',
    description: 'Từ chối lệnh rút tiền kèm lý do',
  },
  {
    code: 'COMMISSION_RULE_CREATED',
    nameVi: 'Tạo chính sách thưởng',
    category: 'FINANCIAL',
    severity: 'INFO',
    description: 'Thiết lập mốc hoa hồng và bậc thưởng doanh số mới',
  },
  {
    code: 'COMMISSION_RULE_UPDATED',
    nameVi: 'Sửa chính sách thưởng',
    category: 'FINANCIAL',
    severity: 'WARN',
    description: 'Thay đổi tỷ lệ hoặc mốc thưởng hoa hồng',
  },
  {
    code: 'COMMISSION_FROZEN',
    nameVi: 'Đóng băng hoa hồng',
    category: 'FINANCIAL',
    severity: 'CRITICAL',
    description: 'Đóng băng hoa hồng nghi vấn gian lận',
  },

  // PRODUCT & MEDIA
  {
    code: 'PRODUCT_CREATED',
    nameVi: 'Tạo sản phẩm',
    category: 'PRODUCT',
    severity: 'INFO',
    description: 'Thêm sản phẩm mới vào gian hàng',
  },
  {
    code: 'PRODUCT_UPDATED',
    nameVi: 'Cập nhật sản phẩm',
    category: 'PRODUCT',
    severity: 'INFO',
    description: 'Chỉnh sửa thông tin, giá bán hoặc hoa hồng sản phẩm',
  },
  {
    code: 'PRODUCT_DELETED',
    nameVi: 'Xóa sản phẩm',
    category: 'PRODUCT',
    severity: 'WARN',
    description: 'Xóa hoặc ngừng kinh doanh sản phẩm',
  },
  {
    code: 'MEDIA_REVIEWED',
    nameVi: 'Kiểm duyệt video review',
    category: 'PRODUCT',
    severity: 'INFO',
    description: 'Shop duyệt, từ chối hoặc ghim video của KOL',
  },

  // SAMPLE & CAMPAIGN
  {
    code: 'SAMPLE_REQUEST_CREATED',
    nameVi: 'Gửi yêu cầu mẫu thử',
    category: 'SAMPLE_CAMPAIGN',
    severity: 'INFO',
    description: 'KOL gửi yêu cầu xin sản phẩm mẫu trải nghiệm',
  },
  {
    code: 'SAMPLE_REQUEST_APPROVED',
    nameVi: 'Duyệt gửi hàng mẫu',
    category: 'SAMPLE_CAMPAIGN',
    severity: 'INFO',
    description: 'Shop duyệt gửi hàng mẫu kèm mã vận đơn',
  },
  {
    code: 'SAMPLE_REQUEST_REJECTED',
    nameVi: 'Từ chối gửi mẫu thử',
    category: 'SAMPLE_CAMPAIGN',
    severity: 'WARN',
    description: 'Shop từ chối yêu cầu xin mẫu của KOL',
  },
  {
    code: 'CAMPAIGN_CREATED',
    nameVi: 'Tạo chiến dịch mới',
    category: 'SAMPLE_CAMPAIGN',
    severity: 'INFO',
    description: 'Khởi tạo chiến dịch marketing độc quyền',
  },
  {
    code: 'CAMPAIGN_INVITE_SENT',
    nameVi: 'Gửi thiệp mời chiến dịch',
    category: 'SAMPLE_CAMPAIGN',
    severity: 'INFO',
    description: 'Gửi thẻ mời tham gia chiến dịch qua chat',
  },
  {
    code: 'CAMPAIGN_INVITE_ACCEPTED',
    nameVi: 'Chấp nhận lời mời chiến dịch',
    category: 'SAMPLE_CAMPAIGN',
    severity: 'INFO',
    description: 'KOL đồng ý tham gia chiến dịch',
  },
  {
    code: 'CAMPAIGN_INVITE_REJECTED',
    nameVi: 'Từ chối lời mời chiến dịch',
    category: 'SAMPLE_CAMPAIGN',
    severity: 'INFO',
    description: 'KOL từ chối tham gia chiến dịch',
  },

  // Automated flags require review; they are not adjudicated violations.
  {
    code: 'AI_FRAUD_FLAG',
    nameVi: 'Ghi nhận dấu hiệu bất thường',
    category: 'AI_SECURITY',
    severity: 'WARN',
    description: 'Quy tắc tự động ghi nhận dấu hiệu cần xác minh; chưa phải kết luận vi phạm.',
  },
  {
    code: 'HTTP_POST_AuthController_login',
    nameVi: 'Yêu cầu đăng nhập',
    category: 'AUTH',
    severity: 'INFO',
    description: 'Ghi nhận yêu cầu đăng nhập; không xác nhận kết quả đăng nhập.',
  },
  // AI & SECURITY
  {
    code: 'AI_FRAUD_FLAGGED',
    nameVi: 'Cảnh báo gian lận AI',
    category: 'AI_SECURITY',
    severity: 'CRITICAL',
    description: 'Hệ thống AI phát hiện bất thường traffic hoặc conversion',
  },
  {
    code: 'AI_FRAUD_ACTION_APPLIED',
    nameVi: 'Xử lý vi phạm gian lận',
    category: 'AI_SECURITY',
    severity: 'CRITICAL',
    description: 'Thực thi phán quyết phòng vệ: Đóng băng ví, tạm dừng link',
  },
  {
    code: 'FRAUD_ALERT_DISMISSED',
    nameVi: 'Bác bỏ cảnh báo gian lận',
    category: 'AI_SECURITY',
    severity: 'INFO',
    description: 'Xác nhận lưu lượng an toàn và bỏ cờ cảnh báo',
  },
  {
    code: 'CREATE_REFERRAL_LINK',
    nameVi: 'Tạo link tiếp thị',
    category: 'SYSTEM',
    severity: 'INFO',
    description: 'Tạo link định danh tiếp thị liên kết',
  },
  {
    code: 'ADMIN_VIEW_TRACKING_EVENTS',
    nameVi: 'Tra cứu lịch sử truy cập',
    category: 'SYSTEM',
    severity: 'WARN',
    description: 'Quản trị viên truy cập dữ liệu kỹ thuật chi tiết',
  },
  {
    code: 'ANALYTICS_PAGE_VIEW',
    nameVi: 'Xem trang phân tích & báo cáo',
    category: 'SYSTEM',
    severity: 'INFO',
    description: 'Người dùng truy cập vào trang thống kê phân tích số liệu',
  },
  {
    code: 'ANALYTICS_CTA_CLICK',
    nameVi: 'Tương tác nút thao tác trên sàn',
    category: 'SYSTEM',
    severity: 'INFO',
    description: 'Người dùng nhấn nút thao tác trên giao diện sàn',
  },
];

const routineActivity = [
  'ANALYTICS_PAGE_VIEW', 'ANALYTICS_CTA_CLICK',
  'HTTP_POST_PublicProductsController_trackAnalytics',
];
const businessEvents = { action: { notIn: routineActivity } };

const businessLabels: Record<string,string> = {
  HTTP_POST_PublicProductsController_trackAnalytics: 'Tương tác sản phẩm',
  HTTP_POST_ChatController_getOrCreate: 'Mở cuộc trò chuyện',
  HTTP_POST_StoreCollaboratorsController_request: 'Gửi yêu cầu hợp tác cửa hàng',
  HTTP_PUT_CustomerController_syncCart: 'Đồng bộ giỏ hàng',
  ADMIN_COUPON_BLOCKED: 'Khóa mã ưu đãi', ADMIN_COUPON_UNBLOCKED: 'Mở khóa mã ưu đãi',
  COUPON_BLOCK_REQUESTED: 'Yêu cầu ngừng mã ưu đãi', COUPON_BLOCK_APPROVED: 'Duyệt ngừng mã ưu đãi',
  COUPON_BLOCK_REJECTED: 'Từ chối ngừng mã ưu đãi', ADMIN_APPROVE_PAYOUT: 'Xác nhận chi trả KOL',
  CUSTOMER_WITHDRAWAL_APPROVED: 'Xác nhận rút tiền khách hàng',
  SPONSORSHIP_REVIEWED: 'Xét duyệt quảng bá', SPONSORSHIP_CANCELLED: 'Hủy gói quảng bá',
  PRODUCT_APPROVED: 'Duyệt sản phẩm', PRODUCT_REJECTED: 'Từ chối sản phẩm',
};
const categoryLabels: Record<string,string> = {
  AUTH:'Tài khoản và đăng nhập', FINANCIAL:'Tài chính', PRODUCT:'Sản phẩm', STORE:'Cửa hàng',
  SAMPLE_CAMPAIGN:'Hàng mẫu và chiến dịch', AI_SECURITY:'Bảo mật và cảnh báo', SYSTEM:'Hệ thống', OTHER:'Khác',
};

// Project only business fields. The stored record remains intact for diagnostics.
function businessDetails(raw: unknown) {
  const safe = sanitizeAuditDetails(raw);
  const allowed = new Set([
    'productTitle','productName','sku','storeName','orderCode','displayCode','collaboratorName',
    'collaboratorEmail','targetUserName','targetEmail','identifier','deviceName','incidentCode',
    'amount','payoutAmount','finalAmount','commissionAmount','balance','floorPrice','oldFloorPrice',
    'newFloorPrice','price','status','previousStatus','newStatus','previousActive','isActive',
    'role','targetRole','decision','action','actorName','riskScore','timeframe','totalClicks',
    'totalOrders','reason','rejectionReason','note','event','outcome','code',
  ]);
  function project(value: unknown): Record<string,any> {
    const result: Record<string,any> = {};
    if (!value || typeof value !== 'object') return result;
    for (const [key,field] of Object.entries(value)) {
      if (['input','metadata','previousState','newState'].includes(key)) result[key] = project(field);
      else if (key === 'anomalies' && Array.isArray(field)) result[key] = field.filter(v=>typeof v === 'string');
      else if (allowed.has(key) && ['string','number','boolean'].includes(typeof field)) result[key] = field;
    }
    return result;
  }
  return project(safe);
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Shared by screen, pagination counts and export so no filter is silently lost. */
  private async buildAuditWhere(query: QueryAuditLogsDto | ExportAuditLogsDto): Promise<Prisma.AuditLogWhereInput> {
    const conditions: Prisma.AuditLogWhereInput[] = [];
    if ('reviewScope' in query && query.reviewScope) {
      conditions.push({ action: { in: query.reviewScope === 'coupons'
        ? ['COUPON_APPROVED', 'COUPON_APPROVED_BY_MANAGER', 'COUPON_REJECTED',
           'COUPON_BLOCK_APPROVED', 'COUPON_BLOCK_REJECTED', 'COUPON_POLICY_UPDATED',
           'COUPON_POLICY_REJECTED', 'ADMIN_COUPON_BLOCKED', 'ADMIN_COUPON_UNBLOCKED']
        : ['SPONSORSHIP_REVIEWED', 'SPONSORSHIP_CANCELLED'] } });
    }
    if (query.action) conditions.push({ action: query.action });
    if (query.userId) conditions.push({ userId: query.userId });
    if (query.role) conditions.push({ user: { role: query.role as any } });
    if (query.startDate || query.endDate) {
      const start = query.startDate ? new Date(query.startDate) : undefined;
      const end = query.endDate ? new Date(query.endDate) : undefined;
      if ((start && !Number.isFinite(start.getTime())) || (end && !Number.isFinite(end.getTime())) || (start && end && start > end)) throw new BadRequestException('Khoảng ngày kiểm toán không hợp lệ.');
      conditions.push({ createdAt: { gte: start, lte: end } });
    }
    if (query.category || query.severity) {
      const storedActions = await this.prisma.auditLog.findMany({ distinct: ['action'], select: { action: true } });
      const actions = [...new Set([...AUDIT_ACTIONS.map(item => item.code), ...storedActions.map(item => item.action)])].filter(action => {
        const meta = this.resolveActionMeta(action);
        return (!query.category || meta.category === query.category) && (!query.severity || meta.severity === query.severity);
      });
      conditions.push({ action: { in: actions } });
    }
    const keyword = query.keyword?.trim() || ('search' in query ? query.search?.trim() : '');
    if (keyword) {
      const contains = keyword;
      const search: Prisma.AuditLogWhereInput[] = [{ action: { contains, mode: 'insensitive' } }, { ipAddress: { contains, mode: 'insensitive' } }, { user: { fullName: { contains, mode: 'insensitive' } } }, { user: { email: { contains, mode: 'insensitive' } } }];
      if (/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(contains)) search.push({ id: contains }, { eventId: contains }, { userId: contains });
      const matching = [...AUDIT_ACTIONS.map(({code,nameVi}) => [code,nameVi]), ...Object.entries(businessLabels)]
        .filter(([,label]) => label.toLocaleLowerCase('vi').includes(keyword.toLocaleLowerCase('vi')))
        .map(([code]) => code);
      if (matching.length) search.push({action:{in:matching}});
      conditions.push({ OR: search });
    }
    if (!query.action) conditions.push(businessEvents);
    return { AND: conditions };
  }

  /**
   * Helper an toàn ghi nhận nhật ký kiểm toán (Fail-safe)
   */
  async recordAuditLog(
    userId: string | null,
    action: string,
    details: any = {},
    ipAddress?: string,
    eventId?: string,
  ): Promise<any> {
    try {
      return await this.prisma.auditLog.create({
        data: {
          userId: userId || null,
          action,
          details: details ? sanitizeAuditDetails(details) as Prisma.InputJsonValue : undefined,
          ipAddress: ipAddress || null,
          eventId: eventId || undefined,
        },
      });
    } catch (err: any) {
      this.logger.warn(
        `[FAIL-SAFE] Ghi AuditLog [${action}] thất bại: ${err.message}`,
      );
      return null;
    }
  }

  /**
   * Phân loại action code thành Category và Severity
   */
  resolveActionMeta(actionCode: string): {
    category: AuditCategory;
    severity: AuditSeverity;
    nameVi: string;
    description: string;
  } {
    const found = AUDIT_ACTIONS.find((a) => a.code === actionCode);
    if (found) {
      return {
        category: found.category,
        severity: found.severity,
        nameVi: found.nameVi,
        description: found.description,
      };
    }

    // Heuristics cho các action tùy biến
    const upper = actionCode.toUpperCase();
    if (
      upper.includes('FRAUD') ||
      upper.includes('CRITICAL') ||
      upper.includes('LOCK')
    ) {
      return {
        category: 'AI_SECURITY',
        severity: 'CRITICAL',
        nameVi: businessLabels[actionCode] || 'Hoạt động hệ thống',
        description: 'Sự kiện bảo mật & cảnh báo an ninh',
      };
    }
    if (
      upper.includes('PAYOUT') ||
      upper.includes('COMMISSION') ||
      upper.includes('WALLET')
    ) {
      return {
        category: 'FINANCIAL',
        severity: 'WARN',
        nameVi: businessLabels[actionCode] || 'Hoạt động hệ thống',
        description: 'Sự kiện biến động tài chính',
      };
    }
    if (
      upper.includes('AUTH') ||
      upper.includes('LOGIN') ||
      upper.includes('USER') ||
      upper.includes('KYC')
    ) {
      return {
        category: 'AUTH',
        severity: 'INFO',
        nameVi: businessLabels[actionCode] || 'Hoạt động hệ thống',
        description: 'Sự kiện xác thực người dùng',
      };
    }
    if (upper.includes('PRODUCT') || upper.includes('MEDIA')) {
      return {
        category: 'PRODUCT',
        severity: 'INFO',
        nameVi: businessLabels[actionCode] || 'Hoạt động hệ thống',
        description: 'Sự kiện quản lý sản phẩm / media',
      };
    }
    if (upper.includes('CAMPAIGN') || upper.includes('SAMPLE')) {
      return {
        category: 'SAMPLE_CAMPAIGN',
        severity: 'INFO',
        nameVi: businessLabels[actionCode] || 'Hoạt động hệ thống',
        description: 'Sự kiện chiến dịch & hàng mẫu',
      };
    }

    return {
      category: 'OTHER',
      severity: 'INFO',
      nameVi: businessLabels[actionCode] || 'Hoạt động hệ thống',
      description: 'Sự kiện hệ thống',
    };
  }

  /**
   * Truy vấn danh sách Audit Logs phân trang và có lọc đa tiêu chí
   */
  async getAuditLogs(query: QueryAuditLogsDto, currentUser?: any) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const skip = (page - 1) * limit;

    if (currentUser && !['SYSTEM_ADMIN', 'SYSTEM_MANAGER'].includes(currentUser.role)) throw new ForbiddenException('Chỉ quản trị được tra cứu nhật ký toàn sàn.');
    const where = await this.buildAuditWhere(query);

    const [total, rawLogs] = await Promise.all([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
              role: true,
              collaboratorProfile: {
                select: {
                  avatarUrl: true,
                },
              },
            },
          },
        },
      }),
    ]);

    const isPlacement = query.reviewScope === 'sponsorship';
    const reviewIds = query.reviewScope ? rawLogs.map(log => {
      const raw = log.details as { couponId?: unknown; placementId?: unknown } | null;
      const id = isPlacement ? raw?.placementId : raw?.couponId;
      return typeof id === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)
        ? id.toLowerCase() : '';
    }) : [];
    const ids = [...new Set(reviewIds.filter(Boolean))];
    const coupons = !isPlacement && ids.length ? await this.prisma.coupon.findMany({
      where: { id: { in: ids } }, select: { id: true, displayCode: true },
    }) : [];
    const codes = new Map(coupons.map(coupon => [coupon.id, coupon.displayCode]));

    const placements = isPlacement && ids.length ? await this.prisma.sponsoredPlacement.findMany({
      where: { id: { in: ids } }, select: { id: true, headline: true, store: { select: { name: true } } },
    }) : [];
    const campaigns = new Map(placements.map(item => [item.id, item]));

    const formattedLogs = rawLogs.map((log, index) => {
      const details = businessDetails(log.details);
      const campaign = campaigns.get(reviewIds[index]);
      if (campaign) {
        details.headline = campaign.headline;
        details.storeName = campaign.store.name;
      }
      const code = codes.get(reviewIds[index]);
      if (code && !details.displayCode && !details.code) details.displayCode = code;
      const meta = this.resolveActionMeta(log.action);
      return {
        id: log.id,
        eventId: log.eventId,
        action: log.action,
        actionNameVi: meta.nameVi,
        category: meta.category,
        severity: meta.severity,
        description: meta.description,
        ipAddress: null,
        details,
        createdAt: log.createdAt.toISOString(),
        actor: log.user
          ? {
              id: log.user.id,
              name: log.user.fullName || 'Người dùng',
              email: log.user.email,
              role: log.user.role,
              avatarUrl: log.user.collaboratorProfile?.avatarUrl || null,
            }
          : {
              id: 'SYSTEM',
              name: 'Hệ thống tự động',
              email: '',
              role: 'SYSTEM',
              avatarUrl: null,
            },
      };
    });

    return {
      success: true,
      data: {
        items: formattedLogs,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit) || 1,
        },
      },
    };
  }

  /**
   * Lấy chi tiết 1 bản ghi Audit Log theo ID
   */
  async getAuditLogById(id: string) {
    const log = await this.prisma.auditLog.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            role: true,
            collaboratorProfile: {
              select: {
                avatarUrl: true,
              },
            },
          },
        },
      },
    });

    if (!log) {
      throw new NotFoundException(
        `Không tìm thấy nhật ký kiểm toán mã [${id}]`,
      );
    }

    const meta = this.resolveActionMeta(log.action);

    return {
      success: true,
      data: {
        id: log.id,
        eventId: log.eventId,
        action: log.action,
        actionNameVi: meta.nameVi,
        category: meta.category,
        severity: meta.severity,
        description: meta.description,
        ipAddress: null,
        details: businessDetails(log.details),
        createdAt: log.createdAt.toISOString(),
        actor: log.user
          ? {
              id: log.user.id,
              name: log.user.fullName || 'Người dùng',
              email: log.user.email,
              role: log.user.role,
              avatarUrl: log.user.collaboratorProfile?.avatarUrl || null,
            }
          : {
              id: 'SYSTEM',
              name: 'Hệ thống tự động',
              email: '',
              role: 'SYSTEM',
              avatarUrl: null,
            },
      },
    };
  }

  /**
   * Thống kê tổng quan KPI và phân loại Audit Logs
   */
  async getAuditStats(
    timeframe: '24h' | '7d' | '30d' | 'all' = '30d',
  ): Promise<{
    success: boolean;
    data: AuditStatsResponse;
  }> {
    const now = new Date();
    const todayStart = vietnamDayStart(now);
    if (!['24h', '7d', '30d', 'all'].includes(timeframe)) throw new BadRequestException('Khoảng thời gian không hợp lệ.');

    let dateGte: Date | undefined;
    if (timeframe === '24h') {
      dateGte = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    } else if (timeframe === '7d') {
      dateGte = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    } else if (timeframe === '30d') {
      dateGte = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }

    const whereTime: Prisma.AuditLogWhereInput = {
      ...businessEvents, ...(dateGte ? { createdAt: { gte: dateGte } } : {}),
    };

    const [totalEvents, eventsToday, groups] = await Promise.all([
      this.prisma.auditLog.count({ where: whereTime }),
      this.prisma.auditLog.count({ where: { ...businessEvents, createdAt: { gte: todayStart } } }),
      this.prisma.auditLog.groupBy({ by: ['action', 'userId'], where: whereTime, _count: { _all: true } }),
    ]);
    const actorIds = [...new Set(groups.map(group => group.userId).filter((id): id is string => !!id))];
    const actors = actorIds.length ? await this.prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, fullName: true, email: true, role: true } }) : [];
    const actorById = new Map(actors.map(actor => [actor.id, actor]));
    const allLogs = groups.map(group => ({ action: group.action, user: group.userId ? actorById.get(group.userId) : undefined, count: group._count._all }));

    // Phân loại đếm
    let financialEventsCount = 0;
    let securityEventsCount = 0;
    let authEventsCount = 0;
    const catCounts: Record<string, number> = {
      AUTH: 0,
      FINANCIAL: 0,
      PRODUCT: 0,
      STORE: 0,
      SAMPLE_CAMPAIGN: 0,
      AI_SECURITY: 0,
      SYSTEM: 0,
      OTHER: 0,
    };
    const severityCounts = {
      info: 0,
      warn: 0,
      critical: 0,
    };

    const actorMap = new Map<
      string,
      {
        userId: string;
        userName: string;
        userEmail: string;
        role: string;
        count: number;
      }
    >();

    allLogs.forEach((log) => {
      const meta = this.resolveActionMeta(log.action);
      catCounts[meta.category] = (catCounts[meta.category] || 0) + log.count;

      if (meta.category === 'FINANCIAL') financialEventsCount += log.count;
      if (meta.category === 'AI_SECURITY') securityEventsCount += log.count;
      if (meta.category === 'AUTH') authEventsCount += log.count;

      if (meta.severity === 'INFO') severityCounts.info += log.count;
      if (meta.severity === 'WARN') severityCounts.warn += log.count;
      if (meta.severity === 'CRITICAL') severityCounts.critical += log.count;

      if (log.user) {
        const uId = log.user.id;
        const cur = actorMap.get(uId) || {
          userId: uId,
          userName: log.user.fullName || 'Người dùng',
          userEmail: log.user.email,
          role: log.user.role,
          count: 0,
        };
        cur.count += log.count;
        actorMap.set(uId, cur);
      }
    });

    const categoryNamesVi: Record<string, string> = {
      AUTH: 'Xác thực & Danh tính',
      FINANCIAL: 'Tài chính & Hoa hồng',
      PRODUCT: 'Sản phẩm & Media',
      STORE: 'Gian hàng D2C',
      SAMPLE_CAMPAIGN: 'Chiến dịch & Hàng mẫu',
      AI_SECURITY: 'An ninh & AI Gian lận',
      SYSTEM: 'Hệ thống chung',
      OTHER: 'Khác',
    };

    const categoryBreakdown = Object.entries(catCounts)
      .filter(([_, count]) => count > 0)
      .map(([cat, count]) => ({
        category: cat as AuditCategory,
        categoryNameVi: categoryNamesVi[cat] || cat,
        count,
        percentage:
          totalEvents > 0 ? Math.round((count / totalEvents) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);

    const topActors = Array.from(actorMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    return {
      success: true,
      data: {
        totalEvents,
        eventsToday,
        financialEventsCount,
        securityEventsCount,
        authEventsCount,
        topActors,
        categoryBreakdown,
        recentSeverityCounts: severityCounts,
      },
    };
  }

  /**
   * Danh sách action codes có sẵn trong hệ thống
   */
  getAvailableActions() {
    return {
      success: true,
      data: AUDIT_ACTIONS,
    };
  }

  /**
   * Xuất danh sách kiểm toán ra CSV
   */
  async exportAuditLogsCsv(query: ExportAuditLogsDto) {
    const where = await this.buildAuditWhere(query);

    const logs = await this.prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 2000,
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            role: true,
          },
        },
      },
    });

    const headers = ['STT','Thời gian Việt Nam','Hoạt động','Nhóm hoạt động','Mức độ',
      'Người thực hiện','Email','Kết quả','Cửa hàng','Sản phẩm','Mã sản phẩm','Đối tác KOL','Số tiền (đồng)','Ghi chú'];
    const rows = logs.map((log,index) => {
      const meta = this.resolveActionMeta(log.action);
      const d = businessDetails(log.details);
      const fields = {...d.input?.metadata, ...d.metadata, ...d.input, ...d};
      const result = d.outcome === 'SUCCESS' ? 'Thành công' : d.outcome === 'FAILED' ? 'Thất bại' : '';
      const level = { INFO:'Thông thường', WARN:'Cần lưu ý', CRITICAL:'Khẩn cấp' }[meta.severity];
      return [index + 1,log.createdAt.toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}),
        meta.nameVi,categoryLabels[meta.category],level,log.user?.fullName || 'Hệ thống tự động',
        log.user?.email,result,fields.storeName,fields.productTitle ?? fields.productName,fields.sku,
        fields.collaboratorName ?? fields.collaboratorEmail,fields.amount ?? fields.payoutAmount ?? fields.commissionAmount,
        fields.reason ?? fields.rejectionReason ?? fields.note].map(auditCsvCell).join(',');
    });
    const csvContent = '\uFEFF' + [headers.map(auditCsvCell).join(','), ...rows].join('\r\n');

    return {
      csvContent,
      filename: `scanms_audit_logs_${new Date().toISOString().slice(0, 10)}.csv`,
      totalRecords: logs.length,
    };
  }
}
