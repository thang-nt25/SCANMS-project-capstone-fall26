import { Type } from 'class-transformer';
import { IsInt, IsNumber, Max, Min } from 'class-validator';

export class UpdateStoreCommissionPolicyDto {
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(25)
  shopApprovalMaxRate: number;

  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(25)
  adminCeilingRate: number;

  @Type(() => Number) @IsInt() @Min(1)
  version: number;
}
