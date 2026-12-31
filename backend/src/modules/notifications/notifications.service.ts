import { managedStoreWhere } from '../../common/policies/store-access.policy';
import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../core/database/prisma.service';
import type { Notification, Prisma } from '@prisma/client';
import { CacheService, NOOP_CACHE_SERVICE } from '../../core/cache/cache.service';
import { kolDisplayTerminology } from './kol-display-terminology';

export type NotificationCategory = 'ALL' | 'ORDER' | 'PROMOTION' | 'SYSTEM';

export interface GetNotificationsQuery {
  category?: NotificationCategory;
  page?: number;
  limit?: number;
}

const ORDER_TYPE_PREFIXES = ['ORDER_', 'DISPUTE_', 'RETURN_', 'LIVE_ORDER_'];
const PROMOTION_TYPE_PREFIXES = [
  'PROMOTION_',
  'PROMO_',
  'VOUCHER_',
  'CAMPAIGN_',
  'LIVE_SESSION_',
];

function getCategoryFilter(category: Exclude<NotificationCategory, 'ALL'>) {
  const orderFilters = ORDER_TYPE_PREFIXES.map((prefix) => ({
    type: { startsWith: prefix },
  }));
  const promotionFilters = [
    ...PROMOTION_TYPE_PREFIXES.map((prefix) => ({
      type: { startsWith: prefix },
    })),
    { type: { contains: 'COUPON' } },
    { type: 'FLASH_SALE' },
  ];

  if (category === 'ORDER') return { OR: orderFilters };
  if (category === 'PROMOTION') return { OR: promotionFilters };
  return { NOT: [...orderFilters, ...promotionFilters] };
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cacheService: CacheService = NOOP_CACHE_SERVICE,
  ) {}

  private dataOf(item: Notification): Prisma.JsonObject {
    if (item.data && typeof item.data === 'object' && !Array.isArray(item.data)) {
      return item.data as Prisma.JsonObject;
    }
    if (typeof item.data === 'string') {
      try {
        const parsed: unknown = JSON.parse(item.data);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          ? (parsed as Prisma.JsonObject)
          : {};
      } catch {
        return {};
      }
    }
    return {};
  }

  // Only resolve references from this recipient's page, in batches per resource.
  private async withNotificationImages(userId: string, items: Notification[]) {
    const refs = items.map((item) => this.dataOf(item));
    const ids = (key: string, prefix: string) => [
      ...new Set(
        refs.flatMap((data, i) => {
          const id = data[key];
          return items[i].type.startsWith(prefix) &&
            typeof id === 'string' &&
            /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)
            ? [id]
            : [];
        }),
      ),
    ];
    const samples = ids('sampleRequestId', 'SAMPLE_');
    const chats = ids('messageId', 'CHAT_');
    const partnerships = ids('cooperationId', 'STORE_COOPERATION_');
    const coupons = ids('couponId', 'COUPON_');
    const products = ids('productId', 'PRODUCT_');
    const person = {
      id: true,
      fullName: true,
      avatarUrl: true,
      collaboratorProfile: { select: { avatarUrl: true } },
    } as const;
    const shop = { name: true, logoUrl: true, ownerId: true } as const;
    const pair = { id: true, collaborator: { select: person }, store: { select: shop } } as const;
    const images = new Map<string, Prisma.JsonObject>();
    const partner = (
      u: {
        id: string;
        fullName: string;
        avatarUrl: string | null;
        collaboratorProfile: { avatarUrl: string | null } | null;
      },
      store: { name: string; logoUrl: string | null; ownerId: string },
    ) =>
      u.id === userId || store.ownerId !== userId
        ? { actorName: store.name, actorImageUrl: store.logoUrl }
        : { actorName: u.fullName, actorImageUrl: u.avatarUrl || u.collaboratorProfile?.avatarUrl };
    const [orders, jobs] = await Promise.all([
      this.withOrderProductImages(userId, items),
      Promise.allSettled([
        samples.length &&
          this.prisma.sampleProductRequest
            .findMany({
              where: {
                id: { in: samples },
                OR: [{ collaboratorId: userId }, { product: { store: { ownerId: userId } } }],
              },
              select: {
                id: true,
                collaborator: { select: person },
                product: { select: { store: { select: shop } } },
              },
            })
            .then((rows) =>
              rows.forEach((r) =>
                images.set('sampleRequestId:' + r.id, partner(r.collaborator, r.product.store)),
              ),
            ),
        chats.length &&
          this.prisma.chatMessage
            .findMany({
              where: {
                id: { in: chats },
                conversation: {
                  OR: [
                    { customerId: userId },
                    { collaboratorId: userId },
                    { store: { ownerId: userId } },
                  ],
                },
              },
              select: {
                id: true,
                sender: { select: person },
                conversation: { select: { store: { select: shop } } },
              },
            })
            .then((rows) =>
              rows.forEach((r) =>
                images.set('messageId:' + r.id, partner(r.sender, r.conversation.store)),
              ),
            ),
        partnerships.length &&
          this.prisma.storeCollaborator
            .findMany({
              where: {
                id: { in: partnerships },
                OR: [{ collaboratorId: userId }, { store: { ownerId: userId } }],
              },
              select: pair,
            })
            .then((rows) =>
              rows.forEach((r) => images.set('cooperationId:' + r.id, partner(r.collaborator, r.store))),
            ),
        coupons.length &&
          this.prisma.coupon
            .findMany({ where: { id: { in: coupons } }, select: pair })
            .then((rows) =>
              rows.forEach((r) => images.set('couponId:' + r.id, partner(r.collaborator, r.store))),
            ),
        products.length &&
          this.prisma.product
            .findMany({
              where: { id: { in: products } },
              select: { id: true, title: true, imageUrl: true },
            })
            .then((rows) =>
              rows.forEach((r) =>
                images.set('productId:' + r.id, { productTitle: r.title, productImageUrl: r.imageUrl }),
              ),
            ),
      ]),
    ] as const);
    if (jobs.some((job) => job.status === 'rejected'))
      this.logger.warn('Some notification images were unavailable');
    return orders.map((item, i) => {
      const data = refs[i];
      const image = Object.keys(data)
        .map((key) => images.get(key + ':' + data[key]))
        .find(Boolean);
      return image ? { ...item, data: { ...data, ...image } } : item;
    });
  }

  private async withOrderProductImages(userId: string, items: Notification[]) {
    const orderCodeOf = (item: Notification): string | undefined => {
      const data = this.dataOf(item);
      if (typeof data.externalOrderSn === 'string' && data.externalOrderSn.trim()) {
        return data.externalOrderSn.trim();
      }
      // Older order notices stored the public code only in their text (data = null).
      if (!ORDER_TYPE_PREFIXES.some((prefix) => item.type.startsWith(prefix))) return undefined;
      return `${item.title} ${item.message}`
        .match(/\bDH-[A-Z0-9]+(?:-[A-Z0-9]+)*\b/i)?.[0]
        .toUpperCase();
    };
    const orderIds = [
      ...new Set(
        items
          .map((item) => this.dataOf(item).orderId)
          .filter(
            (id): id is string =>
              typeof id === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id),
          ),
      ),
    ];
    const orderCodes = [
      ...new Set(
        items
          .map(orderCodeOf)
          .filter((code): code is string => typeof code === 'string' && code.trim().length > 0),
      ),
    ];
    if (!orderIds.length && !orderCodes.length) return items;

    try {
      // Resolve old notices by public order code as well as newer notices by UUID.
      const orders = await this.prisma.order.findMany({
        where: {
          AND: [
            {
              OR: [
                ...(orderIds.length ? [{ id: { in: orderIds } }] : []),
                ...(orderCodes.length ? [{ externalOrderSn: { in: orderCodes } }] : []),
              ],
            },
            {
              OR: [
                { customerId: userId },
                { attributedCollaboratorId: userId },
                { store: { is: { ownerId: userId } } },
              ],
            },
          ],
        },
        select: {
          id: true,
          externalOrderSn: true,
          orderItems: {
            take: 1,
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            select: {
              product: { select: { title: true, imageUrl: true } },
              variant: { select: { imageUrl: true } },
            },
          },
        },
      });
      const images = new Map(
        orders.map((order) => {
          const item = order.orderItems[0];
          return [
            order.id,
            item
              ? {
                  productImageUrl: item.variant?.imageUrl || item.product.imageUrl,
                  productTitle: item.product.title,
                }
              : null,
          ] as const;
        }),
      );
      const ordersByCode = new Map(orders.map((order) => [order.externalOrderSn, order.id] as const));
      return items.map((item) => {
        const data = this.dataOf(item);
        const orderId =
          typeof data.orderId === 'string' && images.has(data.orderId)
            ? data.orderId
            : orderCodeOf(item)
              ? ordersByCode.get(orderCodeOf(item)!)
              : undefined;
        const product = orderId ? images.get(orderId) : null;
        return product?.productImageUrl ? { ...item, data: { ...data, ...product } } : item;
      });
    } catch (error) {
      this.logger.warn('Could not load product thumbnails for notifications: ' + String(error));
      return items;
    }
  }

  /**
   * Tự động dọn dẹp các thông báo phiên live đã kết thúc qua Cron Job định kỳ 10 phút
   * (Không chạy trong luồng đọc GET của người dùng)
   */
  @Cron(CronExpression.EVERY_10_MINUTES)
  async cleanupExpiredLiveBroadcasts() {
    try {
      const nowIso = new Date().toISOString();
      await this.prisma.notification.deleteMany({
        where: {
          OR: [
            {
              type: 'LIVE_SESSION_BROADCAST',
              data: {
                path: ['endsAt'],
                lte: nowIso,
              },
            },
            {
              type: 'LIVE_SESSION_ENDED',
            },
          ],
        },
      });
    } catch (e) {
      this.logger.debug('Cleanup expired live broadcast notifications error (non-fatal):', e);
    }
  }

  /**
   * Khởi tạo thông báo chào mừng thực tế cho người dùng mới đăng ký
   * (Chỉ gieo thông báo chào mừng & ưu đãi khách mới; KHÔNG gieo đơn ảo hay ví ảo)
   */
  private async ensureSeedNotifications(userId: string) {
    const totalCount = await this.prisma.notification.count({
      where: { userId },
    });
    if (totalCount === 0) {
      try {
        await this.prisma.notification.createMany({
          data: [
            {
              userId,
              title: 'Chào mừng bạn đến với Hệ thống SCANMS',
              message:
                'Khám phá các sản phẩm chính hãng từ các nhãn hàng trực thuộc hệ thống tiếp thị liên kết SCANMS!',
              type: 'WELCOME',
              data: { actionUrl: '/marketplace' },
              isRead: false,
            },
          ],
        });
      } catch (e) {
        this.logger.warn(`Không thể khởi tạo thông báo chào mừng: ${e}`);
      }
    }
  }

  /**
   * Lấy danh sách thông báo của người dùng kèm bộ lọc 3 danh mục (Đơn Hàng, Khuyến Mãi, SCANMS)
   */
  async getUserNotifications(userId: string, query?: GetNotificationsQuery) {
    await this.ensureSeedNotifications(userId);

    const page = Math.max(1, Number(query?.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(query?.limit) || 20));
    const skip = (page - 1) * limit;

    const whereClause: any = { userId };
    if (query?.category && query.category !== 'ALL') {
      Object.assign(whereClause, getCategoryFilter(query.category));
    }

    const [notifications, total, unreadCount, orderUnread, promotionUnread, systemUnread] =
      await Promise.all([
        this.prisma.notification.findMany({
          where: whereClause,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          skip,
          take: limit,
        }),
        this.prisma.notification.count({ where: whereClause }),
        this.prisma.notification.count({ where: { userId, isRead: false } }),
        this.prisma.notification.count({
          where: { userId, isRead: false, ...getCategoryFilter('ORDER') },
        }),
        this.prisma.notification.count({
          where: { userId, isRead: false, ...getCategoryFilter('PROMOTION') },
        }),
        this.prisma.notification.count({
          where: { userId, isRead: false, ...getCategoryFilter('SYSTEM') },
        }),
      ]);

    const items = (await this.withNotificationImages(userId, notifications)).map((item) => ({
      ...item,
      title: kolDisplayTerminology(item.title),
      message: kolDisplayTerminology(item.message),
    }));

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      unreadCount,
      categoryUnreadCounts: {
        ORDER: orderUnread,
        PROMOTION: promotionUnread,
        SYSTEM: systemUnread,
      },
    };
  }

  async getShopSidebar(userId: string, requestedStoreId?: string) {
    const store = await this.prisma.store.findFirst({
      where: { ...managedStoreWhere(userId), id: requestedStoreId || undefined },
      select: { id: true },
    });
    if (!store) return null;
    const storeId = store.id;
    const unread = { isRead: false, senderId: { not: userId } };
    const [orders, returns, stock, samples, deals, customers, partners, notices] = await Promise.all([
      this.prisma.order.count({ where: { storeId, status: 'PENDING' } }),
      this.prisma.returnRequest.count({ where: { order: { storeId }, status: 'REQUESTED' } }),
      this.prisma.product.count({ where: {
        storeId, isDeleted: false, isActive: true, moderationStatus: 'APPROVED', stockQuantity: { lte: 5 },
      } }),
      this.prisma.sampleProductRequest.count({ where: { product: { storeId }, status: 'PENDING' } }),
      this.prisma.exclusiveDealProposal.count({ where: { storeId, status: 'PENDING', initiatedById: null } }),
      this.prisma.chatMessage.count({ where: { ...unread, conversation: { storeId, customerId: { not: null } } } }),
      this.prisma.chatMessage.count({ where: { ...unread, conversation: { storeId, customerId: null, collaboratorId: { not: null } } } }),
      this.prisma.notification.findMany({
        where: { userId, isRead: false, type: { not: 'CHAT_MESSAGE' } },
        select: { type: true, data: true },
      }),
    ]);
    const alerts = { orders: 0, returns: 0, products: 0, partners: 0, promotions: 0, settings: 0 };
    for (const { type, data } of notices) {
      const meta = data as Prisma.JsonObject | null;
      if (meta?.storeId && meta.storeId !== storeId) continue;
      const path = String(meta?.actionUrl ?? '').split(/[?#]/)[0];
      if (path === '/merchant/promotions' || /^(COUPON_|MONTHLY_BONUS|COMMISSION_MILESTONE)/.test(type)) alerts.promotions++;
      else if (path === '/merchant/settings' || type === 'SPONSORSHIP_REVIEWED') alerts.settings++;
      else if (path === '/merchant/products' || /^(PRODUCT_|PRICE_PROMOTION_|STOCK_)/.test(type)) alerts.products++;
      else if (path === '/merchant/kol-hub' || /^(SAMPLE_|EXCLUSIVE_DEAL_|KOL_)/.test(type)) alerts.partners++;
      else if (meta?.returnId || /^(RETURN_|DISPUTE_|ORDER_RETURN)/.test(type)) alerts.returns++;
      else if (/^(ORDER_|LIVE_ORDER_)/.test(type)) alerts.orders++;
    }
    return { orders, returns, stock, samples, deals, customers, partners, alerts };
  }

  /**
   * Đếm nhanh số lượng thông báo chưa đọc (phục vụ hiển thị badge chuông báo)
   */
  async getUnreadCount(userId: string) {
    const cacheKey = `notif:unread:${userId}`;
    const cached = await this.cacheService.get<any>(cacheKey);
    if (cached) return cached;

    const [unreadCount, orderUnread, promotionUnread, systemUnread] = await Promise.all([
      this.prisma.notification.count({ where: { userId, isRead: false } }),
      this.prisma.notification.count({
        where: { userId, isRead: false, ...getCategoryFilter('ORDER') },
      }),
      this.prisma.notification.count({
        where: { userId, isRead: false, ...getCategoryFilter('PROMOTION') },
      }),
      this.prisma.notification.count({
        where: { userId, isRead: false, ...getCategoryFilter('SYSTEM') },
      }),
    ]);

    const result = {
      unreadCount,
      categoryUnreadCounts: {
        ORDER: orderUnread,
        PROMOTION: promotionUnread,
        SYSTEM: systemUnread,
      },
    };
    await this.cacheService.set(cacheKey, result, 15); // 15s TTL
    return result;
  }

  /**
   * Đánh dấu 1 thông báo đã đọc
   */
  async markAsRead(userId: string, notificationId: string) {
    await this.prisma.notification.updateMany({
      where: { id: notificationId, userId },
      data: { isRead: true },
    });
    await this.cacheService.del(`notif:unread:${userId}`);
    return { success: true };
  }

  /**
   * Đánh dấu toàn bộ thông báo đã đọc
   */
  async markAllAsRead(userId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
    await this.cacheService.del(`notif:unread:${userId}`);
    return { success: true, updatedCount: result.count };
  }

  /**
   * Tạo thông báo mới cho người dùng
   */
  async createNotification(data: {
    userId: string;
    title: string;
    message: string;
    type: string;
    data?: any;
  }) {
    try {
      const created = await this.prisma.notification.create({
        data: {
          userId: data.userId,
          title: data.title,
          message: data.message,
          type: data.type,
          data: data.data || null,
        },
      });
      await this.cacheService.del(`notif:unread:${data.userId}`);
      return created;
    } catch (err) {
      this.logger.warn(`Không thể tạo notification: ${err}`);
      return null;
    }
  }
}
