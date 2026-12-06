import { ProductReportsService } from '../product-reports.service';

describe('Product report search with pagination', () => {
  function setup() {
    const count = jest.fn().mockResolvedValue(31);
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new ProductReportsService({
      productReport: { count, findMany },
      $transaction: (queries: Promise<unknown>[]) => Promise.all(queries),
    } as any, {} as any, {} as any);
    return { service, count, findMany };
  }
  it('applies the same search and status to the count and paginated results', async () => {
    const { service, count, findMany } = setup();
    await service.list('PENDING', 2, undefined, 'product-id', '  Serum  ');
    const query = findMany.mock.calls[0][0];
    expect(query.where).toEqual(count.mock.calls[0][0].where);
    expect(query.where.status).toBe('PENDING');
    expect(query.where.productId).toBe('product-id');
    expect(query.where.OR).toContainEqual({ product: { title: { contains: 'Serum', mode: 'insensitive' } } });
    expect(query.where.OR).toContainEqual({ variantSku: { contains: 'Serum', mode: 'insensitive' } });
    expect(query.skip).toBeGreaterThan(0);
  });
  it('preserves a direct report lookup when search text is set', async () => {
    const { service, findMany } = setup();
    await service.list('ALL', 1, 'report-id', undefined, 'Serum');
    expect(findMany.mock.calls[0][0].where).toEqual({ id: 'report-id' });
  });
  it('accepts empty searches and rejects oversized searches', async () => {
    const { service, findMany } = setup();
    await service.list('ALL', 1, undefined, undefined, '   ');
    expect(findMany.mock.calls[0][0].where.OR).toBeUndefined();
    await expect(service.list('ALL', 1, undefined, undefined, 'x'.repeat(201))).rejects.toThrow('200');
  });
  it('groups completed decisions without including reports still awaiting Admin', async () => {
    const { service, findMany } = setup();
    await service.list('RESOLVED', 1);
    expect(findMany.mock.calls[0][0].where.status).toEqual({ in: ['DISMISSED', 'CORRECTION_REQUESTED', 'HIDDEN'] });
  });
});
