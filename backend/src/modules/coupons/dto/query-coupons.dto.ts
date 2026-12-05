import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsIn, IsOptional, IsString, IsUUID } from 'class-validator';
import { CouponStatus } from '@prisma/client';
import { Type } from 'class-transformer';

export class QueryCouponsDto {
  @IsOptional()
  @IsIn(['latest'])
  view?: 'latest';

  @IsOptional()
  @IsIn(['pending', 'handled'])
  queue?: 'pending' | 'handled';

  @ApiPropertyOptional({
    description: 'Từ khóa tìm kiếm theo mã coupon',
    example: 'THANG',
  })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({
    enum: CouponStatus,
    description: 'Lọc theo trạng thái coupon',
  })
  @IsOptional()
  @IsEnum(CouponStatus)
  status?: CouponStatus;

  @IsOptional()
  @IsIn(['true'])
  pendingPolicy?: 'true';

  @ApiPropertyOptional({
    description: 'Lọc theo gian hàng (Shop)',
  })
  @IsOptional()
  @IsUUID('all')
  storeId?: string;

  @ApiPropertyOptional({
    description: 'Lọc theo ID đối tác KOC/KOL',
  })
  @IsOptional()
  @IsUUID('all')
  collaboratorId?: string;

  @ApiPropertyOptional({
    description: 'Trang hiện tại (mặc định 1)',
    default: 1,
  })
  @IsOptional()
  @Type(() => Number)
  page?: number = 1;

  @ApiPropertyOptional({
    description: 'Số bản ghi trên trang (mặc định 20)',
    default: 20,
  })
  @IsOptional()
  @Type(() => Number)
  limit?: number = 20;
}
