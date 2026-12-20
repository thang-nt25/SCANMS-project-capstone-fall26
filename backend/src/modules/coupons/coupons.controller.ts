import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  ParseUUIDPipe,
  ParseBoolPipe,
  ForbiddenException,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
  Ip,
  HttpStatus,
  HttpCode,
  Header,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../../common/guards/optional-jwt-auth.guard';
import { ProductCouponQueryDto } from './dto/product-coupon-query.dto';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@prisma/client';
import { CouponsService } from './coupons.service';
import { CreateCouponDto } from './dto/create-coupon.dto';
import { CreateStoreCouponDto } from './dto/create-store-coupon.dto';
import { CreatePlatformCouponDto } from './dto/create-platform-coupon.dto';
import { PreviewStackedVoucherDto } from './dto/preview-stacked-voucher.dto';
import { RecordPlatformReimbursementDto } from './dto/record-platform-reimbursement.dto';
import { ApproveCouponDto } from './dto/approve-coupon.dto';
import { RejectCouponDto } from './dto/reject-coupon.dto';
import { BlockCouponDto } from './dto/block-coupon.dto';
import { UpdateCouponPolicyDto } from './dto/update-policy.dto';
import { SoftDeleteCouponDto } from './dto/soft-delete-coupon.dto';
import { ValidateCouponDto } from './dto/validate-coupon.dto';
import { QueryCouponsDto } from './dto/query-coupons.dto';

// =========================================================================
// 1. PUBLIC CHECKOUT CONTROLLER (GUEST & LOGGED IN)
// =========================================================================
@ApiTags('Public - Coupons')
@Controller('coupons')
export class PublicCouponsController {
  constructor(private readonly service: CouponsService) {}

  @Get(':id/chat-status')
  @UseGuards(JwtAuthGuard)
  @Header('Cache-Control', 'private, no-store')
  getChatStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
  ) {
    return this.service.getCouponChatStatus(id, userId, role);
  }

  @Get('stores/:storeId/product-eligible')
  @Header('Cache-Control', 'private, no-store')
  getEligibleProductCoupons(
    @Param('storeId', ParseUUIDPipe) _storeId: string,
    @Query() _query: ProductCouponQueryDto,
  ) {
    return [];
  }

  @Post('preview-stacked')
  @HttpCode(HttpStatus.OK)
  previewStacked(@Body() dto: PreviewStackedVoucherDto) {
    return this.service.previewStackedVoucher(dto);
  }

  @Get('available')
  @Header('Cache-Control', 'private, no-store')
  getAvailableCoupons() {
    return [];
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    UserRole.CUSTOMER,
    UserRole.COLLABORATOR,
    UserRole.SHOP_MANAGER,
    UserRole.SYSTEM_MANAGER,
    UserRole.SYSTEM_ADMIN,
  )
  @Get('saved')
  getSavedCouponIds(@CurrentUser('id') userId: string) {
    return this.service.getSavedCouponIds(userId);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    UserRole.CUSTOMER,
    UserRole.COLLABORATOR,
    UserRole.SHOP_MANAGER,
    UserRole.SYSTEM_MANAGER,
    UserRole.SYSTEM_ADMIN,
  )
  @Get('saved/details')
  getSavedAvailableCoupons(@CurrentUser('id') userId: string) {
    return this.service.getSavedAvailableCoupons(userId);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    UserRole.CUSTOMER,
    UserRole.COLLABORATOR,
    UserRole.SHOP_MANAGER,
    UserRole.SYSTEM_MANAGER,
    UserRole.SYSTEM_ADMIN,
  )
  @Get('saved/expired')
  @ApiOperation({
    summary: 'Voucher đã lưu của tài khoản đã quá thời hạn sử dụng',
  })
  getSavedExpiredCoupons(@CurrentUser('id') userId: string) {
    return this.service.getSavedExpiredCoupons(userId);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    UserRole.CUSTOMER,
    UserRole.COLLABORATOR,
    UserRole.SHOP_MANAGER,
    UserRole.SYSTEM_MANAGER,
    UserRole.SYSTEM_ADMIN,
  )
  @Post('saved/:couponId')
  saveCoupon(
    @CurrentUser('id') userId: string,
    @Param('couponId', ParseUUIDPipe) couponId: string,
  ) {
    return this.service.saveCoupon(userId, couponId);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    UserRole.CUSTOMER,
    UserRole.COLLABORATOR,
    UserRole.SHOP_MANAGER,
    UserRole.SYSTEM_MANAGER,
    UserRole.SYSTEM_ADMIN,
  )
  @Delete('saved/:couponId')
  removeSavedCoupon(
    @CurrentUser('id') userId: string,
    @Param('couponId', ParseUUIDPipe) couponId: string,
  ) {
    return this.service.removeSavedCoupon(userId, couponId);
  }

  @Get('stores/:storeId/available')
  @Header('Cache-Control', 'private, no-store')
  getAvailableStoreCoupons(
    @Param('storeId', ParseUUIDPipe) _storeId: string,
    @Query('productId', new ParseUUIDPipe({ optional: true })) _productId?: string,
  ) {
    return [];
  }

  @Post('validate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Kiểm tra mã giảm giá tại Giỏ hàng/Checkout (Section 20)',
  })
  @ApiResponse({
    status: 200,
    description: 'Chi tiết giảm giá và các sản phẩm đủ điều kiện áp dụng',
  })
  @ApiResponse({
    status: 400,
    description:
      'Mã không tồn tại, hết hạn, không đủ điều kiện hoặc vi phạm chính sách cộng dồn',
  })
  @ApiResponse({
    status: 404,
    description: 'Không tìm thấy mã giảm giá tương ứng',
  })
  @ApiResponse({
    status: 429,
    description: 'Vượt quá tần suất kiểm tra mã giảm giá (Rate Limit)',
  })
  @ApiResponse({
    status: 500,
    description: 'Lỗi máy chủ nội bộ',
  })
  @UseGuards(OptionalJwtAuthGuard)
  async validateCoupon(
    @Body() dto: ValidateCouponDto,
    @Ip() ipAddress: string,
    @Req() req: any,
  ) {
    const sessionId = req.headers['x-session-id'] as string;
    const clientIp = (req.headers['x-forwarded-for'] as string) || ipAddress;
    const userId = req.user?.id;
    const result = await this.service.validateCoupon(
      dto,
      clientIp,
      sessionId,
      userId,
    );

    // Filter out internal collaboratorId from public response (Section 4.4, 20 & 35)
    const { collaboratorId, ...publicResult } = result;
    return publicResult;
  }

  @Get('store/:storeId')
  @Header('Cache-Control', 'private, no-store')
  getPublicStoreCoupons() {
    return [];
  }
}

// =========================================================================
// 2. KOL / CTV CONTROLLER (FR-12)
// =========================================================================
@ApiTags('Collaborator - Coupons')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.COLLABORATOR)
@Controller('collaborator/coupons')
export class CollaboratorCouponsController {
  constructor(private readonly service: CouponsService) {}

  @Post()
  @ApiOperation({
    summary: 'KOL đề xuất mã giảm giá riêng mới cho Shop hợp tác (Section 6)',
  })
  @ApiResponse({
    status: 201,
    description: 'Đề xuất mã thành công (PENDING_APPROVAL)',
  })
  @ApiResponse({
    status: 400,
    description:
      'Dữ liệu không hợp lệ hoặc Shop chưa có chính sách hoa hồng hợp lệ',
  })
  @ApiResponse({ status: 401, description: 'Chưa xác thực hoặc token hết hạn' })
  @ApiResponse({
    status: 403,
    description: 'Không có quyền truy cập (yêu cầu COLLABORATOR)',
  })
  @ApiResponse({
    status: 409,
    description: 'Mã coupon đã tồn tại trong hệ thống',
  })
  @ApiResponse({
    status: 429,
    description: 'Tần suất đề xuất quá nhanh (Rate Limit)',
  })
  @ApiResponse({ status: 500, description: 'Lỗi máy chủ nội bộ' })
  async proposeCoupon(
    @CurrentUser('id') collaboratorId: string,
    @Body() dto: CreateCouponDto,
    @Ip() ipAddress: string,
  ) {
    return this.service.proposeCoupon(collaboratorId, dto, ipAddress);
  }

  @Get()
  @ApiOperation({
    summary:
      'Lấy danh sách mã giảm giá của tôi kèm số liệu sử dụng (Section 38)',
  })
  @ApiResponse({
    status: 200,
    description: 'Danh sách coupon kèm tổng hợp doanh thu và hoa hồng',
  })
  @ApiResponse({ status: 401, description: 'Chưa xác thực' })
  @ApiResponse({ status: 403, description: 'Không có quyền truy cập' })
  @ApiResponse({ status: 500, description: 'Lỗi máy chủ nội bộ' })
  async getMyCoupons(
    @CurrentUser('id') collaboratorId: string,
    @Query() query: QueryCouponsDto,
  ) {
    return this.service.getMyCoupons(collaboratorId, query);
  }

  @Get('eligible-stores')
  @ApiOperation({
    summary:
      'Lấy danh sách các Gian hàng KOL đã được APPROVED để tạo coupon',
  })
  @ApiResponse({ status: 200, description: 'Danh sách gian hàng hợp lệ' })
  async getEligibleStores(@CurrentUser('id') collaboratorId: string) {
    return this.service.getEligibleStores(collaboratorId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Xem chi tiết mã giảm giá của tôi' })
  @ApiParam({ name: 'id', description: 'ID của coupon' })
  @ApiResponse({ status: 200, description: 'Chi tiết coupon' })
  @ApiResponse({ status: 401, description: 'Chưa xác thực' })
  @ApiResponse({ status: 403, description: 'Không có quyền truy cập' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy coupon' })
  @ApiResponse({ status: 500, description: 'Lỗi máy chủ nội bộ' })
  async getCouponDetail(
    @CurrentUser('id') collaboratorId: string,
    @Param('id') id: string,
  ) {
    return this.service.getCouponDetailForKol(collaboratorId, id);
  }

  @Patch(':id/pause')
  @ApiResponse({ status: 403, description: 'Chỉ chủ gian hàng được thay đổi trạng thái mã' })
  togglePause() {
    throw new ForbiddenException('Chỉ chủ gian hàng được tạm ngưng hoặc kích hoạt lại mã.');
  }

  @Patch(':id/request-cancellation')
  @ApiOperation({ summary: 'KOL gửi yêu cầu hủy mã cho chủ shop và System Manager' })
  requestCancellation(
    @CurrentUser('id') collaboratorId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: BlockCouponDto,
    @Ip() ipAddress: string,
  ) {
    return this.service.requestKolCouponCancellation(collaboratorId, id, dto, ipAddress);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Xóa mềm mã giảm giá của tôi (Section 33)',
  })
  @ApiParam({ name: 'id', description: 'ID của coupon' })
  @ApiResponse({ status: 200, description: 'Xóa mềm coupon thành công' })
  @ApiResponse({
    status: 400,
    description:
      'Chỉ có thể xóa coupon ở trạng thái PENDING_APPROVAL hoặc REJECTED',
  })
  @ApiResponse({ status: 401, description: 'Chưa xác thực' })
  @ApiResponse({ status: 403, description: 'Không có quyền xóa coupon này' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy coupon' })
  @ApiResponse({ status: 500, description: 'Lỗi máy chủ nội bộ' })
  async deleteCoupon(
    @CurrentUser('id') collaboratorId: string,
    @Param('id') id: string,
    @Body() dto: SoftDeleteCouponDto,
    @Ip() ipAddress: string,
  ) {
    return this.service.softDeleteCoupon(collaboratorId, id, dto, ipAddress);
  }
}

// =========================================================================
// 3. SHOP CONTROLLER (FR-12)
// =========================================================================
@ApiTags('Store - Coupons')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SHOP_MANAGER, UserRole.SYSTEM_ADMIN, UserRole.SYSTEM_MANAGER)
@Controller('stores/:storeId/coupons')
export class StoreCouponsController {
  constructor(private readonly service: CouponsService) {}

  @Get('shareable')
  @Roles(UserRole.SHOP_MANAGER)
  @Header('Cache-Control', 'private, no-store')
  getShareableStoreCoupons(
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
  ) {
    return this.service.getShareableStoreCoupons(storeId, userId, role);
  }

  @Get(':id/oversight')
  getOversight(@Param('storeId', ParseUUIDPipe) storeId: string, @Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string, @CurrentUser('role') role: UserRole, @Query('page') page?: string) {
    return this.service.couponOversight(id, userId, role, storeId, page === undefined ? 1 : Number(page));
  }

  @Get('subsidies')
  @ApiOperation({ summary: 'Shop xem khoản voucher sàn tài trợ và chuyển hoàn theo từng đơn' })
  getPlatformSubsidiesForStore(@Param('storeId', ParseUUIDPipe) storeId: string, @CurrentUser('id') userId: string, @CurrentUser('role') role: UserRole) {
    return this.service.getStorePlatformSubsidies(storeId, userId, role);
  }

  @Post()
  @Roles(UserRole.SHOP_MANAGER)
  @ApiOperation({
    summary:
      'Gian hàng chủ động phát hành mã giảm giá (Voucher) riêng để kích cầu',
  })
  @ApiParam({ name: 'storeId', description: 'ID gian hàng' })
  @ApiResponse({
    status: 201,
    description:
      'Phát hành voucher thành công và kích hoạt ACTIVE ngay lập tức',
  })
  @ApiResponse({
    status: 400,
    description: 'Dữ liệu không hợp lệ hoặc trùng lặp mã',
  })
  @ApiResponse({ status: 401, description: 'Chưa xác thực' })
  @ApiResponse({
    status: 403,
    description: 'Không có quyền quản lý gian hàng này',
  })
  async createStoreCoupon(
    @Param('storeId') storeId: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Body() dto: CreateStoreCouponDto,
    @Ip() ipAddress: string,
  ) {
    return this.service.createStoreCoupon(
      storeId,
      userId,
      role,
      dto,
      ipAddress,
    );
  }

  @Get()
  @ApiOperation({
    summary:
      'Lấy danh sách coupon của Gian hàng (Chờ duyệt và Đang áp dụng) (Section 39)',
  })
  @ApiParam({ name: 'storeId', description: 'ID gian hàng' })
  @ApiResponse({ status: 200, description: 'Danh sách coupon của gian hàng' })
  @ApiResponse({ status: 401, description: 'Chưa xác thực' })
  @ApiResponse({
    status: 403,
    description: 'Không có quyền quản lý gian hàng này',
  })
  @ApiResponse({ status: 500, description: 'Lỗi máy chủ nội bộ' })
  async getStoreCoupons(
    @Param('storeId') storeId: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Query() query: QueryCouponsDto,
  ) {
    return this.service.getStoreCoupons(storeId, userId, role, query);
  }

  @Patch(':id/approve')
  @Roles(UserRole.SHOP_MANAGER)
  @ApiOperation({
    summary:
      'Chủ shop phê duyệt và cấu hình chính sách ưu đãi cho coupon (Section 6 & 7)',
  })
  @ApiParam({ name: 'storeId', description: 'ID gian hàng' })
  @ApiParam({ name: 'id', description: 'ID coupon' })
  @ApiResponse({
    status: 200,
    description: 'Phê duyệt coupon thành công và kích hoạt ACTIVE',
  })
  @ApiResponse({
    status: 400,
    description:
      'Dữ liệu chính sách không hợp lệ hoặc tổng tỷ lệ tài trợ khác 100%',
  })
  @ApiResponse({ status: 401, description: 'Chưa xác thực' })
  @ApiResponse({
    status: 403,
    description: 'Không có quyền thao tác trên gian hàng này',
  })
  @ApiResponse({
    status: 404,
    description: 'Không tìm thấy coupon hoặc gian hàng',
  })
  @ApiResponse({ status: 500, description: 'Lỗi máy chủ nội bộ' })
  async approveCoupon(
    @Param('storeId') storeId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Body() dto: ApproveCouponDto,
    @Ip() ipAddress: string,
  ) {
    return this.service.approveCoupon(
      storeId,
      id,
      userId,
      role,
      dto,
      ipAddress,
    );
  }

  @Patch(':id/reject')
  @ApiOperation({
    summary:
      'Chủ shop từ chối yêu cầu coupon (Bắt buộc nhập lý do) (Section 4.2)',
  })
  @ApiParam({ name: 'storeId', description: 'ID gian hàng' })
  @ApiParam({ name: 'id', description: 'ID coupon' })
  @ApiResponse({
    status: 200,
    description: 'Từ chối yêu cầu coupon thành công',
  })
  @ApiResponse({
    status: 400,
    description:
      'Lý do từ chối không hợp lệ hoặc trạng thái không phải PENDING',
  })
  @ApiResponse({ status: 401, description: 'Chưa xác thực' })
  @ApiResponse({
    status: 403,
    description: 'Không có quyền thao tác trên gian hàng này',
  })
  @ApiResponse({ status: 404, description: 'Không tìm thấy coupon' })
  @ApiResponse({ status: 500, description: 'Lỗi máy chủ nội bộ' })
  async rejectCoupon(
    @Param('storeId') storeId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Body() dto: RejectCouponDto,
    @Ip() ipAddress: string,
  ) {
    return this.service.rejectCoupon(storeId, id, userId, role, dto, ipAddress);
  }

  @Patch(':id/policy')
  @ApiOperation({
    summary:
      'Cập nhật chính sách giảm giá, thời hạn, ngân sách của coupon (Section 4.2)',
  })
  @ApiParam({ name: 'storeId', description: 'ID gian hàng' })
  @ApiParam({ name: 'id', description: 'ID coupon' })
  @ApiResponse({
    status: 200,
    description: 'Cập nhật chính sách coupon thành công',
  })
  @ApiResponse({ status: 400, description: 'Thông tin cập nhật không hợp lệ' })
  @ApiResponse({ status: 401, description: 'Chưa xác thực' })
  @ApiResponse({
    status: 403,
    description: 'Không có quyền thao tác trên gian hàng này',
  })
  @ApiResponse({ status: 404, description: 'Không tìm thấy coupon' })
  @ApiResponse({ status: 500, description: 'Lỗi máy chủ nội bộ' })
  async updatePolicy(
    @Param('storeId') storeId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Body() dto: UpdateCouponPolicyDto,
    @Ip() ipAddress: string,
  ) {
    return this.service.updateCouponPolicy(
      storeId,
      id,
      userId,
      role,
      dto,
      ipAddress,
    );
  }

  @Patch(':id/pause')
  @Roles(UserRole.SHOP_MANAGER)
  @ApiOperation({ summary: 'Chủ gian hàng tạm ngưng hoặc kích hoạt lại mã KOL' })
  setCouponPaused(
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Body('paused', ParseBoolPipe) paused: boolean,
    @Ip() ipAddress: string,
  ) {
    return this.service.setStoreCouponPaused(storeId, id, userId, role, paused, ipAddress);
  }

  @Patch(':id/block')
  @ApiOperation({
    summary:
      'Khóa hoặc tạm dừng coupon của Shop (Bắt buộc nhập lý do) (Section 4.2)',
  })
  @ApiParam({ name: 'storeId', description: 'ID gian hàng' })
  @ApiParam({ name: 'id', description: 'ID coupon' })
  @ApiResponse({ status: 200, description: 'Khóa coupon thành công' })
  @ApiResponse({ status: 400, description: 'Lý do khóa không hợp lệ' })
  @ApiResponse({ status: 401, description: 'Chưa xác thực' })
  @ApiResponse({
    status: 403,
    description: 'Không có quyền thao tác trên gian hàng này',
  })
  @ApiResponse({ status: 404, description: 'Không tìm thấy coupon' })
  @ApiResponse({ status: 500, description: 'Lỗi máy chủ nội bộ' })
  async blockCoupon(
    @Param('storeId') storeId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Body() dto: BlockCouponDto,
    @Ip() ipAddress: string,
  ) {
    return this.service.blockCoupon(storeId, id, userId, role, dto, ipAddress);
  }
}

// =========================================================================
// 4. ADMIN CONTROLLER (FR-12)
// =========================================================================
@ApiTags('Admin - Coupons')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SYSTEM_ADMIN, UserRole.SYSTEM_MANAGER)
@Controller('admin/coupons')
export class AdminCouponsController {
  constructor(private readonly service: CouponsService) {}

  @Get(':id/oversight')
  getOversight(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string, @CurrentUser('role') role: UserRole, @Query('page') page?: string) {
    return this.service.couponOversight(id, userId, role, undefined, page === undefined ? 1 : Number(page));
  }

  @Get('subsidies')
  @ApiOperation({ summary: 'Đối soát tổng giá trị voucher do sàn tài trợ theo từng Shop' })
  getPlatformSubsidies() { return this.service.getPlatformSubsidies(); }

  @Post('subsidies/:orderId/reimbursements')
  @ApiOperation({ summary: 'Ghi nhận khoản sàn đã chuyển hoàn cho Shop theo đơn hàng' })
  recordPlatformReimbursement(@CurrentUser('id') adminId: string, @Param('orderId', ParseUUIDPipe) orderId: string, @Body() dto: RecordPlatformReimbursementDto) {
    return this.service.recordPlatformReimbursement(adminId, orderId, dto);
  }

  @Post()
  @ApiOperation({ summary: 'Admin phát hành voucher tiền hàng hoặc vận chuyển do sàn tài trợ' })
  createPlatformCoupon(@CurrentUser('id') adminId: string, @Body() dto: CreatePlatformCouponDto) {
    return this.service.createPlatformCoupon(adminId, dto);
  }

  @Get()
  @ApiOperation({
    summary:
      'Admin tra cứu danh sách toàn bộ coupon trong hệ thống (Section 4.3)',
  })
  @ApiResponse({ status: 200, description: 'Danh sách coupon toàn hệ thống' })
  @ApiResponse({ status: 401, description: 'Chưa xác thực' })
  @ApiResponse({
    status: 403,
    description: 'Yêu cầu quyền SYSTEM_ADMIN hoặc SYSTEM_MANAGER',
  })
  @ApiResponse({ status: 500, description: 'Lỗi máy chủ nội bộ' })
  async getAdminCoupons(@Query() query: QueryCouponsDto) {
    return this.service.getAdminCoupons(query);
  }

  @Patch(':id/approve-exception')
  @Roles(UserRole.SYSTEM_MANAGER)
  @ApiOperation({ summary: 'System Manager phê duyệt hoặc từ chối mã KOL' })
  approveExceptionCoupon(
    @Param('id') id: string,
    @CurrentUser('id') adminId: string,
    @Body('approve', ParseBoolPipe) approve: boolean,
    @Body('reason') reason?: string,
  ) {
    return this.service.adminApproveExceptionCoupon(
      id,
      adminId,
      approve,
      reason,
    );
  }

  @Patch(':id/review-block')
  @Roles(UserRole.SYSTEM_MANAGER)
  @ApiOperation({
    summary: 'System Manager xét duyệt yêu cầu ngừng mã KOL từ Shop',
  })
  async reviewBlockRequest(
    @Param('id') id: string,
    @CurrentUser('id') reviewerId: string,
    @Body('approve', ParseBoolPipe) approve: boolean,
    @Body('reason') reason: string | undefined,
    @Ip() ipAddress: string,
  ) {
    return this.service.adminReviewBlockRequest(
      id,
      reviewerId,
      approve,
      reason,
      ipAddress,
    );
  }

  @Patch(':storeId/:id/review-policy')
  @Roles(UserRole.SYSTEM_MANAGER)
  reviewCouponPolicy(
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Body('approve', ParseBoolPipe) approve: boolean,
    @Ip() ipAddress: string,
  ) {
    return this.service.updateCouponPolicy(storeId, id, userId, role, {}, ipAddress, { approve });
  }

  @Patch(':id/block')
  @ApiOperation({
    summary: 'Admin khóa coupon gian lận hoặc vi phạm quy định (Section 4.3)',
  })
  @ApiParam({ name: 'id', description: 'ID coupon' })
  @ApiResponse({ status: 200, description: 'Khóa coupon thành công' })
  @ApiResponse({ status: 400, description: 'Lý do khóa không hợp lệ' })
  @ApiResponse({ status: 401, description: 'Chưa xác thực' })
  @ApiResponse({
    status: 403,
    description: 'Yêu cầu quyền SYSTEM_ADMIN hoặc SYSTEM_MANAGER',
  })
  @ApiResponse({ status: 404, description: 'Không tìm thấy coupon' })
  @ApiResponse({ status: 500, description: 'Lỗi máy chủ nội bộ' })
  async blockCoupon(
    @Param('id') id: string,
    @CurrentUser('id') adminId: string,
    @Body() dto: BlockCouponDto,
    @Ip() ipAddress: string,
  ) {
    return this.service.adminBlockCoupon(id, adminId, dto, ipAddress);
  }

  @Patch(':id/unblock')
  @ApiOperation({ summary: 'Admin mở khóa coupon (Section 4.3)' })
  @ApiParam({ name: 'id', description: 'ID coupon' })
  @ApiResponse({
    status: 200,
    description: 'Mở khóa và khôi phục trạng thái trước khi khóa; mã chưa duyệt trở lại chờ Shop duyệt',
  })
  @ApiResponse({
    status: 400,
    description: 'Coupon chưa bị khóa hoặc không thể mở khóa',
  })
  @ApiResponse({ status: 401, description: 'Chưa xác thực' })
  @ApiResponse({
    status: 403,
    description: 'Yêu cầu quyền SYSTEM_ADMIN hoặc SYSTEM_MANAGER',
  })
  @ApiResponse({ status: 404, description: 'Không tìm thấy coupon' })
  @ApiResponse({ status: 500, description: 'Lỗi máy chủ nội bộ' })
  async unblockCoupon(
    @Param('id') id: string,
    @CurrentUser('id') adminId: string,
    @Ip() ipAddress: string,
  ) {
    return this.service.adminUnblockCoupon(id, adminId, ipAddress);
  }
}
