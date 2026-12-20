import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { escrowReportWhere } from './escrow-report-query';
import { FinanceReportService } from './finance-report.service';

describe('escrow report filters', () => {
  const base={OR:[{status:'PENDING' as const},{status:'APPROVED' as const,dealBonusStatus:'PENDING_KPI' as const}]};
  it('preserves the original held-funds scope with no filters',()=>{
    expect(escrowReportWhere(base,{})).toBe(base);
  });
  it('combines search with the held-funds scope, never replaces it',()=>{
    const result=escrowReportWhere(base,{search:'  Sora  ',storeId:'12345678-1234-1234-1234-123456789abc'});
    expect(result.AND?.[0]).toEqual(base);
    expect(result.AND).toContainEqual({order:{storeId:'12345678-1234-1234-1234-123456789abc'}});
    expect(JSON.stringify(result)).toContain('"contains":"Sora"');
  });
  it('uses a half-open Vietnam month, including December rollover',()=>{
    expect(escrowReportWhere(base,{yearMonth:'2026-12'}).AND).toContainEqual({order:{createdAt:{gte:new Date('2026-11-30T17:00:00Z'),lt:new Date('2026-12-31T17:00:00Z')}}});
  });
  it('separates the 14-day boundary from the pending KPI condition',()=>{
    const now=new Date('2026-12-11T00:00:00Z');
    expect(escrowReportWhere(base,{state:'waiting'},now).AND).toContainEqual({status:'PENDING',availableAt:{gt:now}});
    expect(escrowReportWhere(base,{state:'kpi'},now).AND).toContainEqual({availableAt:{lte:now},dealBonusStatus:'PENDING_KPI',dealBonusAmount:{gt:0}});
  });
  it.each([{yearMonth:'2026-13'},{yearMonth:'2026-12x'},{storeId:'invalid'},{search:'a'.repeat(201)},{state:'paid'}])('rejects invalid filters %j',filters=>{
    expect(()=>escrowReportWhere(base,filters)).toThrow(BadRequestException);
  });
  it('sums pending standard and Deal separately, including legacy base amounts',async()=>{
    const d=(value:number)=>new Prisma.Decimal(value);
    const aggregate=jest.fn().mockResolvedValueOnce({_sum:{commissionAmount:d(999)}})
      .mockResolvedValueOnce({_sum:{baseCommissionAmount:d(100)}}).mockResolvedValueOnce({_sum:{commissionAmount:d(20)}}).mockResolvedValueOnce({_sum:{dealBonusAmount:d(50)}});
    const count=jest.fn().mockResolvedValueOnce(0).mockResolvedValueOnce(3).mockResolvedValueOnce(2);
    const prisma={commission:{findMany:jest.fn().mockResolvedValue([]),count,aggregate},store:{findMany:jest.fn().mockResolvedValue([])},$transaction:jest.fn()
      .mockResolvedValueOnce([[],0,{_sum:{commissionAmount:d(999)}}])};
    const result=await new FinanceReportService(prisma as never).escrow(1,false,{includeSummary:true});
    expect(result.summary).toMatchObject({pendingStandardAmount:'120.00',pendingDealAmount:'50.00',waitingCount:3,reviewCount:2});
    const extraAggregates=aggregate.mock.calls.slice(1).map(call=>call[0]);
    expect(extraAggregates[0].where.AND[1]).toEqual({status:'PENDING',baseCommissionAmount:{not:null}});
    expect(extraAggregates[1].where.AND[1]).toEqual({status:'PENDING',baseCommissionAmount:null});
    expect(extraAggregates[2].where.AND[1].OR).toContainEqual({status:'PENDING',dealBonusStatus:'QUALIFIED'});
  });
  it('starts the summary before the row query finishes', async () => {
    let finishRows!: (value: unknown[]) => void;
    const prisma = {
      commission: { findMany: jest.fn().mockImplementation(() => new Promise(resolve => { finishRows = resolve; })), count: jest.fn().mockResolvedValue(0), aggregate: jest.fn().mockResolvedValue({_sum:{}}) },
      store: { findMany: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn()
        .mockImplementationOnce(() => new Promise(resolve => { finishRows = resolve; })),
    };
    const pending = new FinanceReportService(prisma as never).escrow(1, false, { includeSummary: true });
    expect(prisma.store.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.commission.aggregate).toHaveBeenCalledTimes(4);
    finishRows([]);
    expect((await pending).summary?.pendingStandardAmount).toBe('0.00');
  });
});
