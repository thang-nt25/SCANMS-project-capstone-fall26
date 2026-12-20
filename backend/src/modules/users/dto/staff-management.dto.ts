import { IsBoolean, IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { UserRole } from '@prisma/client';

export class ManageStaffDto {
  @IsIn([UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER])
  expectedRole: UserRole;

  @IsOptional() @IsIn([UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER])
  role?: UserRole;

  @IsOptional() @IsUUID()
  storeId?: string;

  @IsOptional() @IsUUID()
  successorId?: string;

  @IsOptional() @IsBoolean()
  isActive?: boolean;

  @IsString() @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @MinLength(10) @MaxLength(1000)
  reason: string;
}
