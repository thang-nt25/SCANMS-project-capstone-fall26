import { costBreakdown, costFile, costSource } from './finance-cost-detail';

describe('finance cost details', () => {
  const items = [{ id: 'a', quantity: 2 }, { id: 'b', quantity: 1 }];
  const prices = [{ ...items[1], unitCost: '0' }, { ...items[0], unitCost: '60000.25' }];
  it('matches by line id and sums in decimal, including free items', () => {
    const result = costBreakdown(items, JSON.stringify(prices));
    expect(result.total.toFixed(2)).toEqual('120000.50');
    expect(result.lines[0].id).toBe('a');
  });
  it('rejects partial, duplicate, wrong quantity, negative and overflowing lines', () => {
    for (const lines of [[prices[0]], [prices[0], prices[0]], [prices[0], { ...prices[1], quantity: 1 }],
      [prices[0], { ...prices[1], unitCost: '-1' }], [prices[0], { ...prices[1], unitCost: '9999999999999' }]])
      expect(() => costBreakdown(items, JSON.stringify(lines))).toThrow();
  });
  it('uses one unit per sample and its variant', async () => {
    const tx = { sampleProductRequest: { findFirst: jest.fn().mockResolvedValue({ product: {}, productVariant: { name: '30 ml' } }) } };
    expect((await costSource(tx as any, 'shop', 'SAMPLE', 's')).items).toMatchObject([{ id: 's', quantity: 1, variant: { name: '30 ml' } }]);
    expect(tx.sampleProductRequest.findFirst.mock.calls[0][0].where.product.storeId).toBe('shop');
  });
  it('checks file signatures, MIME and size', () => {
    const file = { originalname: 'cost.pdf', buffer: Buffer.from('%PDF-1.7'), mimetype: 'application/pdf' } as Express.Multer.File;
    expect(costFile(file).fileName).toBe('cost.pdf');
    expect(() => costFile({ ...file, mimetype: 'image/jpeg' })).toThrow();
    expect(() => costFile({ ...file, buffer: Buffer.from('hello') })).toThrow();
    expect(() => costFile({ ...file, buffer: Buffer.concat([file.buffer, Buffer.alloc(5242880)]) })).toThrow();
  });
});
