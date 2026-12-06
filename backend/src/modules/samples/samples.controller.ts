import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  ParseUUIDPipe,
  UseGuards,
  Request,
  Query,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { SampleRequestStatus } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { SamplesService } from './samples.service';
import {
  AdminResolveSampleRequestDto,
  ExtendSampleDeadlineDto,
  CreateSampleRequestDto,
  UpdateSampleRequestDto,
  RejectSampleRequestDto,
  ReportSampleDeliveryIssueDto,
  ReportSampleViolationDto,
  ShipSampleRequestDto,
  SubmitSampleVideoDto,
  ReviewSampleVideoDto,
  AppealSampleRevisionDto,
} from './dto/sample-request.dto';

@ApiTags('Sample Requests')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('sample-requests')
export class SamplesController {
  constructor(private readonly samplesService: SamplesService) {}

  // ---- KOL endpoints ----

  @Post()
  @Roles('COLLABORATOR')
  @ApiOperation({ summary: '[KOL] Tạo yêu cầu xin sản phẩm mẫu dùng thử' })
  createRequest(@Body() dto: CreateSampleRequestDto, @Request() req: any) {
    const userId = req.user?.id || req.user?.sub;
    return this.samplesService.createRequest(userId, dto);
  }

  @Get('my')
  @Roles('COLLABORATOR')
  @ApiOperation({ summary: '[KOL] Lấy danh sách yêu cầu xin mẫu của tôi' })
  @ApiQuery({ name: 'storeId', required: false, type: String, description: 'Lọc theo ID gian hàng' })
  getMyRequests(@Request() req: any, @Query('storeId') storeId?: string) {
    const userId = req.user?.id || req.user?.sub;
    return this.samplesService.getMyRequests(userId, storeId);
  }

  @Get('my/eligibility')
  @Roles('COLLABORATOR')
  @ApiOperation({
    summary: '[KOL] Kiểm tra quyền xin mẫu và kênh mạng xã hội đã liên kết',
  })
  getMyEligibility(@Request() req: any) {
    return this.samplesService.getMyEligibility(req.user?.id || req.user?.sub);
  }

  @Get('my/catalog')
  @Roles('COLLABORATOR')
  @ApiOperation({ summary: '[KOL] Sản phẩm còn suất mẫu tại Shop đã duyệt hợp tác, loại trừ yêu cầu trùng' })
  getMySampleCatalog(@Request() req: any) {
    return this.samplesService.getMySampleCatalog(req.user?.id || req.user?.sub);
  }

  @Patch(':id/cancel')
  @Roles('COLLABORATOR')
  @ApiOperation({ summary: '[KOL] Hủy yêu cầu khi Shop chưa duyệt' })
  cancelRequest(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    return this.samplesService.cancelRequest(id, req.user?.id || req.user?.sub);
  }

  @Post(':id/video')
  @Roles('COLLABORATOR')
  @ApiOperation({ summary: '[KOL] Nộp link video gắn với yêu cầu mẫu này' })
  submitVideo(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitSampleVideoDto,
    @Request() req: any,
  ) {
    return this.samplesService.submitVideo(
      id,
      req.user?.id || req.user?.sub,
      dto,
    );
  }

  @Patch(':id/delivery-issue')
  @Roles('COLLABORATOR')
  @ApiOperation({ summary: '[KOL] Báo sự cố giao nhận mẫu' })
  reportDeliveryIssue(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReportSampleDeliveryIssueDto,
    @Request() req: any,
  ) {
    return this.samplesService.reportDeliveryIssue(
      id,
      req.user?.id || req.user?.sub,
      dto,
    );
  }

  @Patch(':id/receive')
  @Roles('COLLABORATOR')
  @ApiOperation({ summary: '[KOL] Xác nhận đã nhận được kiện mẫu' })
  confirmReceived(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req: any,
  ) {
    return this.samplesService.confirmReceived(id, req.user?.id || req.user?.sub);
  }

  // ---- Shop endpoints ----
  @Patch(':id/details')
  @Roles('COLLABORATOR')
  @ApiOperation({ summary: '[KOL] Sửa thông tin yêu cầu chỉ khi đang chờ Shop duyệt' })
  updateDetails(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSampleRequestDto,
    @Request() req: any,
  ) {
    return this.samplesService.updatePendingRequest(id, req.user?.id || req.user?.sub, dto);
  }


  @Get('shop')
  @Roles('SHOP_MANAGER')
  @ApiOperation({ summary: '[Shop] Lấy tất cả yêu cầu xin mẫu của cửa hàng' })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: SampleRequestStatus,
    description: 'Lọc theo trạng thái',
  })
  getShopRequests(
    @Request() req: any,
    @Query('status') status?: SampleRequestStatus,
    @Query('storeId') storeId?: string,
  ) {
    const userId = req.user?.id || req.user?.sub;
    return this.samplesService.getRequestsForShop(userId, status, storeId);
  }

  @Get('shop/stats')
  @Roles('SHOP_MANAGER')
  @ApiOperation({ summary: '[Shop] Thống kê số lượng yêu cầu theo trạng thái' })
  getShopStats(@Request() req: any) {
    const userId = req.user?.id || req.user?.sub;
    return this.samplesService.getShopStats(userId);
  }

  @Patch(':id/approve')
  @Roles('SHOP_MANAGER')
  @ApiOperation({ summary: '[Shop] Duyệt yêu cầu xin mẫu' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  approveRequest(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    const userId = req.user?.id || req.user?.sub;
    return this.samplesService.approveRequest(id, userId);
  }

  @Patch(':id/reject')
  @Roles('SHOP_MANAGER')
  @ApiOperation({ summary: '[Shop] Từ chối yêu cầu kèm lý do' })
  rejectRequestWithReason(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectSampleRequestDto,
    @Request() req: any,
  ) {
    const userId = req.user?.id || req.user?.sub;
    return this.samplesService.rejectRequest(id, userId, dto.rejectedReason);
  }

  @Patch(':id/extend-deadline')
  @Roles('SHOP_MANAGER')
  @ApiOperation({ summary: '[Shop] Gia hạn nộp hoặc sửa video mẫu có ghi lý do' })
  extendDeadline(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ExtendSampleDeadlineDto,
    @Request() req: any,
  ) {
    return this.samplesService.extendDeadlineByShop(id, req.user?.id || req.user?.sub, dto);
  }

  @Get('admin')
  @Roles('SYSTEM_MANAGER', 'SYSTEM_ADMIN')
  @ApiOperation({
    summary: '[Admin] Tra cứu toàn bộ yêu cầu mẫu và lịch sử xử lý',
  })
  getAdminRequests(@Query('status') status?: SampleRequestStatus) {
    return this.samplesService.getAdminRequests(status);
  }

  @Get('admin/blocked')
  @Roles('SYSTEM_MANAGER', 'SYSTEM_ADMIN')
  @ApiOperation({ summary: '[Admin] Danh sách KOL bị khóa quyền xin mẫu' })
  getBlockedCollaborators() {
    return this.samplesService.getBlockedCollaborators();
  }

  @Patch('admin/:id/resolve')
  @Roles('SYSTEM_MANAGER', 'SYSTEM_ADMIN')
  @ApiOperation({
    summary: '[Admin] Gia hạn hạn video hoặc miễn nghĩa vụ mẫu có ghi lý do',
  })
  resolveRequestAsAdmin(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminResolveSampleRequestDto,
    @Request() req: any,
  ) {
    return this.samplesService.resolveRequestAsAdmin(
      id,
      req.user?.id || req.user?.sub,
      dto,
    );
  }

  @Patch('admin/:collaboratorId/unblock')
  @Roles('SYSTEM_ADMIN', 'SYSTEM_MANAGER')
  @ApiOperation({ summary: '[Admin] Mở khóa quyền xin mẫu của KOL' })
  unblockCollaborator(
    @Param('collaboratorId', ParseUUIDPipe) collaboratorId: string,
    @Body() body: { reason: string },
    @Request() req: any,
  ) {
    return this.samplesService.unblockCollaborator(
      collaboratorId,
      req.user?.id || req.user?.sub,
      body?.reason,
    );
  }

  @Patch(':id/ship')
  @Roles('SHOP_MANAGER')
  @ApiOperation({
    summary: '[Shop] Nhập mã vận đơn GHTK/GHN và chuyển trạng thái SHIPPED',
  })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  shipRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ShipSampleRequestDto,
    @Request() req: any,
  ) {
    const userId = req.user?.id || req.user?.sub;
    return this.samplesService.shipRequest(id, userId, dto);
  }

  @Patch(':id/review-video')
  @Roles('SHOP_MANAGER')
  @ApiOperation({ summary: '[Shop] Nghiệm thu trực tiếp hoặc yêu cầu sửa video hàng mẫu' })
  reviewVideo(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewSampleVideoDto,
    @Request() req: any,
  ) {
    const userId = req.user?.id || req.user?.sub;
    return this.samplesService.reviewVideoByShop(id, userId, dto);
  }

  @Post(':id/appeal')
  @Roles('COLLABORATOR')
  @ApiOperation({ summary: '[KOL] Khiếu nại trọng tài lên System Manager khi bị từ chối video vô lý' })
  appealRevision(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AppealSampleRevisionDto,
    @Request() req: any,
  ) {
    const userId = req.user?.id || req.user?.sub;
    return this.samplesService.appealRevision(id, userId, dto);
  }

  // ---- Shared ----

  @Post(':id/report-violation')
  @Roles('SHOP_MANAGER')
  @ApiOperation({
    summary:
      '[Shop] Báo cáo quá hạn và đề nghị Admin xem xét khóa quyền nhận mẫu',
  })
  reportViolation(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReportSampleViolationDto,
    @Request() req: any,
  ) {
    return this.samplesService.reportViolation(
      id,
      req.user?.id || req.user?.sub,
      dto.reason,
    );
  }

  @Get(':id')
  @Roles('COLLABORATOR', 'SHOP_MANAGER', 'SYSTEM_MANAGER', 'SYSTEM_ADMIN')
  @ApiOperation({ summary: '[KOL/Shop] Xem chi tiết một yêu cầu' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  getById(@Param('id', ParseUUIDPipe) id: string, @Request() req: any) {
    const userId = req.user?.id || req.user?.sub;
    return this.samplesService.getRequestById(id, userId, req.user?.role);
  }
}
