import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';
import { CacheService } from '../../core/cache/cache.service';
import { CloudinaryService } from '../../core/cloudinary/cloudinary.service';
import { CreateConversationDto } from './dto/send-message.dto';
import {
  ChatAttachmentType,
  sanitizeChatAttachmentName,
  validateChatAttachment,
} from './chat-attachment.utils';
import { CouponStatus, Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { chatNotificationPreview } from './chat-notification';
import { buildExplorerWhere, ChatExplorerQuery } from './chat-explorer.query';
import { chatReplySelect, chatMessageSelect } from './chat-reply';
import { managedStoreWhere } from '../../common/policies/store-access.policy';
import { validateChatReaction, type ChatReactionSummary } from './chat-reactions';
import { assertChatNotBlocked } from '../../common/policies/cooperation.policy';

function isExclusiveDealMessage(messageText?: string): boolean {
  if (!messageText) return false;
  try {
    const type = JSON.parse(messageText)?.type;
    return (
      type === 'EXCLUSIVE_DEAL_PROPOSAL' || type === 'EXCLUSIVE_DEAL_DECISION'
    );
  } catch {
    return false;
  }
}

@Injectable()
export class ChatService {
  private repliesSchemaCache = { checkedAt: 0, enabled: false };
  private reactionsSchemaCache = { checkedAt: 0, enabled: false };

  async getCapabilities() {
    if (Date.now() - this.repliesSchemaCache.checkedAt > 30000) {
      let enabled = false;
      try {
        const rows = await this.prisma.$queryRaw<Array<{ enabled: boolean }>>`
          SELECT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = current_schema() AND table_name = 'chat_messages' AND column_name = 'reply_to_id'
          ) AS enabled`;
        enabled = rows[0]?.enabled === true;
      } catch { /* Existing messaging remains available while the migration is pending. */ }
      this.repliesSchemaCache = { checkedAt: Date.now(), enabled };
    }
    if (Date.now() - this.reactionsSchemaCache.checkedAt > 30000) {
      let enabled = false;
      try {
        const rows = await this.prisma.$queryRaw<Array<{ enabled: boolean }>>`
          SELECT EXISTS (SELECT 1 FROM information_schema.tables
            WHERE table_schema = current_schema() AND table_name = 'chat_message_reactions') AS enabled`;
        enabled = rows[0]?.enabled === true;
      } catch { /* Reactions are optional until their additive migration has been deployed. */ }
      this.reactionsSchemaCache = { checkedAt: Date.now(), enabled };
    }
    return { messageReplies: this.repliesSchemaCache.enabled, messageReactions: this.reactionsSchemaCache.enabled };
  }
  constructor(
    private prisma: PrismaService,
    private readonly cloudinary: CloudinaryService,
    @Optional() private readonly cacheService?: CacheService,
  ) {}

  async getSocketUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        role: true,
        isActive: true,
        isDeleted: true,
      },
    });
    if (!user || !user.isActive || user.isDeleted)
      throw new ForbiddenException('Tài khoản không hoạt động');
    return user;
  }

  // ---- Conversation ----

  // KOL/Shop tạo hoặc lấy conversation
  // - Shop gọi: truyền collaboratorId (storeId tự lấy từ userId)
  // - KOL gọi: truyền storeId (collaboratorId = userId)
  async getOrCreateConversation(dto: CreateConversationDto, userId: string) {
    let storeId = dto.storeId;
    let collaboratorId = dto.collaboratorId;
    let customerId = dto.customerId;
    let actingForShop = false;
    const actor = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });
    if (!actor) throw new ForbiddenException('Tài khoản không tồn tại');

    // Nếu shop gọi (có collaboratorId, không có storeId) → tự lấy storeId
    if (!storeId && (collaboratorId || customerId)) {
      const store = await this.prisma.store.findFirst({
        where: managedStoreWhere(userId),
        orderBy: { createdAt: 'asc' },
      });
      if (!store)
        throw new BadRequestException(
          'Tài khoản Shop này chưa có cửa hàng nào',
        );
      storeId = store.id;
    }

    if (storeId) {
      const targetStore = await this.prisma.store.findFirst({
        where: { id: storeId, isDeleted: false, isActive: true },
        select: { ownerId: true },
      });
      if (!targetStore) throw new NotFoundException('Không tìm thấy cửa hàng');

      // Người không phải chủ shop chỉ được tạo hội thoại với chính danh tính của mình.
      actingForShop =
        actor.role === 'SHOP_MANAGER' &&
        !!(await this.prisma.store.findFirst({
          where: { ...managedStoreWhere(userId), id: storeId },
          select: { id: true },
        }));
      if (!actingForShop) {
        if (
          (collaboratorId && collaboratorId !== userId) ||
          (customerId && customerId !== userId)
        ) {
          throw new ForbiddenException(
            'Không thể tạo hội thoại thay cho người dùng khác',
          );
        }
        if (actor.role === 'CUSTOMER') {
          customerId = userId;
          collaboratorId = undefined;
        } else if (actor.role === 'COLLABORATOR') {
          collaboratorId = userId;
          customerId = undefined;
        } else {
          throw new ForbiddenException(
            'Vai trò này không thể tạo hội thoại với Shop',
          );
        }
      }
    }

    if (
      !storeId ||
      (!collaboratorId && !customerId) ||
      (collaboratorId && customerId)
    ) {
      throw new BadRequestException(
        'Thông tin cửa hàng hoặc người nhận không hợp lệ',
      );
    }

    const UUID_REGEX =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (
      !UUID_REGEX.test(storeId) ||
      (collaboratorId ? !UUID_REGEX.test(collaboratorId) : false) ||
      (customerId ? !UUID_REGEX.test(customerId) : false)
    ) {
      throw new BadRequestException(
        'ID cửa hàng hoặc đối tác không đúng định dạng UUID',
      );
    }

    if (actingForShop) {
      const recipientId = customerId || collaboratorId!;
      const recipient = await this.prisma.user.findUnique({
        where: { id: recipientId },
        select: { role: true, isActive: true },
      });
      if (
        !recipient?.isActive ||
        recipient.role !== (customerId ? 'CUSTOMER' : 'COLLABORATOR')
      ) {
        throw new BadRequestException('Người nhận không hợp lệ');
      }
      if (customerId) {
        const customer = await this.prisma.user.findFirst({
          where: { id: customerId, ...this.shopCustomerWhere(storeId) },
          select: { id: true },
        });
        if (!customer) {
          throw new ForbiddenException('Chỉ được liên hệ khách đã mua hàng hoặc đã nhắn tin với gian hàng.');
        }
      }
    }

    const convInclude = {
      store: {
        select: {
          id: true,
          name: true,
          slug: true,
          logoUrl: true,
          owner: { select: { fullName: true, avatarUrl: true } },
        },
      },
      collaborator: {
        select: {
          id: true,
          fullName: true,
          role: true,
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
          collaboratorProfile: {
            select: {
              avatarUrl: true,
              bio: true,
              totalFollowers: true,
              tier: {
                select: {
                  id: true,
                  name: true,
                  extraBonusPercentage: true,
                  minRevenueThreshold: true,
                },
              },
            },
          },
        },
      },
      customer: { select: { id: true, fullName: true, role: true, avatarUrl: true } },
      chatMessages: {
        orderBy: { createdAt: 'desc' as const },
        take: 1,
        select: {
          id: true,
          messageText: true,
          mediaUrl: true,
          mediaType: true,
          mediaName: true,
          createdAt: true,
          senderId: true,
          isRead: true,
        },
      },
    };

    const existing = await this.prisma.conversation.findFirst({
      where: customerId ? { storeId, customerId } : { storeId, collaboratorId },
      include: convInclude,
    });
    if (existing) return existing;

    try {
      return await this.prisma.conversation.create({
        data: {
          storeId,
          collaboratorId: collaboratorId || null,
          customerId: customerId || null,
        },
        include: convInclude,
      });
    } catch (error: any) {
      if (error?.code === 'P2002') {
        const concurrent = await this.prisma.conversation.findFirst({
          where: customerId
            ? { storeId, customerId }
            : { storeId, collaboratorId },
          include: convInclude,
        });
        if (concurrent) return concurrent;
      }
      throw error;
    }
  }

  async getConversationsByUser(userId: string) {
    const cacheKey = `chat:conversations:${userId}`;
    const cached = await this.cacheService?.get<any[]>(cacheKey);
    if (cached) return cached;
    // Lấy danh sách hội thoại mà user tham gia (là shop owner hoặc collaborator)
    const requester = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });
    const isCustomer = requester?.role === 'CUSTOMER';
    const conversationWhere: Prisma.ConversationWhereInput = isCustomer
      ? {
          OR: [
            { customerId: userId },
            {
              collaboratorId: userId,
              collaborator: { is: { role: 'CUSTOMER' } },
            },
          ],
        }
      : {
          OR: [
            { collaboratorId: userId },
            { customerId: userId },
            { store: managedStoreWhere(userId) },
          ],
        };
    const conversations = await this.prisma.conversation.findMany({
      where: conversationWhere,
      include: {
        _count: {
          select: {
            chatMessages: {
              where: { isRead: false, senderId: { not: userId } },
            },
          },
        },
        store: {
          select: {
            id: true,
            name: true,
            slug: true,
            logoUrl: true,
            owner: { select: { fullName: true, avatarUrl: true } },
          },
        },
        collaborator: {
          select: {
            id: true,
            fullName: true,
            email: true,
            role: true,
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
            collaboratorProfile: {
              select: {
                avatarUrl: true,
                bio: true,
                totalFollowers: true,
                tier: {
                  select: {
                    id: true,
                    name: true,
                    extraBonusPercentage: true,
                    minRevenueThreshold: true,
                  },
                },
              },
            },
          },
        },
        customer: { select: { id: true, fullName: true, role: true, avatarUrl: true } },
        chatMessages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            messageText: true,
            mediaType: true,
            mediaName: true,
            createdAt: true,
            senderId: true,
            isRead: true,
          },
        },
      },
      orderBy: { lastMessageAt: 'desc' },
    });
    const messageCounts = conversations.length
      ? await this.prisma.chatMessage.groupBy({
          by: ['conversationId'],
          where: {
            conversationId: { in: conversations.map((item) => item.id) },
          },
          _count: { _all: true },
        })
      : [];
    const totals = new Map(
      messageCounts.map((item) => [item.conversationId, item._count._all]),
    );
    const conversationsWithTotals = conversations.map((conversation) => ({
      ...conversation,
      messageCount: totals.get(conversation.id) || 0,
    }));
    if (!isCustomer) {
      await this.cacheService?.set(cacheKey, conversationsWithTotals, 20);
      return conversationsWithTotals;
    }

    // Protect against legacy/malformed customer conversations that contain a
    // private deal card, including the conversation-list preview payload.
    const sanitized = conversationsWithTotals.map((conversation) => ({
      ...conversation,
      chatMessages: conversation.chatMessages.map((message) =>
        isExclusiveDealMessage(message.messageText)
          ? { ...message, messageText: 'Shop đã gửi tin nhắn.' }
          : message,
      ),
    }));
    await this.cacheService?.set(cacheKey, sanitized, 20);
    return sanitized;
  }

  async getConversationById(conversationId: string, userId: string) {
    const UUID_REGEX =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!conversationId || !UUID_REGEX.test(conversationId)) {
      throw new BadRequestException('Mã hội thoại không đúng định dạng UUID');
    }

    const conv = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        store: {
          select: {
            id: true,
            name: true,
            slug: true,
            logoUrl: true,
            ownerId: true,
            owner: { select: { fullName: true, avatarUrl: true } },
          },
        },
        collaborator: {
          select: {
            id: true,
            fullName: true,
            role: true,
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
            collaboratorProfile: {
              select: {
                avatarUrl: true,
                bio: true,
                totalFollowers: true,
                tier: {
                  select: {
                    id: true,
                    name: true,
                    extraBonusPercentage: true,
                    minRevenueThreshold: true,
                  },
                },
              },
            },
          },
        },
        customer: { select: { id: true, fullName: true, role: true, avatarUrl: true } },
      },
    });
    if (!conv) throw new NotFoundException('Không tìm thấy hội thoại');

    const requester = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, isActive: true, isDeleted: true },
    });
    if (
      !requester ||
      requester.isActive === false ||
      requester.isDeleted === true
    ) {
      throw new ForbiddenException('Tài khoản không hoạt động');
    }
    const managesStore =
      requester.role === 'SHOP_MANAGER' &&
      (conv.store.ownerId === userId ||
        !!(await this.prisma.store.findFirst({
          where: { ...managedStoreWhere(userId), id: conv.storeId },
          select: { id: true },
        })));
    const isParticipant =
      conv.collaboratorId === userId ||
      conv.customerId === userId ||
      managesStore;
    if (!isParticipant)
      throw new ForbiddenException('Bạn không có quyền truy cập hội thoại này');

    // A customer may chat with a Shop, but must never be able to enter a
    // Shop–KOL thread even if a stale or malformed participant link exists.
    if (
      requester?.role === 'CUSTOMER' &&
      conv.customerId !== userId &&
      (conv.collaboratorId !== userId || conv.collaborator?.role !== 'CUSTOMER')
    ) {
      throw new ForbiddenException(
        'Khách hàng không có quyền truy cập trao đổi nội bộ Shop–KOL.',
      );
    }

    return conv;
  }

  async normalizeShareCardMessage(storeId: string, messageText: string) {
    let card: any;
    try {
      card = JSON.parse(messageText);
    } catch {
      return messageText;
    }

    if (card?.type === 'PRODUCT_INQUIRY') {
      const productId =
        typeof card.productId === 'string' ? card.productId : '';
      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          productId,
        )
      ) {
        throw new BadRequestException('Sản phẩm được chia sẻ không hợp lệ.');
      }

      const product = await this.prisma.product.findFirst({
        where: {
          id: productId,
          storeId,
          isDeleted: false,
          isActive: true,
          moderationStatus: 'APPROVED',
          store: {
            isDeleted: false,
            isActive: true,
            owner: { isActive: true },
          },
        },
        select: {
          id: true,
          sku: true,
          title: true,
          imageUrl: true,
          price: true,
        },
      });
      if (!product) {
        throw new BadRequestException(
          'Sản phẩm không còn được bán tại gian hàng này.',
        );
      }

      return JSON.stringify({
        type: 'PRODUCT_INQUIRY',
        productId: product.id,
        productTitle: product.title,
        productImage: product.imageUrl || undefined,
        productPrice: Number(product.price),
        productSku: product.sku,
        message:
          typeof card.message === 'string'
            ? card.message.trim().slice(0, 500)
            : 'Khách đang quan tâm sản phẩm này.',
      });
    }

    if (card?.type === 'COUPON_VOUCHER') {
      const couponId = typeof card.couponId === 'string' ? card.couponId : '';
      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          couponId,
        )
      ) {
        throw new BadRequestException('Mã giảm giá được chia sẻ không hợp lệ.');
      }

      const now = new Date();
      const coupon = await this.prisma.coupon.findFirst({
        where: {
          id: couponId,
          storeId,
          benefitType: 'GOODS',
          fundingSource: 'SHOP_FUNDED',
          collaborator: { role: 'COLLABORATOR', isActive: true, isDeleted: false },
          status: CouponStatus.ACTIVE,
          deletedAt: null,
          store: {
            isDeleted: false,
            isActive: true,
            owner: { isActive: true, isDeleted: false },
          },
          AND: [
            { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
            { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
          ],
        },
        select: {
          id: true,
          displayCode: true,
          discountType: true,
          discountValue: true,
          benefitType: true,
          fundingSource: true,
          budgetTotal: true,
          budgetUsed: true,
          campaign: { select: { isActive: true, startDate: true, endDate: true } },
          minimumOrderAmount: true,
          maximumDiscountAmount: true,
          usageLimitTotal: true,
          usageCount: true,
          expiresAt: true,
          scopeType: true,
          couponProducts: {
            where: {
              product: {
                isDeleted: false,
                isActive: true,
                moderationStatus: 'APPROVED',
              },
            },
            select: { product: { select: { id: true, title: true } } },
          },
          couponCategories: { select: { categoryName: true } },
          store: { select: { name: true } },
        },
      });
      if (
        !coupon ||
        (coupon.usageLimitTotal !== null &&
          coupon.usageCount >= coupon.usageLimitTotal) ||
        (coupon.budgetTotal != null && Number(coupon.budgetUsed) >= Number(coupon.budgetTotal)) ||
        (coupon.scopeType === 'CAMPAIGN' && (!coupon.campaign?.isActive || coupon.campaign.startDate > now || coupon.campaign.endDate <= now))
      ) {
        throw new BadRequestException('Mã giảm giá đã hết hạn hoặc hết lượt.');
      }

      return JSON.stringify({
        type: 'COUPON_VOUCHER',
        couponId: coupon.id,
        couponCode: coupon.displayCode,
        discountType: coupon.discountType,
        discountValue: Number(coupon.discountValue),
        benefitType: coupon.benefitType,
        fundingSource: coupon.fundingSource,
        minimumOrderAmount: coupon.minimumOrderAmount
          ? Number(coupon.minimumOrderAmount)
          : null,
        maximumDiscountAmount: coupon.maximumDiscountAmount
          ? Number(coupon.maximumDiscountAmount)
          : null,
        remainingUses:
          coupon.usageLimitTotal === null
            ? null
            : coupon.usageLimitTotal - coupon.usageCount,
        expiresAt: coupon.expiresAt?.toISOString() || null,
        scopeType: coupon.scopeType,
        products: coupon.couponProducts.map((item) => item.product),
        categories: coupon.couponCategories.map((item) => item.categoryName),
        storeName: coupon.store.name,
      });
    }

    return messageText;
  }

  // ---- Messages ----

  async getMessages(
    conversationId: string,
    userId: string,
    take = 50,
    cursor?: string,
  ) {
    // Xác nhận user là thành viên
    const conversation = await this.getConversationById(conversationId, userId);
    const { messageReplies } = await this.getCapabilities();

    const messages = await this.prisma.chatMessage.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(take, 1), 100),
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
        id: true,
        conversationId: true,
        senderId: true,
        messageText: true,
        mediaUrl: true,
        mediaType: true,
        mediaName: true,
        ...(messageReplies ? { replyToId: true, replyTo: { select: chatReplySelect } } : {}),
        isRead: true,
        createdAt: true,
        sender: {
          select: {
            id: true,
            fullName: true,
            role: true,
            avatarUrl: true,
            collaboratorProfile: { select: { avatarUrl: true } },
          },
        },
      },
    });

    const orderedMessages = messages.reverse();
    const isCustomerConversation =
      (conversation.collaboratorId === userId &&
        conversation.collaborator?.role === 'CUSTOMER') ||
      conversation.customerId === userId;
    const visibleMessages = isCustomerConversation
      ? orderedMessages.filter(
          (message) => !isExclusiveDealMessage(message.messageText),
        )
      : orderedMessages;
    const reactions = await this.reactionSummaries(visibleMessages.map(message => message.id), userId);
    return visibleMessages.map(message => ({ ...message, reactions: reactions.filter(item => item.messageId === message.id) }));
  }

  private async reactionSummaries(messageIds: string[], userId: string): Promise<ChatReactionSummary[]> {
    if (!messageIds.length || !(await this.getCapabilities()).messageReactions) return [];
    return this.prisma.$queryRaw<ChatReactionSummary[]>(Prisma.sql`
      SELECT message_id::text AS "messageId", emoji, COUNT(*)::int AS count,
        BOOL_OR(user_id = ${userId}::uuid) AS mine
      FROM chat_message_reactions
      WHERE message_id IN (${Prisma.join(messageIds.map(id => Prisma.sql`${id}::uuid`))})
      GROUP BY message_id, emoji ORDER BY emoji`);
  }

  async setMessageReaction(conversationId: string, userId: string, messageId: string, emoji: unknown) {
    const validated = validateChatReaction(emoji);
    await this.getMessage(conversationId, userId, messageId);
    if (!(await this.getCapabilities()).messageReactions) throw new BadRequestException('Cảm xúc đang chờ cập nhật cơ sở dữ liệu.');
    // One reaction per actor/message. Retrying the same selection never adds a duplicate.
    await this.prisma.$executeRaw`
      INSERT INTO chat_message_reactions (message_id, user_id, emoji)
      VALUES (${messageId}::uuid, ${userId}::uuid, ${validated})
      ON CONFLICT (message_id, user_id) DO UPDATE SET emoji = EXCLUDED.emoji, updated_at = CURRENT_TIMESTAMP`;
    return this.reactionSummaries([messageId], userId);
  }

  async removeMessageReaction(conversationId: string, userId: string, messageId: string) {
    await this.getMessage(conversationId, userId, messageId);
    if (!(await this.getCapabilities()).messageReactions) throw new BadRequestException('Cảm xúc đang chờ cập nhật cơ sở dữ liệu.');
    // The actor always comes from authentication, never from request data.
    await this.prisma.$executeRaw`DELETE FROM chat_message_reactions WHERE message_id = ${messageId}::uuid AND user_id = ${userId}::uuid`;
    return this.reactionSummaries([messageId], userId);
  }

  async getMessage(conversationId: string, userId: string, messageId: string) {
    const conversation = await this.getConversationById(conversationId, userId);
    const message = await this.prisma.chatMessage.findFirst({
      where: { id: messageId, conversationId }, select: chatReplySelect,
    });
    if (!message) throw new NotFoundException('Tin nhắn gốc không còn tồn tại.');
    if ((conversation.customerId || conversation.collaborator?.role === 'CUSTOMER') && isExclusiveDealMessage(message.messageText)) {
      throw new ForbiddenException('Không thể truy cập trao đổi nội bộ trong hội thoại khách hàng.');
    }
    return message;
  }

  async exploreMessages(
    conversationId: string,
    userId: string,
    query: ChatExplorerQuery,
  ) {
    const conversation = await this.getConversationById(conversationId, userId);
    const { messageReplies } = await this.getCapabilities();
    const where = buildExplorerWhere(conversationId, userId, query);
    // A cursor from another conversation must never influence this query.
    if (query.cursor) {
      const anchor = await this.prisma.chatMessage.findFirst({
        where: { id: query.cursor, conversationId },
        select: { id: true, createdAt: true },
      });
      if (!anchor)
        throw new BadRequestException('Mốc tin nhắn không còn tồn tại');
      where.AND = [
        {
          OR: [
            { createdAt: { lt: anchor.createdAt } },
            { createdAt: anchor.createdAt, id: { lt: anchor.id } },
          ],
        },
      ];
    }
    const rows = await this.prisma.chatMessage.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 31,
      select: {
        id: true,
        conversationId: true,
        senderId: true,
        messageText: true,
        mediaUrl: true,
        mediaType: true,
        mediaName: true,
        createdAt: true,
        isRead: true,
        sender: { select: {
          id: true, fullName: true, role: true, avatarUrl: true,
          collaboratorProfile: { select: { avatarUrl: true } },
        } },
        ...(messageReplies ? { replyToId: true, replyTo: { select: chatReplySelect } } : {}),
      },
    });
    const page = rows.slice(0, 30);
    const customer =
      conversation.customerId === userId ||
      (conversation.collaboratorId === userId &&
        conversation.collaborator?.role === 'CUSTOMER');
    return {
      items: customer
        ? page.filter((row) => !isExclusiveDealMessage(row.messageText))
        : page,
      // Advance using scanned rows even if private cards were omitted.
      nextCursor: rows.length > 30 ? page[page.length - 1].id : null,
    };
  }

  async markRead(conversationId: string, userId: string) {
    await this.getConversationById(conversationId, userId);
    return this.prisma.$transaction(async (tx) => {
      // Snapshot IDs so a concurrently arriving message is not marked read unseen.
      const unread = await tx.chatMessage.findMany({
        where: { conversationId, isRead: false, senderId: { not: userId } },
        select: { id: true },
      });
      const ids = unread.map((message) => message.id);
      if (!ids.length) return { count: 0 };
      const result = await tx.chatMessage.updateMany({
        where: { id: { in: ids }, conversationId, senderId: { not: userId } },
        data: { isRead: true },
      });
      await tx.notification.updateMany({
        where: { id: { in: ids }, userId, type: 'CHAT_MESSAGE', isRead: false },
        data: { isRead: true },
      });
      return result;
    });
  }

  async normalizeProductInquiry(card: any, storeId: string) {
    if (
      !card?.productId ||
      typeof card.message !== 'string' ||
      !card.message.trim()
    ) {
      throw new BadRequestException('Sản phẩm hoặc nội dung chat không hợp lệ');
    }
    const product = await this.prisma.product.findFirst({
      where: {
        id: card.productId,
        storeId,
        isDeleted: false,
        isActive: true,
        moderationStatus: 'APPROVED',
      },
      select: { id: true, sku: true, title: true, imageUrl: true, price: true },
    });
    if (!product)
      throw new BadRequestException('Sản phẩm không thuộc Shop này');
    return JSON.stringify({
      type: 'PRODUCT_INQUIRY',
      productId: product.id,
      productSku: product.sku,
      productTitle: product.title,
      productImage: product.imageUrl,
      productPrice: Number(product.price),
      message: card.message.trim(),
    });
  }

  async saveMessage(
    conversationId: string,
    senderId: string,
    messageText: string,
    mediaUrl?: string,
    mediaType?: ChatAttachmentType,
    mediaName?: string,
    messageId?: string,
    replyToId?: string,
  ) {
    // Derive the recipient from the authorized conversation, never from the FE.
    if (isExclusiveDealMessage(messageText))
      throw new BadRequestException(
        'Thẻ VIP chỉ được tạo qua quy trình đề nghị và phê duyệt.',
      );
    const conversation = await this.getConversationById(
      conversationId,
      senderId,
    );
    if (conversation.collaboratorId) {
      await assertChatNotBlocked(
        this.prisma,
        conversation.storeId,
        conversation.collaboratorId,
      );
    }
    const { messageReplies } = await this.getCapabilities();
    if (replyToId && !messageReplies) throw new BadRequestException('Tính năng trả lời trích dẫn đang chờ cập nhật cơ sở dữ liệu.');
    // getConversationById already authorizes this actor. An assigned manager
    // sends on behalf of the shop; do not route their message back to its owner.
    const fromShop =
      senderId !== conversation.customerId &&
      senderId !== conversation.collaboratorId;
    const recipientId = fromShop
      ? conversation.customerId || conversation.collaboratorId
      : conversation.store.ownerId;
    if (!recipientId || recipientId === senderId) {
      throw new BadRequestException('Không xác định được người nhận tin nhắn');
    }
    if (messageId) {
      const existing = await this.prisma.chatMessage.findUnique({
        where: { id: messageId },
        select: { ...chatMessageSelect, ...(messageReplies ? { replyToId: true, replyTo: { select: chatReplySelect } } : {}) },
      });
      if (existing) {
        if (
          existing.senderId !== senderId ||
          existing.conversationId !== conversationId
        ) {
          throw new ForbiddenException('Mã tin nhắn không hợp lệ');
        }
        return existing;
      }
    }
    if (messageText.trimStart().startsWith('{')) {
      let card;
      try { card = JSON.parse(messageText); } catch { /* ordinary text */ }
      if (card?.type === 'ORDER_SHARE') {
        if (!fromShop || !conversation.customerId) throw new ForbiddenException('Chỉ cửa hàng được gửi đơn cho khách.');
        const ids: string[] = card.orderIds;
        if (!Array.isArray(ids) || !ids.length || ids.length > 5 || new Set(ids).size !== ids.length ||
            ids.some(id => typeof id !== 'string' || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) ||
            typeof card.message !== 'string') throw new BadRequestException('Thông tin đơn hàng không hợp lệ.');
        const rows = await this.prisma.order.findMany({
          where: { id: { in: ids }, storeId: conversation.storeId, customerId: conversation.customerId },
          select: {
            id: true, externalOrderSn: true, status: true, finalAmount: true, rawPayload: true,
            store: { select: { logoUrl: true, name: true } },
            returnRequests: { select: { status: true, refund: { select: { status: true } } } },
            _count: { select: { orderItems: true } },
            orderItems: { take: 1, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], select: {
              quantity: true, product: { select: { title: true, imageUrl: true } },
              variant: { select: { name: true, imageUrl: true } },
            } },
          },
        });
        const orders = ids.map(id => {
          const row = rows.find(item => item.id === id);
          if (!row) throw new ForbiddenException('Đơn hàng không thuộc hội thoại này.');
          const raw = (row.rawPayload || {}) as Record<string, unknown>;
          const item = row.orderItems[0];
          const refunded = raw.paymentStatus === 'REFUNDED' || row.returnRequests.some(r =>
            r.status === 'REFUNDED' || r.refund?.status === 'SUCCEEDED');
          return { id, code: row.externalOrderSn, status: refunded ? 'REFUNDED' : row.status,
            total: Number(row.finalAmount), tracking: String(raw.trackingNumber || raw.ghnOrderCode || ''),
            carrier: String(raw.shippingProvider || raw.carrier || (raw.ghnOrderCode ? 'GHN' : '')),
            title: item?.product.title || 'Đơn hàng', image: item?.variant?.imageUrl || item?.product.imageUrl,
            variant: item?.variant?.name, quantity: item?.quantity, extra: Math.max(0, row._count.orderItems - 1) };
        });
        messageText = JSON.stringify({ type: 'ORDER_SHARE', message: card.message, store: rows[0].store, orders });
      }
    }
    if (replyToId) {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(replyToId)) {
        throw new BadRequestException('Tin nhắn được trả lời không hợp lệ.');
      }
      const original = await this.prisma.chatMessage.findFirst({
        where: { id: replyToId, conversationId },
        select: { id: true, messageText: true },
      });
      if (!original) throw new BadRequestException('Tin nhắn gốc không còn tồn tại trong hội thoại này.');
      if ((conversation.customerId || conversation.collaborator?.role === 'CUSTOMER') && isExclusiveDealMessage(original.messageText)) {
        throw new ForbiddenException('Không thể trích dẫn trao đổi nội bộ vào hội thoại khách hàng.');
      }
    }
    const savedId = messageId || randomUUID();
    let message;
    try {
      [message] = await this.prisma.$transaction([
        this.prisma.chatMessage.create({
          data: {
            id: savedId,
            conversationId,
            senderId,
            messageText,
            mediaUrl,
            mediaType,
            mediaName,
            ...(replyToId ? { replyToId } : {}),
          },
          select: {
            id: true,
            conversationId: true,
            senderId: true,
            messageText: true,
            mediaUrl: true,
            mediaType: true,
            mediaName: true,
            ...(messageReplies ? { replyToId: true, replyTo: { select: chatReplySelect } } : {}),
            isRead: true,
            createdAt: true,
            sender: {
              select: {
                id: true,
                fullName: true,
                role: true,
                avatarUrl: true,
                collaboratorProfile: { select: { avatarUrl: true } },
              },
            },
          },
        }),
        this.prisma.conversation.update({
          where: { id: conversationId },
          data: { lastMessageAt: new Date() },
        }),
        // The shared UUID makes message retries idempotent for notifications too.
        // All three writes commit together, before the socket event is emitted.
        this.prisma.notification.create({
          data: {
            id: savedId,
            userId: recipientId,
            type: 'CHAT_MESSAGE',
            title: fromShop
              ? `${conversation.store.name}: Tin nhắn mới`.slice(0, 255)
              : 'Bạn có tin nhắn mới',
            message: chatNotificationPreview(messageText, mediaType),
            data: {
              conversationId,
              storeId: conversation.storeId,
              senderId,
              messageId: savedId,
              actionUrl: fromShop
                ? `/chat?conversationId=${conversationId}`
                : conversation.customerId
                  ? `/merchant/customer-messages?conversationId=${conversationId}`
                  : `/merchant/kol-hub?tab=messages&conversationId=${conversationId}`,
            },
          },
        }),
      ]);
      await this.cacheService?.delPrefix?.('chat:conversations:');
    } catch (error: any) {
      if (messageId && error?.code === 'P2002') {
        const existing = await this.prisma.chatMessage.findUnique({
          where: { id: messageId },
          select: { ...chatMessageSelect, ...(messageReplies ? { replyToId: true, replyTo: { select: chatReplySelect } } : {}) },
        });
        if (
          existing?.senderId === senderId &&
          existing.conversationId === conversationId
        )
          return existing;
      }
      throw error;
    }
    return message;
  }

  async uploadAttachment(
    conversationId: string,
    userId: string,
    file?: Express.Multer.File,
  ) {
    const conversation = await this.getConversationById(conversationId, userId);
    if (conversation.collaboratorId) {
      await assertChatNotBlocked(
        this.prisma,
        conversation.storeId,
        conversation.collaboratorId,
      );
    }
    const type = validateChatAttachment(file);
    const safeName = sanitizeChatAttachmentName(file!.originalname);
    const safeFile = { ...file!, originalname: safeName };
    const folder = `scanms/chat/${conversationId}`;
    const uploaded =
      type === 'IMAGE'
        ? await this.cloudinary.uploadImage(safeFile, folder)
        : type === 'VIDEO'
          ? await this.cloudinary.uploadVideo(safeFile, folder)
          : await this.cloudinary.uploadDocument(safeFile, folder);

    return {
      url: uploaded.secureUrl,
      type,
      fileName: safeName,
      size: uploaded.bytes,
      format: uploaded.format,
    };
  }

  async countUnread(userId: string, scope?: string) {
    if (scope && scope !== 'customer') throw new BadRequestException('Invalid chat unread scope.');
    return this.prisma.chatMessage.count({
      where: {
        isRead: false,
        senderId: { not: userId },
        conversation: {
          ...(scope === 'customer' ? { customerId: { not: null } } : {}),
          OR: [
            { collaboratorId: userId },
            { customerId: userId },
            { store: managedStoreWhere(userId) },
          ],
        },
      },
    });
  }

  private shopCustomerWhere(storeId: string): Prisma.UserWhereInput {
    return {
      role: 'CUSTOMER', isActive: true, isDeleted: false,
      OR: [
        { customerOrders: { some: { storeId } } },
        { customerConversations: { some: { storeId } } },
      ],
    };
  }

  async searchCustomers(ownerId: string, q?: string, filter?: string, page?: string) {
    const store = await this.prisma.store.findFirst({
      where: { ownerId, isDeleted: false }, select: { id: true },
    });
    if (!store) throw new ForbiddenException('Bạn chưa sở hữu gian hàng.');
    const keyword = (q || '').trim().slice(0, 200);
    const storeId = store.id;
    const where: Prisma.UserWhereInput = {
      ...this.shopCustomerWhere(storeId),
      ...(filter === 'orders' ? { customerOrders: { some: { storeId } } } : {}),
      ...(filter === 'contact' ? { customerConversations: { some: { storeId } } } : {}),
      ...(keyword ? { AND: [{ OR: [
        { fullName: { contains: keyword, mode: 'insensitive' } },
        { email: { contains: keyword, mode: 'insensitive' } },
        { phoneNumber: { contains: keyword, mode: 'insensitive' } },
        { customerOrders: { some: { storeId, externalOrderSn: { contains: keyword, mode: 'insensitive' } } } },
      ] }] } : {}),
    };
    const orderBy: Prisma.UserOrderByWithRelationInput[] = [{ fullName: 'asc' }, { id: 'asc' }];
    const identity = { id: true, fullName: true, avatarUrl: true } as const;
    if (page === undefined) {
      return this.prisma.user.findMany({ where, select: identity, orderBy, take: 50 });
    }
    const size = 10;
    const index = Math.min(1000000, Math.max(1, parseInt(page, 10) || 1));
    const [total, rows] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where, orderBy, skip: (index - 1) * size, take: size,
        select: {
          ...identity,
          _count: { select: { customerOrders: { where: { storeId } } } },
          customerOrders: { where: { storeId }, orderBy: { createdAt: 'desc' }, take: 1, select: { createdAt: true } },
          customerConversations: { where: { storeId }, take: 1, select: { id: true } },
        },
      }),
    ]);
    return {
      total, pages: Math.ceil(total / size),
      items: rows.map(({ _count, customerOrders, customerConversations, ...customer }) => ({
        ...customer, orderCount: _count.customerOrders, lastOrderAt: customerOrders[0]?.createdAt ?? null,
        hasConversation: customerConversations.length > 0,
      })),
    };
  }

  // ---- Shop tìm kiếm KOL/CTV để bắt đầu chat ----
  async searchCollaborators(q?: string) {
    const trimmed = (q || '').trim();
    const list = await this.prisma.user.findMany({
      where: {
        role: 'COLLABORATOR',
        isActive: true,
        isDeleted: false,
        ...(trimmed
          ? {
              OR: [
                { fullName: { contains: trimmed, mode: 'insensitive' } },
                { email: { contains: trimmed, mode: 'insensitive' } },
                { phoneNumber: { contains: trimmed, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        phoneNumber: true,
        avatarUrl: true,
        collaboratorProfile: {
          select: {
            avatarUrl: true,
            tier: true,
            kycStatus: true,
            totalFollowers: true,
            totalOrdersReferred: true,
            totalEarnedCommission: true,
            socialLinksJson: true,
          },
        },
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
    });

    const approvals = list.length ? await this.prisma.notification.findMany({
      where: { userId: { in: list.map((u) => u.id) }, type: 'KOL_APPROVED' },
      select: { userId: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
      distinct: ['userId'],
    }) : [];
    const firstApproval = new Map(approvals.map((approval) => [approval.userId, approval.createdAt]));
    return list.map((u) => {
      const { socialLinksJson, ...profile } = u.collaboratorProfile || {};
      const metadata = socialLinksJson as Record<string, unknown> | null;
      const verifiedAt = typeof metadata?.verifiedAt === 'string' ? new Date(metadata.verifiedAt) : null;
      const recordedAt = firstApproval.get(u.id);
      const dates = [recordedAt, verifiedAt].filter((date): date is Date => !!date && Number.isFinite(date.getTime()));
      const joinedAt = dates.length ? new Date(Math.min(...dates.map((date) => date.getTime()))) : null;
      return {
        ...u,
        collaboratorProfile: u.collaboratorProfile ? profile : null,
        avatarUrl: u.avatarUrl || u.collaboratorProfile?.avatarUrl || null,
        collaboratorJoinedAt: joinedAt?.toISOString() || null,
      };
    });
  }

  // ---- KOL tìm kiếm Shop để bắt đầu chat ----
  async searchStores(q?: string) {
    const trimmed = (q || '').trim();
    return this.prisma.store.findMany({
      where: {
        isDeleted: false,
        ...(trimmed
          ? {
              OR: [
                { name: { contains: trimmed, mode: 'insensitive' } },
                { description: { contains: trimmed, mode: 'insensitive' } },
                { slug: { contains: trimmed, mode: 'insensitive' } },
                {
                  owner: {
                    fullName: { contains: trimmed, mode: 'insensitive' },
                  },
                },
                {
                  owner: { email: { contains: trimmed, mode: 'insensitive' } },
                },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        name: true,
        logoUrl: true,
        owner: {
          select: { id: true, fullName: true, email: true, avatarUrl: true },
        },
      },
      take: 20,
    });
  }

  // A conversation is shared by both participants. Until per-user archive state
  // exists, these legacy endpoints must never remove the shared records.
  async deleteConversation(conversationId: string, userId: string) {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: { store: true },
    });
    if (!conversation) {
      throw new NotFoundException(
        'Cuộc trò chuyện không tồn tại hoặc đã được xóa.',
      );
    }

    const isStoreOwner = conversation.store.ownerId === userId;
    const isCollaborator = conversation.collaboratorId === userId;
    const isCustomer = conversation.customerId === userId;

    if (!isStoreOwner && !isCollaborator && !isCustomer) {
      throw new ForbiddenException(
        'Bạn không có quyền xóa cuộc trò chuyện này.',
      );
    }

    throw new ForbiddenException('Không thể xóa cuộc trò chuyện chung.');
  }

  // ---- Xóa sạch lịch sử tin nhắn trong cuộc trò chuyện ----
  async clearConversationMessages(conversationId: string, userId: string) {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: { store: true },
    });
    if (!conversation) {
      throw new NotFoundException('Cuộc trò chuyện không tồn tại.');
    }

    const isStoreOwner = conversation.store.ownerId === userId;
    const isCollaborator = conversation.collaboratorId === userId;
    const isCustomer = conversation.customerId === userId;

    if (!isStoreOwner && !isCollaborator && !isCustomer) {
      throw new ForbiddenException(
        'Bạn không có quyền xóa lịch sử tin nhắn của cuộc trò chuyện này.',
      );
    }

    throw new ForbiddenException('Không thể xóa lịch sử tin nhắn chung.');
  }
}
