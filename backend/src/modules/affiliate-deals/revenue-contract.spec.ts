import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateShopDealOfferDto } from './dto/create-shop-deal-offer.dto';
import { CreateExclusiveDealDto } from './dto/create-exclusive-deal.dto';

describe('New Deal revenue KPI contract', () => {
  const fields = {
    collaboratorId: 'ccaa1895-81bf-4219-b9bc-965f69140d42',
    productId: 'f77225ff-a442-4525-8261-9be7dead20a3',
    proposedCommissionRate: 3, commitmentDays: 30,
    salesCommitment: 'Review products during the commitment period',
    videoReviewCommitment: true,
  };
  for (const dto of [CreateShopDealOfferDto, CreateExclusiveDealDto]) {
    it(`${dto.name} requires money instead of an order count`, async () => {
      const oldErrors = await validate(plainToInstance(dto as any, { ...fields, targetOrders: 50 }) as object);
      expect(oldErrors.some(error => error.property === 'targetRevenue')).toBe(true);
      const errors = await validate(plainToInstance(dto as any, { ...fields, targetRevenue: 50000000 }) as object);
      expect(errors).toHaveLength(0);
    });
  }
});
