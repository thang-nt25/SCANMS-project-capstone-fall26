import { BadRequestException } from '@nestjs/common';
import { ChatService } from '../chat.service';

describe('Chat unread scope', () => {
  function setup() {
    const count = jest.fn().mockResolvedValue(0);
    const service = Object.create(ChatService.prototype) as ChatService;
    Object.assign(service, { prisma: { chatMessage: { count } } });
    return { service, count };
  }
  it('limits customer care to unread incoming customer conversations', async () => {
    const { service, count } = setup();
    expect(await service.countUnread('manager', 'customer')).toBe(0);
    expect(count).toHaveBeenCalledWith({ where: {
      isRead: false, senderId: { not: 'manager' },
      conversation: { customerId: { not: null }, OR: expect.arrayContaining([{ collaboratorId: 'manager' }, { customerId: 'manager' }, expect.objectContaining({ store: expect.any(Object) })]) },
    } });
  });
  it('preserves the existing all-chat counter when no scope is supplied', async () => {
    const { service, count } = setup();
    await service.countUnread('user');
    expect(count.mock.calls[0][0].where.conversation).not.toHaveProperty('customerId');
    expect(count.mock.calls[0][0].where.senderId).toEqual({ not: 'user' });
  });
  it('rejects unsupported scopes before reading data', async () => {
    const { service, count } = setup();
    await expect(service.countUnread('user', 'promotion')).rejects.toBeInstanceOf(BadRequestException);
    expect(count).not.toHaveBeenCalled();
  });
});
