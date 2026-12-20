import { IsNumber, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class UpdatePricingEstimatePolicyDto {
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(20)
  voucherPercent!: number;

  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(99.99)
  commissionPercent!: number;

  @IsString() @MaxLength(50)
  expectedVersion!: string;

  @IsString() @MinLength(10) @MaxLength(1000)
  reason!: string;
}
