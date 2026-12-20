import { PolicyInput } from './review-policy';
import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { KycService } from './kyc.service';
import { SubmitKycDto } from './dto/submit-kyc.dto';
import { ReviewKycDto } from './dto/review-kyc.dto';
import {
  ApplyKolUpgradeDto,
  ReviewUpgradeApplicationDto,
  ReviewShopApplicationDto,
} from './dto/apply-upgrade.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@prisma/client';

@ApiTags('KYC & Role Upgrade')
@ApiBearerAuth()
@Controller('kyc')
@UseGuards(JwtAuthGuard, RolesGuard)
export class KycController {
  constructor(private readonly kycService: KycService) {}

  @Get('policy')
  policy(@CurrentUser('id') id:string) { return this.kycService.applicantPolicy(id); }

  @Get('admin/policy')
  @Roles(UserRole.SYSTEM_ADMIN, UserRole.SYSTEM_MANAGER)
  history() { return this.kycService.policyHistory(); }

  @Post('admin/policy')
  @Roles(UserRole.SYSTEM_ADMIN)
  savePolicy(@CurrentUser('id') id:string,@Body() body:PolicyInput) {
    return this.kycService.savePolicy(id,body);
  }

  @Get('profile')
  @ApiOperation({ summary: 'Xem thông tin hồ sơ KYC của chính mình' })
  async getMyKyc(@CurrentUser('id') userId: string) {
    return this.kycService.getMyKyc(userId);
  }

  @Put('submit')
  @ApiOperation({
    summary: 'KOL nộp thông tin CCCD, Mã số thuế và Tài khoản ngân hàng',
  })
  async submitKyc(
    @CurrentUser('id') userId: string,
    @Body() dto: SubmitKycDto,
  ) {
    return this.kycService.submitKyc(userId, dto);
  }

  @Post('upgrade/kol')
  @ApiOperation({ summary: 'Khách Hàng nộp đơn đăng ký nâng cấp thành KOL' })
  async applyKolUpgrade(
    @CurrentUser('id') userId: string,
    @Body() dto: ApplyKolUpgradeDto,
  ) {
    return this.kycService.applyKolUpgrade(userId, dto);
  }

  @Get('upgrade/my-status')
  @ApiOperation({ summary: 'Khách Hàng xem trạng thái các đơn xin nâng cấp' })
  async getMyUpgradeStatus(@CurrentUser('id') userId: string) {
    return this.kycService.getMyUpgradeStatus(userId);
  }

  @Get('admin/pending')
  @Roles(UserRole.SYSTEM_ADMIN, UserRole.SYSTEM_MANAGER)
  @ApiOperation({ summary: 'Quản trị sàn xem danh sách hồ sơ KYC cần duyệt' })
  async getPendingKyc() {
    return this.kycService.getPendingKycList();
  }

  @Get('admin/applications')
  @Roles(UserRole.SYSTEM_ADMIN, UserRole.SYSTEM_MANAGER)
  @ApiOperation({
    summary: 'Admin xem toàn bộ hồ sơ xin nâng cấp (KOL và Gian Hàng)',
  })
  async getUpgradeApplications() {
    return this.kycService.getUpgradeApplications();
  }

  @Get('admin/review-history')
  @Roles(UserRole.SYSTEM_ADMIN, UserRole.SYSTEM_MANAGER)
  @ApiOperation({ summary: 'Xem lịch sử thẩm định hồ sơ đối tác' })
  async getKolReviewHistory() {
    return this.kycService.getKolReviewHistory();
  }

  @Get('admin/review-history/:id')
  @Roles(UserRole.SYSTEM_ADMIN, UserRole.SYSTEM_MANAGER)
  @ApiOperation({ summary: 'Xem hồ sơ và minh chứng liên kết với lượt thẩm định' })
  async getKolReviewDetail(@Param('id') id: string) {
    return this.kycService.getKolReviewDetail(id);
  }

  @Patch('admin/:id/review')
  @Roles(UserRole.SYSTEM_ADMIN, UserRole.SYSTEM_MANAGER)
  @ApiOperation({ summary: 'Admin duyệt hoặc từ chối hồ sơ KYC cũ' })
  async reviewKyc(
    @Param('id') profileId: string,
    @Body() dto: ReviewKycDto,
    @CurrentUser('id') reviewerId: string,
  ) {
    return this.kycService.reviewKyc(profileId, dto, reviewerId);
  }

  @Patch('admin/kol/:id/review')
  @Roles(UserRole.SYSTEM_ADMIN, UserRole.SYSTEM_MANAGER)
  @ApiOperation({ summary: 'Admin duyệt đơn nâng cấp KOL' })
  async reviewKolApplication(
    @CurrentUser('id') reviewerId: string,
    @Param('id') profileId: string,
    @Body() dto: ReviewUpgradeApplicationDto,
  ) {
    return this.kycService.reviewKolApplication(profileId, dto, reviewerId);
  }
}
