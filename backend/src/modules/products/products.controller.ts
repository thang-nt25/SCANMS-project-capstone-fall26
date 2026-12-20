import { ProductEntryPolicyService, PublishProductEntryPolicyDto } from './product-entry-policy.service';
import { CategoryCheckDto } from './product-category-check';
import { QueryInternalCatalogueDto } from './dto/query-internal-catalogue.dto';
import { ProductEvidenceService } from './product-evidence.service';
import { CommissionSettingsService } from '../commissions/commission-settings.service';
import { PricingEstimatePolicyService } from '../pricing/pricing-estimate-policy.service';
import { UpdatePricingEstimatePolicyDto } from '../pricing/dto/pricing-estimate-policy.dto';
import {
  Controller,
  GoneException,
  Get,
  Post,
  Put,
  Delete,
  Patch,
  Body,
  Param,
  Query,
  DefaultValuePipe,
  ParseIntPipe,
  Req,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  ParseUUIDPipe,
  Res,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { ProductsService } from './products.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { UpdateProductEditorDto } from './dto/update-product-editor.dto';
import { QueryProductsDto } from './dto/query-products.dto';
import { QueryProductIdentityDto } from './dto/query-product-identity.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@prisma/client';
import { ModerateProductReviewDto } from './dto/moderate-product-review.dto';
import { ModerateProductDto } from './dto/moderate-product.dto';
import { UpdateVariantSamplePolicyDto } from './dto/update-variant-sample-policy.dto';
import { SyncProductVariantsDto } from './dto/sync-product-variants.dto';
import { ReviewReplyDto, ReviewReportDto, ResolveReviewReportDto } from './dto/review-actions.dto';
import { FileInterceptor } from '@nestjs/platform-express';
import { ReviewEvidenceService } from './review-evidence.service';

@ApiTags('Products Management')
@Controller('products')
export class ProductsController {
  constructor(
    private readonly productEntryPolicy: ProductEntryPolicyService,private readonly productsService: ProductsService, private readonly productEvidence: ProductEvidenceService, private readonly reviewEvidenceService: ReviewEvidenceService,
    private readonly pricingEstimatePolicy: PricingEstimatePolicyService, private readonly commissionSettings: CommissionSettingsService) {}

  @Post('evidence/images')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  uploadProductEvidence(@CurrentUser('id') id: string, @CurrentUser('role') role: UserRole,
    @Query('storeId', new ParseUUIDPipe()) storeId: string, @Query('kind') kind: string,
    @UploadedFile() file: Express.Multer.File) {
    return this.productEvidence.upload({id, role}, storeId, kind, file);
  }

  @Get('evidence/images/:imageId/metadata')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN)
  productEvidenceMetadata(@CurrentUser('id') id: string, @CurrentUser('role') role: UserRole,
    @Param('imageId', new ParseUUIDPipe()) imageId: string) {
    return this.productEvidence.metadata({id, role}, imageId);
  }

  @Get('evidence/images/:imageId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN)
  async readProductEvidence(@CurrentUser('id') id: string, @CurrentUser('role') role: UserRole,
    @Param('imageId', new ParseUUIDPipe()) imageId: string, @Res() response: Response) {
    const image = await this.productEvidence.image({id, role}, imageId);
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Content-Type', image.metadata.mimeType);
    response.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(image.metadata.name)}`);
    response.send(image.buffer);
  }

  @Get('commission-policy')
  @UseGuards(JwtAuthGuard)
  currentCommissionPolicy() { return this.commissionSettings.current(); }

  @Get('commission-policy/admin')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SYSTEM_ADMIN)
  commissionPolicyAdmin() { return this.commissionSettings.administration(); }

  @Put('commission-policy')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SYSTEM_ADMIN)
  retiredGeneralPolicy() {
    throw new GoneException('Vui lòng công bố chính sách theo ngành hàng và báo trước ít nhất một tháng.');
  }

  @Get('pricing-policy')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN)
  getPricingPolicy() { return this.pricingEstimatePolicy.read(); }

  @Put('pricing-policy')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SYSTEM_ADMIN)
  updatePricingPolicy(@CurrentUser('id') actor: string, @CurrentUser('role') role: UserRole, @Body() dto: UpdatePricingEstimatePolicyDto) {
    return this.pricingEstimatePolicy.update(actor, role, dto);
  }

  @Get('entry-policy')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN, UserRole.COLLABORATOR)
  entryPolicy(@CurrentUser('id') actor:string,@CurrentUser('role') role:UserRole,@Query('storeId') storeId?:string) {
    return this.productEntryPolicy.forStore(actor,role,storeId);
  }

  @Post('category-check')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN)
  checkCategory(@CurrentUser('role') role:UserRole,@Body() dto:CategoryCheckDto){
    return this.productsService.checkProductCategory(dto,role);
  }

  @Post('entry-policy/check')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN)
  checkEntryPolicy(@CurrentUser('id') actor:string,@CurrentUser('role') role:UserRole,@Body() dto:{storeId?:string;rows:Array<{floor:number;price:number}>}) {
    return this.productEntryPolicy.check(actor,role,dto?.storeId,dto?.rows);
  }

  @Get('category-policy-notices')
  @UseGuards(JwtAuthGuard)
  categoryNotices(@CurrentUser('id') actor:string,@CurrentUser('role') role:UserRole){
    return this.productEntryPolicy.notices(actor,role);
  }

  @Post('category-entry-policies/:code/:id/revoke')
  @UseGuards(JwtAuthGuard,RolesGuard)
  @Roles(UserRole.SYSTEM_ADMIN)
  revokeCategory(@CurrentUser('id') actor:string,@CurrentUser('role') role:UserRole,@Param('code') code:string,@Param('id') id:string,@Body('reason') reason:string){
    return this.productEntryPolicy.respond(actor,role,code,id,reason,true);
  }

  @Post('category-entry-policies/:code/:id/feedback')
  @UseGuards(JwtAuthGuard,RolesGuard)
  @Roles(UserRole.SYSTEM_ADMIN,UserRole.SYSTEM_MANAGER,UserRole.SHOP_MANAGER,UserRole.COLLABORATOR)
  categoryFeedback(@CurrentUser('id') actor:string,@CurrentUser('role') role:UserRole,@Param('code') code:string,@Param('id') id:string,@Body('message') message:string,@Body('revisionId') revisionId?:string){
    return this.productEntryPolicy.respond(actor,role,code,id,message,false,revisionId);
  }

  @Get('category-entry-policies')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SYSTEM_ADMIN)
  categoryEntryPolicies(@CurrentUser('role') role:UserRole) { return this.productEntryPolicy.administration(role); }

  @Get('category-entry-policies/:code/history')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SYSTEM_ADMIN)
  categoryEntryPolicyHistory(@CurrentUser('role') role:UserRole,@Param('code') code:string,
    @Query('page',new DefaultValuePipe(1),ParseIntPipe) page:number) {
    return this.productEntryPolicy.history(role,code,page);
  }

  @Put('category-entry-policies/:code')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SYSTEM_ADMIN)
  publishCategoryEntryPolicy(@CurrentUser('id') actor:string,@CurrentUser('role') role:UserRole,@Param('code') code:string,@Body() dto:PublishProductEntryPolicyDto) {
    return this.productEntryPolicy.publish(actor,role,code,dto);
  }

  @Get('internal-catalogue')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN)
  internalCatalogue(@CurrentUser('id') userId: string, @CurrentUser('role') role: UserRole,
    @Query() query: QueryInternalCatalogueDto) {
    return this.productsService.internalCatalogue(userId, role, query);
  }

  @Get('identity-check')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN)
  @ApiBearerAuth()
  checkIdentity(@Query() query: QueryProductIdentityDto, @CurrentUser('id') userId: string, @CurrentUser('role') role: UserRole) {
    return this.productsService.findSimilarProducts(userId, role, query);
  }

  @Get('landing/:idOrSlug')
  @ApiOperation({
    summary: 'Lấy dữ liệu Landing Page công khai cho khách mua hàng',
  })
  @ApiParam({
    name: 'idOrSlug',
    description: 'UUID hoặc SKU của sản phẩm',
    example: 'TECH-001',
  })
  async getLandingAlias(
    @Param('idOrSlug') idOrSlug: string,
    @Req() req?: Request,
  ) {
    const attrCookie =
      req?.cookies?.['scanms_attr'] || req?.cookies?.['scanms_attribution'];
    return this.productsService.getLandingPageData(idOrSlug, attrCookie);
  }

  @Get(':idOrSlug/landing')
  @ApiOperation({
    summary:
      'Lấy dữ liệu Landing Page công khai cho khách mua hàng chuẩn REST',
  })
  @ApiParam({
    name: 'idOrSlug',
    description: 'UUID hoặc SKU của sản phẩm',
    example: 'TECH-001',
  })
  async getLanding(@Param('idOrSlug') idOrSlug: string, @Req() req?: Request) {
    const attrCookie =
      req?.cookies?.['scanms_attr'] || req?.cookies?.['scanms_attribution'];
    return this.productsService.getLandingPageData(idOrSlug, attrCookie);
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    UserRole.COLLABORATOR,
    UserRole.SHOP_MANAGER,
    UserRole.SYSTEM_MANAGER,
    UserRole.SYSTEM_ADMIN,
  )
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Lấy danh sách sản phẩm (Phân trang, tìm kiếm SKU/Tên, lọc Category)',
  })
  async findAll(
    @Query() query: QueryProductsDto,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
  ) {
    return this.productsService.findAll(query, { id: userId, role });
  }

  @Get('reviews/moderation')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Đánh giá và báo cáo; Shop chỉ xem đánh giá của mình' })
  async listReviewsForModeration(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Query('page', new DefaultValuePipe(0), ParseIntPipe) page = 0,
  ) {
    return this.productsService.listReviewsForModeration(userId, role, page);
  }

  @Get('reviews/moderation/history')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lịch sử quyết định kiểm duyệt đánh giá' })
  listReviewModerationHistory(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
  ) {
    return this.productsService.listReviewModerationHistory(page);
  }

  @Patch('reviews/:reviewId/moderation')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Sàn kiểm duyệt nội dung đánh giá' })
  async moderateReview(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Param('reviewId') reviewId: string,
    @Body() dto: ModerateProductReviewDto,
  ) {
    return this.productsService.moderateReview(userId, role, reviewId, dto);
  }

  @Post('reviews/:reviewId/reply')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SHOP_MANAGER)
  replyReview(@CurrentUser('id') userId: string, @Param('reviewId') reviewId: string, @Body() dto: ReviewReplyDto) {
    return this.productsService.replyToReview(userId, reviewId, dto);
  }

  @Post('reviews/:reviewId/report')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SHOP_MANAGER)
  reportReview(@CurrentUser('id') userId: string, @Param('reviewId') reviewId: string, @Body() dto: ReviewReportDto) {
    return this.productsService.reportReview(userId, reviewId, dto);
  }

  @Post('reviews/:reviewId/evidence')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SHOP_MANAGER)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 50 * 1024 * 1024, files: 1 } }))
  uploadReviewEvidence(@CurrentUser('id') userId: string, @Param('reviewId') reviewId: string, @UploadedFile() file: Express.Multer.File) {
    return this.reviewEvidenceService.upload(userId, reviewId, file);
  }

  @Post('reviews/:reviewId/resolve')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN)
  resolveReview(@CurrentUser('id') userId: string, @CurrentUser('role') role: UserRole,
    @Param('reviewId') reviewId: string, @Body() dto: ResolveReviewReportDto) {
    return this.productsService.resolveReviewReport(userId, role, reviewId, dto);
  }

  @Get('moderation')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Danh sách sản phẩm chờ Ban Quản Trị kiểm duyệt' })
  async listProductsForModeration(@Query('status') status = 'DRAFT') {
    return this.productsService.listProductsForModeration(status);
  }

  @Get(':id/verification-history')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SYSTEM_MANAGER,UserRole.SYSTEM_ADMIN)
  verificationHistory(@Param('id',new ParseUUIDPipe()) id:string){return this.productsService.productVerificationHistory(id);}

  @Patch(':id/alert')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SYSTEM_ADMIN)
  reviewAlert(@CurrentUser('id') userId:string,@Param('id',new ParseUUIDPipe()) id:string,
    @Body('action') action:string,@Body('note') note:string,@Body('version') version:string){
    return this.productsService.reviewAlert(userId,id,action,note,version);
  }

  @Patch(':id/moderation')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Phê duyệt hoặc từ chối sản phẩm đăng tải mới' })
  async moderateProduct(
    @CurrentUser('id') userId: string,
    @Param('id') productId: string,
    @Body() dto: ModerateProductDto,
  ) {
    return this.productsService.moderateProduct(userId, productId, dto);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    UserRole.COLLABORATOR,
    UserRole.SHOP_MANAGER,
    UserRole.SYSTEM_MANAGER,
    UserRole.SYSTEM_ADMIN,
  )
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Xem chi tiết sản phẩm và media liên quan' })
  async findOne(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
  ) {
    return this.productsService.findOne(id, { id: userId, role });
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Chủ Shop hoặc Quản trị viên đăng sản phẩm mới' })
  async create(
    @CurrentUser('id') ownerId: string,
    @CurrentUser('role') role: UserRole,
    @Body() dto: CreateProductDto,
  ) {
    return this.productsService.create(ownerId, role, dto);
  }

  @Put(':id/editor')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lưu sản phẩm và phân loại trong cùng một giao dịch' })
  updateEditor(@CurrentUser('id') ownerId: string, @CurrentUser('role') role: UserRole,
    @Param('id') id: string, @Body() dto: UpdateProductEditorDto) {
    return this.productsService.updateEditor(ownerId, role, id, dto);
  }

  @Put(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Chủ Shop hoặc Quản trị viên cập nhật thông tin & hoa hồng sản phẩm',
  })
  async update(
    @CurrentUser('id') ownerId: string,
    @CurrentUser('role') role: UserRole,
    @Param('id') id: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.productsService.update(ownerId, role, id, dto);
  }

  @Patch(':id/variants/:variantId/sample-policy')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Cập nhật hạn mức mẫu riêng cho SKU hoặc kế thừa chính sách sản phẩm',
  })
  async updateVariantSamplePolicy(
    @CurrentUser('id') ownerId: string,
    @CurrentUser('role') role: UserRole,
    @Param('id') productId: string,
    @Param('variantId') variantId: string,
    @Body() dto: UpdateVariantSamplePolicyDto,
  ) {
    return this.productsService.updateVariantSamplePolicy(
      ownerId,
      role,
      productId,
      variantId,
      dto,
    );
  }

  @Put(':id/variants')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Tạo/cập nhật phân loại SKU và ảnh riêng cho từng SKU',
  })
  async syncVariants(
    @CurrentUser('id') ownerId: string,
    @CurrentUser('role') role: UserRole,
    @Param('id') productId: string,
    @Body() dto: SyncProductVariantsDto,
  ) {
    return this.productsService.syncProductVariants(
      ownerId,
      role,
      productId,
      dto,
    );
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Chủ Shop hoặc Quản trị viên xóa mềm sản phẩm (Bảo toàn lịch sử đơn)',
  })
  async softDelete(
    @CurrentUser('id') ownerId: string,
    @CurrentUser('role') role: UserRole,
    @Param('id') id: string,
  ) {
    return this.productsService.softDelete(ownerId, role, id);
  }

  @Patch('bulk-commission')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cài đặt % hoa hồng hàng loạt cho nhiều sản phẩm' })
  async bulkCommission(
    @CurrentUser('id') ownerId: string,
    @CurrentUser('role') role: UserRole,
    @Body('productIds') productIds: string[],
    @Body('commissionRate') commissionRate: number,
  ) {
    return this.productsService.bulkUpdateCommission(
      ownerId,
      role,
      productIds,
      commissionRate,
    );
  }
}
