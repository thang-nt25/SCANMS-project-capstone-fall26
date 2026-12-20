import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength, IsArray, ArrayMaxSize, ValidateNested } from 'class-validator';

export class LabelReviewItemDto {
 @IsIn(['title','origin','ingredients','labelInfo','notificationNumber','shelfLife']) field:string;
 @IsIn(['CONFIRMED','NOT_APPLICABLE']) result:string;
 @IsString() @MaxLength(1000) note = '';
}

export class ModerateProductDto {
  @ApiProperty({ enum: ['APPROVED', 'REJECTED'] })
  @IsIn(['APPROVED', 'REJECTED'])
  status: 'APPROVED' | 'REJECTED';

  @IsOptional() @IsArray() @ArrayMaxSize(6) @ValidateNested({each:true}) @Type(()=>LabelReviewItemDto)
  verification?:LabelReviewItemDto[];

  @ApiPropertyOptional({ description: 'Bắt buộc khi từ chối sản phẩm' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}
