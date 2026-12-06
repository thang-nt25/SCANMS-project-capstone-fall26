import { escrowProductIncome } from './escrow-product-income';
describe('Escrow per-product refund visibility', () => {
  const line = { id: 'refunded-product', quantity: 1 };
  const claim = { id: 'claim', status: 'COMPLETED', resolution: 'REFUND', refund: { status: 'SUCCEEDED' }, items: [{ orderItemId: line.id, quantity: 1 }] };
  it('identifies only the refunded product in a mixed order', () => {
    expect(escrowProductIncome(line, [claim])).toMatchObject({ incomeState: 'REFUNDED', refundedQuantity: 1, remainingQuantity: 0, returnId: 'claim' });
    expect(escrowProductIncome({ id: 'kept-product', quantity: 1 }, [claim])).toMatchObject({ incomeState: 'ELIGIBLE', refundedQuantity: 0, remainingQuantity: 1 });
  });
  it('keeps a failed or pending refund on hold rather than claiming the customer was paid', () => {
    expect(escrowProductIncome(line, [{ ...claim, refund: { status: 'FAILED' } }]).incomeState).toBe('HELD');
  });
  it('shows partial quantities without excluding the remaining products', () => {
    expect(escrowProductIncome({ ...line, quantity: 3 }, [claim])).toMatchObject({ incomeState: 'PARTIALLY_REFUNDED', refundedQuantity: 1, remainingQuantity: 2 });
  });
  it('preserves commission for a completed exchange and holds an open dispute', () => {
    const exchange = { ...claim, resolution: 'EXCHANGE', refund: null };
    expect(escrowProductIncome(line, [exchange]).incomeState).toBe('EXCHANGED');
    expect(escrowProductIncome(line, [{ ...exchange, dispute: { status: 'OPEN' } }]).incomeState).toBe('HELD');
  });
});
