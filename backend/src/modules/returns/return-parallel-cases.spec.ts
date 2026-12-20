import { ConflictException } from '@nestjs/common';
import { ReturnService } from './return.service';

describe('aggregate order state during independent return lifecycles', () => {
  const lines = [{ id: 'a', quantity: 1 }, { id: 'b', quantity: 1 }];
  function fixture(requests: any[]) {
    const tx = { $queryRaw: jest.fn().mockResolvedValue([{ id: 'order-1' }]),
      order: { findUnique: jest.fn().mockResolvedValue({ orderItems: lines }), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      returnRequest: { findMany: jest.fn(async () => requests) } };
    const service = new ReturnService({} as never, {} as never);
    const sync = () => (service as any).syncOrderReturnStatus(tx, 'order-1', 'DELIVERED');
    return { tx, sync };
  }
  const row = (status: string, item: string) => ({ status, resolution: 'REFUND', items: [{ orderItemId: item, quantity: 1 }] });
  it('retains another open case after refund acknowledgement, then recognizes a fully refunded order', async () => {
    const cases = [row('COMPLETED', 'a'), row('REQUESTED', 'b')];
    const { tx, sync } = fixture(cases);
    await sync();
    expect(tx.order.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({ data: { status: 'RETURN_REQUESTED' } }));
    cases[1].status = 'DISPUTED';
    await sync();
    expect(tx.order.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({ data: { status: 'DISPUTED' } }));
    cases[1].status = 'COMPLETED';
    await sync();
    expect(tx.order.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({ data: { status: 'RETURNED' } }));
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(tx.returnRequest.findMany.mock.invocationCallOrder[0]);
  });
  it('does not let an expired-case appeal reserve units now assigned to another case', async () => {
    const { tx, sync } = fixture([row('DISPUTED', 'a'), row('REQUESTED', 'a')]);
    await expect(sync()).rejects.toBeInstanceOf(ConflictException);
    expect(tx.order.updateMany).not.toHaveBeenCalled();
  });
  it('expiry of one case does not close its sibling or extend the return window', async () => {
    const { tx, sync } = fixture([row('EXPIRED', 'a'), row('SHOP_APPROVED', 'b')]);
    await sync();
    expect(tx.order.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({ data: { status: 'RETURN_REQUESTED' } }));
  });
});
