import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  IsOptional,
  IsArray,
  ArrayMaxSize,
} from 'class-validator';

export class CreateCouponDto {
  @ApiProperty({
    description: 'ID của Shop đã được phê duyệt hợp tác',
    example: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
  })
  @IsNotEmpty({ message: 'storeId không được để trống' })
  @IsUUID('all', { message: 'storeId phải là định dạng UUID hợp lệ' })
  storeId: string;

  @ApiProperty({
    description:
      'Mã giảm giá đề xuất (4-20 ký tự, chữ cái và số, không dấu, không khoảng trắng, không được toàn số)',
    example: 'THANGVIP10',
  })
  @IsNotEmpty({ message: 'Mã coupon không được để trống' })
  @IsString({ message: 'Mã coupon phải là chuỗi ký tự' })
  @MinLength(4, { message: 'Mã coupon phải có tối thiểu 4 ký tự' })
  @MaxLength(20, { message: 'Mã coupon không được vượt quá 20 ký tự' })
  @Matches(/^[A-Za-z0-9]+$/, {
    message: 'Mã coupon chỉ được chứa chữ cái Latin (A-Z, a-z) và chữ số (0-9)',
  })
  @Matches(/^(?![0-9]+$)/, {
    message: 'Mã coupon không được chỉ toàn số, phải có ít nhất một chữ cái',
  })
  code: string;

  @ApiPropertyOptional({
    description: 'ID chiến dịch nếu coupon gắn với chiến dịch cụ thể',
    example: 'b1eebc99-9c0b-4ef8-bb6d-6bb9bd380a22',
  })
  @IsOptional()
  @IsUUID('all', { message: 'campaignId phải là UUID hợp lệ' })
  campaignId?: string;

  @ApiPropertyOptional({ description: 'Hình thức giảm giá', example: 'PERCENTAGE' })
  @IsOptional()
  @IsString()
  discountType?: 'PERCENTAGE' | 'FIXED_AMOUNT';

  @ApiPropertyOptional({ description: 'Mức giảm mong muốn (% hoặc VNĐ)', example: 15 })
  @IsOptional()
  discountValue?: number;

  @ApiPropertyOptional({ description: 'Giá trị đơn tối thiểu (VNĐ)', example: 150000 })
  @IsOptional()
  minimumOrderAmount?: number;

  @ApiPropertyOptional({ description: 'Mức giảm tối đa (VNĐ)', example: 50000 })
  @IsOptional()
  maximumDiscountAmount?: number;

  @ApiPropertyOptional({ description: 'Thời điểm bắt đầu' })
  @IsOptional()
  startsAt?: string;

  @ApiPropertyOptional({ description: 'Thời điểm kết thúc' })
  @IsOptional()
  expiresAt?: string;

  @ApiPropertyOptional({ description: 'Phạm vi áp dụng cho các sản phẩm đã chọn', example: 'PRODUCTS' })
  @IsOptional()
  @IsString()
  scopeType?: string;

  @ApiPropertyOptional({ type: [String], description: 'Danh sách sản phẩm của Shop được áp dụng mã khi phạm vi là PRODUCTS' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true, message: 'ID sản phẩm không hợp lệ.' })
  productIds?: string[];

  @ApiPropertyOptional({ description: 'Cam kết / Ghi chú mục đích sử dụng' })
  @IsOptional()
  @IsString()
  note?: string;
}
