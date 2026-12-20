import { BadRequestException } from '@nestjs/common';
import { OrderStatus } from '@prisma/client';
import { CustomerService } from './customer.service';

describe('Customer shopping rules', () => {
  it('does not let a shared recipient contact review another account order', async () => {
    const prisma = { productReview: { create: jest.fn() } };
    const service = serviceWith(prisma);
    jest.spyOn(service, 'getOrderDetails').mockResolvedValue({ customerId: 'other-buyer', status: OrderStatus.COMPLETED } as any);
    await expect(service.createVerifiedReview('buyer', 'order', { productId: 'product', rating: 5, comment: 'Sản phẩm dùng rất tốt' })).rejects.toMatchObject({ status: 403 });
    expect(prisma.productReview.create).not.toHaveBeenCalled();
  });
  it('publishes a valid completed-order review without Shop approval', async () => {
    const prisma = { productReview: { create: jest.fn().mockResolvedValue({ id: 'review' }) } };
    const service = serviceWith(prisma);
    jest.spyOn(service, 'getOrderDetails').mockResolvedValue({
      status: OrderStatus.COMPLETED, customerName: 'Buyer', returnRequest: null,
      orderItems: [{ productId: 'product' }], productReviews: [],
    } as any);
    await service.createVerifiedReview('buyer', 'order', { productId: 'product', rating: 4, comment: '  Sản phẩm dùng rất tốt  ' });
    expect(prisma.productReview.create).toHaveBeenCalledWith({ data: expect.objectContaining({ orderId: 'order', productId: 'product', rating: 4, comment: 'Sản phẩm dùng rất tốt', isApproved: true, status: 'APPROVED' }) });
  });
  it.each(['PENDING', 'SHIPPING', 'DELIVERED', 'CANCELLED', 'RETURNED'])('rejects reviews before successful completion: %s', async status => {
    const prisma = { productReview: { create: jest.fn() } };
    const service = serviceWith(prisma);
    jest.spyOn(service, 'getOrderDetails').mockResolvedValue({ status } as any);
    await expect(service.createVerifiedReview('buyer', 'order', { productId: 'product', rating: 5, comment: 'Sản phẩm dùng rất tốt' })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.productReview.create).not.toHaveBeenCalled();
  });
  it.each(['foreign-product', 'duplicate', 'return'])('blocks ineligible completed-order review: %s', async reason => {
    const prisma = { productReview: { create: jest.fn() } };
    const service = serviceWith(prisma);
    jest.spyOn(service, 'getOrderDetails').mockResolvedValue({ status: OrderStatus.COMPLETED,
      returnRequest: reason === 'return' ? {} : null, orderItems: [{ productId: 'product' }],
      productReviews: reason === 'duplicate' ? [{ productId: 'product' }] : [],
    } as any);
    await expect(service.createVerifiedReview('buyer', 'order', { productId: reason === 'foreign-product' ? 'other' : 'product', rating: 5, comment: 'Sản phẩm dùng rất tốt' })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.productReview.create).not.toHaveBeenCalled();
  });
  function serviceWith(prisma: object) {
    return Object.assign(Object.create(CustomerService.prototype), {
      prisma,
      cacheService: { delPrefix: jest.fn().mockResolvedValue(undefined) },
    }) as CustomerService;
  }

  it('uses the delivery date, not a later order update, for the 14-day window', async () => {
    const prisma = { $transaction: jest.fn() };
    const service = serviceWith(prisma);
    jest.spyOn(service, 'getOrderDetails').mockResolvedValue({
      status: OrderStatus.COMPLETED,
      deliveredAt: new Date(Date.now() - 15 * 86400000),
      completedAt: new Date(),
      updatedAt: new Date(),
      returnRequest: null,
      returnRequests: [],
      orderItems: [{ id: 'line-1', quantity: 1, unitPrice: '100000.00' }],
    } as any);
    await expect(
      service.createReturnRequest('customer-1', 'order-1', {
        reason: 'DAMAGED',
        imageUrls: ['https://example.com/image.jpg'],
        unboxingVideoUrl: 'https://example.com/video.mp4',
      } as any),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it.each(['deadline', 'missing', 'future', 'invalid'])('rejects new returns with an expired or unverified delivery timestamp: %s', async mode => {
    const now = Date.now();
    const prisma = { $transaction: jest.fn() };
    const service = serviceWith(prisma);
    jest.spyOn(service, 'getOrderDetails').mockResolvedValue({
      status: OrderStatus.COMPLETED, returnRequests: [], completedAt: new Date(now),
      deliveredAt: mode === 'missing' ? null : new Date(mode === 'deadline' ? now - 14 * 86400000 : mode === 'future' ? now + 86400000 : NaN),
    } as any);
    const clock = jest.spyOn(Date, 'now').mockReturnValue(now);
    try {
      await expect(service.createReturnRequest('buyer', 'order', {} as any)).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    } finally { clock.mockRestore(); }
  });

  it('stores the original status and customer identity when a return is requested', async () => {
    const tx = {
      order: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      returnRequest: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({ id: 'request-1' }),
      },
      returnEvent: { create: jest.fn() },
      notification: { create: jest.fn() },
    };
    const prisma = {
      $transaction: jest.fn((callback: (client: typeof tx) => unknown) =>
        callback(tx),
      ),
    };
    const service = serviceWith(prisma);
    jest.spyOn(service, 'getOrderDetails').mockResolvedValue({
      status: OrderStatus.COMPLETED,
      deliveredAt: new Date(Date.now() - 86400000),
      returnRequest: null,
      returnRequests: [],
      store: { ownerId: 'owner-1' },
      externalOrderSn: 'S-001',
      orderItems: [{ id: 'line-1', quantity: 2, unitPrice: '100000.00' }],
    } as any);
    await service.createReturnRequest('customer-1', 'order-1', {
      reason: 'DAMAGED',
      imageUrls: ['https://example.com/image.jpg'],
      unboxingVideoUrl: 'https://example.com/video.mp4',
    } as any);
    expect(tx.returnRequest.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        customerId: 'customer-1',
        originalOrderStatus: OrderStatus.COMPLETED,
        reason: 'DAMAGED',
        unboxingVideoUrl: 'https://example.com/video.mp4',
      }),
    });
    expect(tx.notification.create).toHaveBeenCalledWith({
      data: {
        userId: 'owner-1',
        title: 'Yêu cầu đổi trả mới',
        message: expect.stringContaining('S-001'),
        type: 'RETURN_REQUESTED',
        data: { orderId: 'order-1', returnRequestId: 'request-1' },
      },
    });
  });

  it('allows a later case for another item after the first case closes', async () => {
    const earlier = { status: 'COMPLETED', items: [{ orderItemId: 'line-1', quantity: 1 }] };
    const tx = {
      order: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      returnRequest: { findMany: jest.fn().mockResolvedValue([earlier]), create: jest.fn().mockResolvedValue({ id: 'request-2' }) },
      notification: { create: jest.fn() },
    };
    const service = serviceWith({ $transaction: jest.fn((callback: (client: typeof tx) => unknown) => callback(tx)) });
    jest.spyOn(service, 'getOrderDetails').mockResolvedValue({
      status: OrderStatus.COMPLETED, deliveredAt: new Date(Date.now() - 86400000),
      returnRequests: [earlier], store: { ownerId: 'owner-1' }, externalOrderSn: 'S-002',
      orderItems: [
        { id: 'line-1', quantity: 1, unitPrice: '100000.00' },
        { id: 'line-2', quantity: 1, unitPrice: '200000.00' },
      ],
    } as any);
    await service.createReturnRequest('customer-1', 'order-1', {
      reason: 'WRONG_ITEM', imageUrls: ['https://example.com/image.jpg'],
    } as any);
    expect(tx.returnRequest.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ items: { create: [expect.objectContaining({ orderItemId: 'line-2', quantity: 1 })] } }),
    });
    expect(tx.order.updateMany).toHaveBeenCalledTimes(1);
  });

  it.each(['REQUESTED', 'DISPUTED', 'SHOP_REJECTED', 'COMPLETED'])('allows a separate item while the other case is %s', async status => {
    const earlier = { status, originalOrderStatus: 'DELIVERED', items: [{ orderItemId: 'line-1', quantity: 1 }] };
    const tx = {
      order: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      returnRequest: { findMany: jest.fn().mockResolvedValue([earlier]), create: jest.fn().mockResolvedValue({ id: 'request-2' }) },
      notification: { create: jest.fn() },
    };
    const service = serviceWith({ $transaction: jest.fn((work: (client: typeof tx) => unknown) => work(tx)) });
    jest.spyOn(service, 'getOrderDetails').mockResolvedValue({ status: status === 'DISPUTED' ? 'DISPUTED' : 'RETURN_REQUESTED', deliveredAt: new Date(),
      returnRequests: [earlier], store: { ownerId: 'owner-1' }, externalOrderSn: 'S-MULTI',
      orderItems: [{ id: 'line-1', quantity: 1, unitPrice: '100000.00' }, { id: 'line-2', quantity: 1, unitPrice: '200000.00' }],
    } as any);
    await service.createReturnRequest('customer-1', 'order-1', { reason: 'WRONG_ITEM', imageUrls: ['https://example.com/image.jpg'], items: [{ orderItemId: 'line-2', quantity: 1 }] } as any);
    expect(tx.returnRequest.create).toHaveBeenCalledWith({ data: expect.objectContaining({ originalOrderStatus: 'DELIVERED', items: { create: [expect.objectContaining({ orderItemId: 'line-2', quantity: 1 })] } }) });
    if (status === 'DISPUTED') expect(tx.order.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({ data: { status: 'DISPUTED' } }));
  });

  it('rechecks item reservations under the order lock, including requests arriving after the page read', async () => {
    const tx = { order: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      returnRequest: { findMany: jest.fn().mockResolvedValue([{ status: 'REQUESTED', items: [{ orderItemId: 'line-1', quantity: 1 }] }]), create: jest.fn() } };
    const service = serviceWith({ $transaction: jest.fn((work: (client: typeof tx) => unknown) => work(tx)) });
    jest.spyOn(service, 'getOrderDetails').mockResolvedValue({ status: 'DELIVERED', deliveredAt: new Date(), returnRequests: [],
      orderItems: [{ id: 'line-1', quantity: 1, unitPrice: '100000.00' }] } as any);
    await expect(service.createReturnRequest('buyer', 'order', { reason: 'WRONG_ITEM', imageUrls: ['https://example.com/image.jpg'], items: [{ orderItemId: 'line-1', quantity: 1 }] } as any)).rejects.toThrow('Số lượng đổi trả vượt');
    expect(tx.returnRequest.create).not.toHaveBeenCalled();
    expect(tx.order.updateMany.mock.invocationCallOrder[0]).toBeLessThan(tx.returnRequest.findMany.mock.invocationCallOrder[0]);
  });

  it('reserves only the quantity in an active case, not the entire product line', async () => {
    const earlier = { status: 'REQUESTED', originalOrderStatus: 'DELIVERED', items: [{ orderItemId: 'line-1', quantity: 1 }] };
    const tx = { order: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      returnRequest: { findMany: jest.fn().mockResolvedValue([earlier]), create: jest.fn().mockResolvedValue({ id: 'request-2' }) }, notification: { create: jest.fn() } };
    const service = serviceWith({ $transaction: jest.fn((work: (client: typeof tx) => unknown) => work(tx)) });
    jest.spyOn(service, 'getOrderDetails').mockResolvedValue({ status: 'RETURN_REQUESTED', deliveredAt: new Date(), returnRequests: [earlier], store: { ownerId: 'owner' }, externalOrderSn: 'S-PARTIAL',
      orderItems: [{ id: 'line-1', quantity: 3, unitPrice: '100000.00' }] } as any);
    await service.createReturnRequest('buyer', 'order', { reason: 'WRONG_ITEM', imageUrls: ['https://example.com/image.jpg'] } as any);
    expect(tx.returnRequest.create).toHaveBeenCalledWith({ data: expect.objectContaining({ items: { create: [expect.objectContaining({ orderItemId: 'line-1', quantity: 2 })] } }) });
  });

  it('rejects a repeated quantity from a previous case', async () => {
    const earlier = { status: 'COMPLETED', items: [{ orderItemId: 'line-1', quantity: 1 }] };
    const tx = {
      order: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      returnRequest: { findMany: jest.fn().mockResolvedValue([earlier]), create: jest.fn() },
    };
    const service = serviceWith({ $transaction: jest.fn((callback: (client: typeof tx) => unknown) => callback(tx)) });
    jest.spyOn(service, 'getOrderDetails').mockResolvedValue({
      status: OrderStatus.COMPLETED, deliveredAt: new Date(Date.now() - 86400000), returnRequests: [earlier],
      orderItems: [{ id: 'line-1', quantity: 1, unitPrice: '100000.00' }],
    } as any);
    await expect(service.createReturnRequest('customer-1', 'order-1', {
      reason: 'WRONG_ITEM', imageUrls: ['https://example.com/image.jpg'], items: [{ orderItemId: 'line-1', quantity: 1 }],
    } as any)).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.returnRequest.create).not.toHaveBeenCalled();
  });

  it('does not consume an item when the earlier return expired before fulfillment', async () => {
    const earlier = { status: 'EXPIRED', items: [{ orderItemId: 'line-1', quantity: 1 }] };
    const tx = {
      order: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      returnRequest: { findMany: jest.fn().mockResolvedValue([earlier]), create: jest.fn().mockResolvedValue({ id: 'request-new' }) },
      notification: { create: jest.fn() },
    };
    const service = serviceWith({ $transaction: jest.fn((callback: (client: typeof tx) => unknown) => callback(tx)) });
    jest.spyOn(service, 'getOrderDetails').mockResolvedValue({
      status: OrderStatus.DELIVERED, deliveredAt: new Date(Date.now() - 86400000), returnRequests: [earlier],
      store: { ownerId: 'owner-1' }, externalOrderSn: 'S-003',
      orderItems: [{ id: 'line-1', quantity: 1, unitPrice: '100000.00' }],
    } as any);
    await service.createReturnRequest('customer-1', 'order-1', {
      reason: 'WRONG_ITEM', imageUrls: ['https://example.com/image.jpg'], items: [{ orderItemId: 'line-1', quantity: 1 }],
    } as any);
    expect(tx.returnRequest.create).toHaveBeenCalledTimes(1);
  });

  it('rejects a review unless the order is completed', async () => {
    const prisma = { productReview: { create: jest.fn() } };
    const service = serviceWith(prisma);
    jest
      .spyOn(service, 'getOrderDetails')
      .mockResolvedValue({ status: OrderStatus.DELIVERED } as any);
    await expect(
      service.createVerifiedReview('customer-1', 'order-1', {
        productId: 'product-1',
        rating: 5,
        comment: 'Sản phẩm tốt',
      } as any),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.productReview.create).not.toHaveBeenCalled();
  });

  it('notifies the customer when they confirm receipt and complete the order', async () => {
    const notificationCreate = jest.fn();
    const completedOrder = {
      id: 'order-1',
      externalOrderSn: 'DH-2026-ABC123',
      customerId: 'customer-1',
      status: OrderStatus.COMPLETED,
    };
    const tx = {
      order: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: jest.fn().mockResolvedValue({ ...completedOrder, storeId: "shop" }),
      },
      orderItem: { findMany: jest.fn().mockResolvedValue([{ productId: "p", quantity: 1 }]) },
      productUnitCost: { findMany: jest.fn().mockResolvedValue([]) },
      notification: { create: notificationCreate },
    };
    const service = serviceWith({
      $transaction: jest.fn((callback: (client: typeof tx) => unknown) => callback(tx)),
    });
    jest.spyOn(service, 'getOrderDetails').mockResolvedValue({
      id: 'order-1',
      externalOrderSn: 'DH-2026-ABC123',
      customerId: 'customer-1',
      status: OrderStatus.DELIVERED,
      returnRequest: null,
      returnRequests: [],
    } as any);

    await service.confirmReceipt('customer-1', 'order-1');

    expect(notificationCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'customer-1',
        type: 'ORDER_COMPLETED',
        data: expect.objectContaining({ actionUrl: '/customer/orders' }),
      }),
    });
  });

  it('replaces only the signed-in customer cart in PostgreSQL', async () => {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      customerCartItem: {
        deleteMany: jest.fn(),
        createMany: jest.fn(),
      },
    };
    const prisma = {
      product: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'product-1',
            isActive: true,
            moderationStatus: 'APPROVED',
            stockQuantity: 8,
            variants: [],
          },
        ]),
      },
      $transaction: jest.fn((callback: (client: typeof tx) => unknown) =>
        callback(tx),
      ),
    };
    const service = serviceWith(prisma);
    jest
      .spyOn(service, 'getCart')
      .mockResolvedValue({ items: [], syncedAt: new Date().toISOString() });
    await service.syncCart('customer-1', {
      items: [{ productId: 'product-1', quantity: 2 }],
    });
    const [query, userId] = tx.$queryRaw.mock.calls[0] as unknown as [
      TemplateStringsArray,
      string,
    ];
    expect(query.join('?')).toBe(
      'SELECT id FROM users WHERE id = ?::uuid FOR UPDATE',
    );
    expect(userId).toBe('customer-1');
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.customerCartItem.deleteMany.mock.invocationCallOrder[0],
    );
    expect(tx.customerCartItem.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'customer-1' },
    });
    expect(tx.customerCartItem.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          userId: 'customer-1',
          productId: 'product-1',
          quantity: 2,
        }),
      ],
    });
  });

  it('locks an empty basket before clearing it and does not insert any rows', async () => {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      customerCartItem: { deleteMany: jest.fn(), createMany: jest.fn() },
    };
    const service = serviceWith({
      product: { findMany: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn((callback: (client: typeof tx) => unknown) =>
        callback(tx),
      ),
    });
    jest
      .spyOn(service, 'getCart')
      .mockResolvedValue({ items: [], syncedAt: 'now' });
    await service.syncCart('customer-1', { items: [] });
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.customerCartItem.deleteMany.mock.invocationCallOrder[0],
    );
    expect(tx.customerCartItem.createMany).not.toHaveBeenCalled();
  });
});
