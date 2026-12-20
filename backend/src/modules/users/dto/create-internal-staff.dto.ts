import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsBoolean,
  IsIn,
  IsUUID,
  MinLength,
  IsString,
  MaxLength,
  Matches,
  ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';

export class CreateInternalStaffDto {
  @ApiProperty({
    description: 'Email nhân sự công ty',
    example: 'brand.sora@scanms.vn',
  })
  @IsEmail({}, { message: 'Email không hợp lệ' })
  @MaxLength(254, { message: 'Email tối đa 254 ký tự' })
  @IsNotEmpty({ message: 'Email không được để trống' })
  @Transform(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value)
  email: string;

  @ApiProperty({ description: 'Họ và tên nhân sự', example: 'Nguyễn Văn A' })
  @IsString()
  @IsNotEmpty({ message: 'Họ và tên không được để trống' })
  @MaxLength(150, { message: 'Họ và tên tối đa 150 ký tự' })
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  fullName: string;

  @ApiPropertyOptional({ description: 'Số điện thoại', example: '0901234567' })
  @IsOptional()
  @IsString()
  @MaxLength(20, { message: 'Số điện thoại tối đa 20 ký tự' })
  @Transform(({ value }) => typeof value === 'string' ? value.trim() || undefined : value)
  @Matches(/^\+?[0-9().\-\s]{8,20}$/, { message: 'Số điện thoại không hợp lệ' })
  phoneNumber?: string;

  @ApiProperty({ description: 'Mật khẩu khởi tạo', example: 'MatKhau123@' })
  @IsString()
  @MinLength(6, { message: 'Mật khẩu phải từ 6 ký tự trở lên' })
  @MaxLength(128, { message: 'Mật khẩu tối đa 128 ký tự' })
  @Matches(/\S/, { message: 'Mật khẩu không được chỉ chứa khoảng trắng' })
  password: string;

  @ApiProperty({
    description: 'Vai trò nội bộ (SHOP_MANAGER hoặc SYSTEM_MANAGER)',
    enum: [UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER],
    example: UserRole.SHOP_MANAGER,
  })
  @IsIn([UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER], {
    message: 'Vai trò nội bộ chỉ có thể là SHOP_MANAGER hoặc SYSTEM_MANAGER',
  })
  role: UserRole;

  @ApiPropertyOptional({
    description:
      'ID Cửa hàng trực thuộc phụ trách (áp dụng khi role là SHOP_MANAGER)',
    example: '4aa15e5b-8741-5190-b01f-102c902f4d69',
  })
  @ValidateIf((staff: CreateInternalStaffDto) =>
    staff.role === UserRole.SHOP_MANAGER || staff.storeId != null,
  )
  @IsUUID('all', { message: 'Vui lòng chọn cửa hàng phụ trách hợp lệ' })
  storeId?: string;
}

export class ToggleUserStatusDto {
  @IsOptional() @IsString() @MinLength(10) @MaxLength(1000)
  reason?: string;

  @IsOptional() @IsUUID()
  successorId?: string;

  @ApiPropertyOptional({
    description: 'Trạng thái kích hoạt tài khoản',
    example: true,
  })
  @IsOptional()
  @IsBoolean({ message: 'Trạng thái kích hoạt phải là kiểu đúng hoặc sai' })
  isActive?: boolean;
}
