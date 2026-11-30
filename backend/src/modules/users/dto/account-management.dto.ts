import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class AccountListQueryDto {
  @IsIn(['CUSTOMER', 'COLLABORATOR'])
  role: 'CUSTOMER' | 'COLLABORATOR';

  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  search?: string;

  @IsOptional()
  @IsIn(['ALL', 'ACTIVE', 'LOCKED'])
  status?: 'ALL' | 'ACTIVE' | 'LOCKED';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}

export class ChangeAccountStatusDto {
  @IsBoolean()
  isActive: boolean;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  reason: string;
}
