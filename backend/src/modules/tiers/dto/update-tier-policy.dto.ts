import { Type } from 'class-transformer';
import { IsInt, IsNumber, Max, Min } from 'class-validator';

export class UpdateTierPolicyDto {
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0)
  minRevenueThreshold: number;

  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) @Max(2)
  commissionMultiplier: number;

  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(1)
  maintenanceRatio: number;

  @Type(() => Number) @IsInt() @Min(1)
  version: number;
}
