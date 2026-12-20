import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsNumber,
  IsEnum,
  IsIn,
  IsArray,
  IsBoolean,
  ArrayMaxSize,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SocialPlatform } from '@prisma/client';

export class SocialChannelItemDto {
  @ApiProperty({
    enum: SocialPlatform,
    example: SocialPlatform.TIKTOK,
    description: 'Nền tảng mạng xã hội',
  })
  @IsEnum(SocialPlatform, { message: 'Nền tảng mạng xã hội không hợp lệ' })
  @IsNotEmpty({ message: 'Vui lòng chọn nền tảng mạng xã hội' })
  platform: SocialPlatform;

  @ApiProperty({
    example: 'Thắng Review Điêu Luyện',
    description: 'Tên kênh hiển thị',
  })
  @IsString({ message: 'Tên kênh không được để trống' })
  @IsNotEmpty({ message: 'Tên kênh không được để trống' })
  channelName: string;

  @ApiProperty({
    example: 'https://tiktok.com/@thangreview',
    description: 'Đường dẫn liên kết kênh',
  })
  @IsString({ message: 'Link kênh không được để trống' })
  @IsNotEmpty({ message: 'Link kênh không được để trống' })
  channelUrl: string;

  @ApiProperty({
    example: 45000,
    description: 'Số lượng người theo dõi (Followers)',
  })
  @Type(() => Number)
  @IsNumber({}, { message: 'Số lượng người theo dõi phải là số' })
  followerCount: number;

  @ApiPropertyOptional({
    description:
      'Ảnh chụp màn hình trang quản trị studio chứng minh quyền sở hữu',
  })
  @IsOptional()
  @IsString()
  channelProofUrl?: string;

  @ApiPropertyOptional({
    example: true,
    description: 'Đánh dấu đây là kênh truyền thông chính',
  })
  @IsOptional()
  isPrimary?: boolean;
}

export class ApplyKolUpgradeDto {
  @IsOptional() @IsString() birthDate?: string;
  @ApiProperty({
    example: '001201012345',
    description: 'Số Căn cước công dân (12 số)',
  })
  @IsString({ message: 'Số CCCD/CMND không hợp lệ' })
  @IsNotEmpty({ message: 'Số CCCD/CMND không được để trống' })
  idCardNumber: string;

  @ApiPropertyOptional({
    example: '8012345678',
    description: 'Mã số thuế cá nhân',
  })
  @IsOptional()
  @IsString()
  taxCode?: string;

  @ApiPropertyOptional({ example: 'Vietcombank', description: 'Tên ngân hàng' })
  @IsOptional()
  @IsString()
  bankName?: string;

  @ApiPropertyOptional({
    example: '0123456789',
    description: 'Số tài khoản ngân hàng nhận hoa hồng (tùy chọn lúc đăng ký)',
  })
  @IsOptional()
  @IsString()
  bankAccountNumber?: string;

  @ApiPropertyOptional({
    example: 'NGUYEN THANH THANG',
    description: 'Tên chủ tài khoản (In hoa, tùy chọn lúc đăng ký)',
  })
  @IsOptional()
  @IsString()
  bankAccountName?: string;

  @ApiPropertyOptional({
    example: 'KOL chuyên review mỹ phẩm organic và thời trang',
    description: 'Giới thiệu bản thân',
  })
  @IsOptional()
  @IsString()
  bio?: string;

  @ApiProperty({ description: 'Ảnh CCCD mặt trước' })
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng tải lên ảnh CCCD mặt trước' })
  frontCardUrl: string;

  @ApiProperty({ description: 'Ảnh CCCD mặt sau' })
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng tải lên ảnh CCCD mặt sau' })
  backCardUrl: string;

  @ApiPropertyOptional({
    enum: SocialPlatform,
    example: SocialPlatform.TIKTOK,
    description: 'Nền tảng mạng xã hội chính (tương thích ngược)',
  })
  @IsOptional()
  platform?: SocialPlatform;

  @ApiPropertyOptional({
    example: 'Thắng Review Điêu Luyện',
    description: 'Tên kênh hiển thị (tương thích ngược)',
  })
  @IsOptional()
  @IsString()
  channelName?: string;

  @ApiPropertyOptional({
    example: 'https://tiktok.com/@thangreview',
    description: 'Đường dẫn liên kết kênh (tương thích ngược)',
  })
  @IsOptional()
  @IsString()
  channelUrl?: string;

  @ApiPropertyOptional({
    example: 45000,
    description: 'Số lượng người theo dõi (tương thích ngược)',
  })
  @IsOptional()
  @IsNumber()
  followerCount?: number;

  @ApiPropertyOptional({
    description:
      'Ảnh chụp màn hình trang quản trị kênh chứng minh sở hữu (tương thích ngược)',
  })
  @IsOptional()
  @IsString()
  channelProofUrl?: string;

  @ApiPropertyOptional({
    type: [SocialChannelItemDto],
    description:
      'Danh sách các kênh mạng xã hội của KOL (TikTok, YouTube, Facebook...)',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SocialChannelItemDto)
  channels?: SocialChannelItemDto[];

  @ApiPropertyOptional({
    example: ['Thời trang & May mặc', 'Mỹ phẩm & Chăm sóc da'],
    description: 'Danh mục ngành hàng thế mạnh của KOL',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  specialtyCategories?: string[];

  @ApiPropertyOptional({
    example: ['Review chuyên sâu', 'Unboxing'],
    description: 'Định hướng phong cách sáng tạo nội dung của KOL',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  contentStyles?: string[];
}

export class ApplyShopUpgradeDto {
  @ApiProperty({
    example: 'Sora Skin Official Store',
    description: 'Tên gian hàng / Thương hiệu',
  })
  @IsString({ message: 'Tên gian hàng không được để trống' })
  @IsNotEmpty({ message: 'Tên gian hàng không được để trống' })
  shopName: string;

  @ApiPropertyOptional({
    example: 'Mỹ phẩm sinh học và sản phẩm chăm sóc da chuẩn quốc tế',
    description: 'Mô tả gian hàng',
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({
    example:
      'Kho A3, Cụm Kho Vận Tân Bình, P. Tây Thạnh, Q. Tân Phú, TP. Hồ Chí Minh',
    description:
      'Địa chỉ kho xuất hàng thực tế (Bắt buộc theo Nghị định 85/2021/NĐ-CP)',
  })
  @IsString({ message: 'Địa chỉ kho hàng không được để trống' })
  @IsNotEmpty({
    message: 'Địa chỉ kho hàng là bắt buộc theo quy định thương mại điện tử',
  })
  warehouseAddress: string;

  @ApiProperty({
    example: 'ENTERPRISE',
    description: 'Loại hình kinh doanh: INDIVIDUAL, HOUSEHOLD, ENTERPRISE',
  })
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng chọn loại hình kinh doanh' })
  businessType: string;

  @ApiProperty({
    example: '0315891234',
    description: 'Mã số thuế doanh nghiệp / hộ kinh doanh / cá nhân',
  })
  @IsString({ message: 'Mã số thuế không được để trống' })
  @IsNotEmpty({ message: 'Mã số thuế là bắt buộc để phát hành hóa đơn' })
  taxCode: string;

  @ApiProperty({ description: 'Link ảnh/file Giấy phép đăng ký kinh doanh' })
  @IsString()
  @IsNotEmpty()
  businessLicenseUrl: string;

  @ApiPropertyOptional({
    description:
      'Link giấy ủy quyền phân phối thương hiệu chính hãng hoặc hóa đơn VAT đầu vào',
  })
  @IsOptional()
  @IsString()
  brandAuthorizationUrl?: string;

  @ApiProperty({
    example: '0988776655',
    description: 'Số hotline hỗ trợ kỹ thuật / xử lý đơn',
  })
  @IsString({ message: 'Số hotline không được để trống' })
  @IsNotEmpty({ message: 'Số hotline là bắt buộc' })
  contactPhone: string;

  @ApiProperty({
    example: 'contact@soraskin.vn',
    description: 'Email tiếp nhận đối soát thanh toán',
  })
  @IsString({ message: 'Email đối soát không được để trống' })
  @IsNotEmpty({ message: 'Email đối soát là bắt buộc' })
  contactEmail: string;

  @ApiProperty({
    example: 'Vietcombank',
    description: 'Tên ngân hàng nhận doanh thu bán hàng',
  })
  @IsString({ message: 'Tên ngân hàng không được để trống' })
  @IsNotEmpty({ message: 'Tên ngân hàng nhận doanh thu là bắt buộc' })
  bankName: string;

  @ApiProperty({
    example: '0123456789',
    description: 'Số tài khoản ngân hàng nhận doanh thu',
  })
  @IsString({ message: 'Số tài khoản không được để trống' })
  @IsNotEmpty({ message: 'Số tài khoản nhận doanh thu là bắt buộc' })
  bankAccountNumber: string;

  @ApiProperty({
    example: 'CONG TY TNHH SORA SKIN',
    description: 'Tên chủ tài khoản thụ hưởng (In hoa)',
  })
  @IsString({ message: 'Tên chủ tài khoản không được để trống' })
  @IsNotEmpty({ message: 'Tên chủ tài khoản là bắt buộc' })
  bankAccountName: string;

  @ApiProperty({
    example: '001201012345',
    description: 'Số CCCD của người đại diện',
  })
  @IsString()
  @IsNotEmpty()
  idCardNumber: string;

  @ApiProperty({ description: 'Ảnh CCCD mặt trước của người đại diện' })
  @IsString()
  @IsNotEmpty()
  frontCardUrl: string;

  @ApiProperty({ description: 'Ảnh CCCD mặt sau của người đại diện' })
  @IsString()
  @IsNotEmpty()
  backCardUrl: string;
}

export class ChannelRubricDto {
  @ApiPropertyOptional({ description: 'Tên kênh, avatar và follower khớp ảnh chụp Studio' })
  @IsOptional()
  @IsBoolean()
  ownerAndFollowerMatched?: boolean;

  @ApiPropertyOptional({ description: 'Lượt xem trung bình 10 bài gần nhất (tùy chọn)' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  avgViews?: number;

  @ApiPropertyOptional({ enum: ['HIGH', 'HEALTHY', 'LOW', 'UNKNOWN'] })
  @IsOptional()
  @IsIn(['HIGH', 'HEALTHY', 'LOW', 'UNKNOWN'])
  engagementTier?: 'HIGH' | 'HEALTHY' | 'LOW' | 'UNKNOWN';

  @ApiPropertyOptional({ description: 'Tăng trưởng tự nhiên, không dấu hiệu chỉnh sửa ảnh' })
  @IsOptional()
  @IsBoolean()
  growthClean?: boolean;

  @ApiPropertyOptional({ description: 'Ghi chú thẩm định kênh (tối đa 300 ký tự)' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class ReviewUpgradeApplicationDto {
  @ApiProperty({
    enum: ['VERIFIED', 'NEEDS_INFO', 'REJECTED'],
    example: 'VERIFIED',
  })
  @IsIn(['VERIFIED', 'NEEDS_INFO', 'REJECTED'])
  @IsNotEmpty()
  status: 'VERIFIED' | 'NEEDS_INFO' | 'REJECTED';

  @ApiPropertyOptional({
    example:
      'Vui lòng tải lại ảnh CCCD rõ nét hơn hoặc cập nhật đúng link kênh.',
  })
  @IsOptional()
  @IsString()
  note?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  requestedItems?: string[];

  @ApiPropertyOptional({
    type: ChannelRubricDto,
    description: 'Rubric thẩm định thủ công 4 tiêu chí cho kênh MXH khi duyệt eKYC',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => ChannelRubricDto)
  channelRubric?: ChannelRubricDto;
}

export class ReviewShopApplicationDto {
  @ApiProperty({
    enum: ['VERIFIED', 'NEEDS_INFO', 'REJECTED'],
    example: 'VERIFIED',
  })
  @IsIn(['VERIFIED', 'NEEDS_INFO', 'REJECTED'])
  @IsNotEmpty()
  status: 'VERIFIED' | 'NEEDS_INFO' | 'REJECTED';

  @ApiPropertyOptional({
    example: 'Vui lòng tải lại ảnh CCCD rõ nét, đủ bốn góc.',
  })
  @IsOptional()
  @IsString()
  note?: string;
}
