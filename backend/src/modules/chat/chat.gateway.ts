import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  Ack,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { UseGuards, OnModuleDestroy, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ChatService } from './chat.service';
import { checkProfanity } from './profanity-filter';
import { frontendCorsOrigin } from '../../common/cors-origin';
import {
  ChatAttachmentType,
  isCloudinaryChatAttachmentUrl,
  sanitizeChatAttachmentName,
} from './chat-attachment.utils';

// Map userId -> Set of socket IDs (hỗ trợ multi-tab)
const userSocketMap = new Map<string, Set<string>>();

@WebSocketGateway({
  cors: {
    origin: frontendCorsOrigin,
    credentials: true,
  },
  namespace: '/chat',
})
export class ChatGateway
  implements
    OnGatewayInit,
    OnGatewayConnection,
    OnGatewayDisconnect,
    OnModuleDestroy
{
  private readonly logger = new Logger(ChatGateway.name);
  @WebSocketServer()
  server: Server;

  constructor(
    private readonly chatService: ChatService,
    private readonly jwtService: JwtService,
  ) {}

  afterInit(server: Server) {
    console.log('✅ ChatGateway Socket.io initialized');
  }

  async onModuleDestroy() {
    if (this.server) {
      try {
        this.server.close();
      } catch {}
    }
  }

  async handleConnection(client: Socket) {
    try {
      const token =
        client.handshake.auth?.token ||
        client.handshake.headers?.authorization?.replace('Bearer ', '');

      if (!token) {
        client.emit('error', { message: 'Cần xác thực JWT' });
        client.disconnect();
        return;
      }

      const payload = this.jwtService.verify(token);
      const actor = await this.chatService.getSocketUser(payload.sub);
      client.data.userId = payload.sub;
      client.data.userFullName = actor.fullName;
      client.data.userRole = actor.role;

      // Đăng ký socket vào map
      if (!userSocketMap.has(payload.sub)) {
        userSocketMap.set(payload.sub, new Set());
      }
      userSocketMap.get(payload.sub)!.add(client.id);
      client.join(`user:${payload.sub}`);

      console.log(
        `🔗 User ${actor.fullName} (${payload.sub}) connected: ${client.id}`,
      );
      client.emit('connected', { userId: payload.sub, socketId: client.id });
    } catch (err) {
      client.emit('error', { message: 'Token không hợp lệ hoặc đã hết hạn' });
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket) {
    const userId = client.data.userId;
    if (userId && userSocketMap.has(userId)) {
      userSocketMap.get(userId)!.delete(client.id);
      if (userSocketMap.get(userId)!.size === 0) {
        userSocketMap.delete(userId);
      }
    }
    console.log(`🔌 Socket ${client.id} disconnected`);
  }

  // ---- Handlers ----

  @SubscribeMessage('join_conversation')
  async handleJoinConversation(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { conversationId: string },
  ) {
    const userId = client.data.userId;
    const UUID_REGEX =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!data?.conversationId || !UUID_REGEX.test(data.conversationId)) {
      client.emit('chat_warning', { message: 'Mã hội thoại không hợp lệ' });
      return;
    }
    try {
      await this.chatService.getConversationById(data.conversationId, userId);
      client.join(`conv:${data.conversationId}`);
      client.emit('joined_conversation', {
        conversationId: data.conversationId,
      });
    } catch (err: any) {
      client.emit('chat_warning', { message: err.message });
    }
  }

  @SubscribeMessage('leave_conversation')
  handleLeaveConversation(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { conversationId: string },
  ) {
    client.leave(`conv:${data.conversationId}`);
    client.emit('left_conversation', { conversationId: data.conversationId });
  }

  @SubscribeMessage('send_message')
  async handleSendMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    data: {
      conversationId: string;
      messageText?: string;
      mediaUrl?: string;
      mediaType?: ChatAttachmentType;
      mediaName?: string;
      messageId?: string;
      replyToId?: string;
    },
    @Ack()
    ack?: (result: { ok: boolean; error?: string; messageId?: string }) => void,
  ) {
    const userId = client.data.userId;
    if (
      !data ||
      (data.messageText !== undefined &&
        typeof data.messageText !== 'string') ||
      (typeof data.messageText === 'string' && data.messageText.length > 5000)
    ) {
      ack?.({
        ok: false,
        error: 'Tin nhắn phải là văn bản tối đa 5.000 ký tự.',
      });
      return;
    }
    let messageText = data.messageText?.trim() || '';
    if (!data?.conversationId || (!messageText && !data.mediaUrl)) {
      client.emit('error', {
        message: 'Thiếu conversationId hoặc nội dung tin nhắn',
      });
      ack?.({ ok: false, error: 'Thiếu nội dung tin nhắn' });
      return;
    }

    if (
      data.mediaUrl &&
      (!data.mediaType ||
        !data.mediaName ||
        !isCloudinaryChatAttachmentUrl(data.mediaUrl, data.mediaType))
    ) {
      client.emit('error', {
        message: 'Tệp đính kèm không hợp lệ hoặc chưa được tải lên hệ thống.',
      });
      ack?.({ ok: false, error: 'Tệp đính kèm không hợp lệ' });
      return;
    }

    if (!data.mediaUrl && (data.mediaType || data.mediaName)) {
      client.emit('error', { message: 'Thiếu đường dẫn tệp đính kèm.' });
      ack?.({ ok: false, error: 'Thiếu đường dẫn tệp đính kèm' });
      return;
    }

    if (
      data.messageId &&
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        data.messageId,
      )
    ) {
      client.emit('error', { message: 'Mã tin nhắn không hợp lệ' });
      ack?.({ ok: false, error: 'Mã tin nhắn không hợp lệ' });
      return;
    }

    if (data.replyToId !== undefined && (typeof data.replyToId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(data.replyToId))) {
      ack?.({ ok: false, error: 'Tin nhắn được trả lời không hợp lệ.' });
      return;
    }

    try {
      const conv = await this.chatService.getConversationById(
        data.conversationId,
        userId,
      );
      await client.join(`conv:${data.conversationId}`);

      let textToModerate = messageText;
      try {
        const card = JSON.parse(messageText);
        if (card?.type === 'ORDER_SHARE') {
          textToModerate = typeof card.message === 'string' ? card.message : '';
        } else if (card?.type === 'PRODUCT_INQUIRY') {
          messageText = await this.chatService.normalizeProductInquiry(
            card,
            conv.storeId,
          );
          textToModerate = card.message;
        } else {
          messageText = await this.chatService.normalizeShareCardMessage(
            conv.storeId,
            messageText,
          );
        }
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
      }

      const profanityCheck = textToModerate
        ? checkProfanity(textToModerate)
        : { isProfane: false };
      if (profanityCheck.isProfane) {
        throw new Error(
          profanityCheck.errorMessage ||
            'Tin nhắn bị chặn: Vui lòng không sử dụng từ ngữ thô tục, chửi thề hoặc vi phạm chuẩn mực văn minh.',
        );
      }

      // Lưu vào DB
      const message = await this.chatService.saveMessage(
        data.conversationId,
        userId,
        messageText,
        data.mediaUrl,
        data.mediaType,
        data.mediaName ? sanitizeChatAttachmentName(data.mediaName) : undefined,
        data.messageId,
        data.replyToId,
      );

      // Phát tới tất cả trong phòng conv:xxx và user
      const targetUser =
        conv.customerId || conv.collaboratorId || conv.store.ownerId;
      await this.broadcastNewMessage(data.conversationId, message, [
        conv.store.ownerId,
        targetUser,
      ]);

      ack?.({ ok: true, messageId: message.id });
      return { ok: true, messageId: message.id };
    } catch (err: any) {
      client.emit('error', { message: err.message });
      ack?.({ ok: false, error: err.message });
      return { ok: false, message: err.message };
    }
  }

  @SubscribeMessage('typing')
  async handleTyping(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { conversationId: string; isTyping: boolean },
  ) {
    if (!data?.conversationId || !client.data.userId) return;
    try {
      await this.chatService.getConversationById(
        data.conversationId,
        client.data.userId,
      );
    } catch {
      return;
    }
    client.to(`conv:${data.conversationId}`).emit('user_typing', {
      conversationId: data.conversationId,
      userId: client.data.userId,
      fullName: client.data.userFullName,
      isTyping: data.isTyping,
    });
  }

  // Utility: push notification tới user cụ thể (gọi từ service khác)
  emitToUser(userId: string, event: string, payload: any) {
    const sockets = userSocketMap.get(userId);
    if (sockets && this.server) {
      for (const socketId of sockets) {
        this.server.to(socketId).emit(event, payload);
      }
    }
  }

  // Utility: phát sự kiện tới tất cả client đang mở phòng chat conv:xxx
  broadcastToConversation(conversationId: string, event: string, payload: any) {
    if (this.server) {
      this.server.to(`conv:${conversationId}`).emit(event, payload);
    }
  }

  // Utility: phát tin nhắn mới đồng thời tới phòng chat và các cá nhân liên quan
  async broadcastNewMessage(
    conversationId: string,
    message: any,
    recipientUserId?: string | string[],
  ) {
    if (!this.server) return;
    try {
      let recipients = this.server.to(`conv:${conversationId}`);
      for (const id of Array.isArray(recipientUserId)
        ? recipientUserId
        : recipientUserId
          ? [recipientUserId]
          : [])
        recipients = recipients.to(`user:${id}`);
      const sockets = await recipients.fetchSockets();
      const verdicts = new Map<string, Promise<boolean>>();
      const allowed: string[] = [];
      await Promise.all(
        sockets.map(async (socket) => {
          const userId = socket.data.userId as string;
          if (!verdicts.has(userId))
            verdicts.set(
              userId,
              this.chatService
                .getConversationById(conversationId, userId)
                .then(() => true)
                .catch(() => false),
            );
          if (await verdicts.get(userId)) allowed.push(socket.id);
          else socket.leave(`conv:${conversationId}`);
        }),
      );
      // Membership can be revoked after join_conversation. Never emit private
      // cards to stale room members; union socket IDs also prevents duplicates.
      if (allowed.length) this.server.to(allowed).emit('new_message', message);
    } catch {
      // Persistence has committed. Clients recover missed events by reloading
      // authoritative state; never fall back to an unverified broadcast.
      this.logger.warn(
        'Chat event dispatch unavailable; clients can resynchronize.',
      );
    }
  }
}
