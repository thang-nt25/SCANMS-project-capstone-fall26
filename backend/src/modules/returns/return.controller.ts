import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Headers,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ReturnService } from './return.service';
import {
  bookPickupSchema,
  customerPickupSchema,
  disputeSchema,
  inspectionSchema,
  instructionsSchema,
  liabilityAssessmentSchema,
  resolveDisputeSchema,
  ReturnZodPipe,
  shipmentSchema,
  simulatePickupSchema,
  shopQueueSchema,
  returnHistoryQuerySchema,
  shopEscalationSchema,
  ghnClaimActionSchema,
  warehouseSchema,
  type BookPickupInput,
  type CustomerPickupInput,
  type DisputeInput,
  type InspectionInput,
  type InstructionsInput,
  type LiabilityAssessmentInput,
  type ResolveDisputeInput,
  type ShipmentInput,
  type WarehouseInput,
  type ShopEscalationInput,
  type GhnClaimActionInput,
  type ReturnHistoryQuery,
} from './return.schemas';

@ApiTags('Returns')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('returns')
export class ReturnController {
  constructor(private readonly returns: ReturnService) {}

  @Get('shop')
  async shopQueue(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Query(new ReturnZodPipe(shopQueueSchema))
    query: { status?: string; page: number },
  ) {
    return this.returns.listShop(userId, role, query.status, query.page);
  }

  @Get(':id')
  async getOne(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.returns.getOne(userId, role, id);
  }

  @Patch(':id/instructions')
  async instructions(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ReturnZodPipe(instructionsSchema)) body: InstructionsInput,
  ) {
    return this.returns.setInstructions(userId, role, id, body);
  }

  @Patch(':id/warehouse')
  saveWarehouse(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ReturnZodPipe(warehouseSchema)) body: WarehouseInput,
  ) {
    return this.returns.saveWarehouse(userId, role, id, body);
  }

  @Post(':id/pickup')
  bookPickup(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ReturnZodPipe(customerPickupSchema)) body: CustomerPickupInput,
  ) {
    return this.returns.bookPickup(userId, role, id, body);
  }

  @Patch(':id/pickup/simulate')
  simulatePickup(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ReturnZodPipe(simulatePickupSchema))
    body: { status: 'picked' | 'delivered' },
  ) {
    return this.returns.simulatePickup(userId, role, id, body.status);
  }

  @Post(':id/pickup/sync')
  syncPickup(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.returns.syncPickup(userId, role, id);
  }

  @Post(':id/return-shipment')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('receipt', {
      limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    }),
  )
  async submitShipment(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ReturnZodPipe(shipmentSchema)) body: ShipmentInput,
    @UploadedFile() receipt?: Express.Multer.File,
  ) {
    return this.returns.submitShipment(userId, role, id, body, receipt);
  }

  @Patch(':id/return-shipment')
  async correctShipment(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ReturnZodPipe(shipmentSchema)) body: ShipmentInput,
  ) {
    return this.returns.correctShipment(userId, role, id, body);
  }

  @Patch(':id/receipt')
  async confirmReceipt(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.returns.confirmReceipt(userId, role, id);
  }

  @Patch(':id/inspection/start')
  async startInspection(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.returns.startInspection(userId, role, id);
  }

  @Patch(':id/inspection/result')
  async inspect(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ReturnZodPipe(inspectionSchema)) body: InspectionInput,
  ) {
    return this.returns.inspect(userId, role, id, body);
  }

  @Post(':id/exchange-shipment')
  async exchangeShipment(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ReturnZodPipe(shipmentSchema)) body: ShipmentInput,
  ) {
    return this.returns.submitExchangeShipment(userId, role, id, body);
  }

  @Post(':id/exchange-booking')
  bookExchangeShipment(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ReturnZodPipe(bookPickupSchema)) body: BookPickupInput,
  ) {
    return this.returns.bookExchangeShipment(userId, role, id, body);
  }

  @Post(':id/exchange-quote')
  quoteExchangeShipment(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ReturnZodPipe(bookPickupSchema)) body: BookPickupInput,
  ) {
    return this.returns.quoteExchangeShipment(userId, role, id, body);
  }

  @Post(':id/exchange-booking/sync')
  syncExchangeShipment(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.returns.syncExchangeShipment(userId, role, id);
  }

  @Patch(':id/exchange-booking/simulate')
  simulateExchangeShipment(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ReturnZodPipe(simulatePickupSchema))
    body: { status: 'picked' | 'delivered' },
  ) {
    return this.returns.simulateExchangeShipment(userId, role, id, body.status);
  }

  @Post(':id/confirmation')
  async confirmCompletion(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.returns.confirmCompletion(userId, role, id);
  }

  @Post(':id/exchange-receipt')
  async confirmExchangeReceipt(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.returns.confirmExchangeReceipt(userId, role, id);
  }

  @Post(':id/disputes')
  async openDispute(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ReturnZodPipe(disputeSchema)) body: DisputeInput,
  ) {
    return this.returns.openDispute(userId, role, id, body);
  }

  @Post(':id/shop-escalation')
  escalateShopRejection(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ReturnZodPipe(shopEscalationSchema)) body: ShopEscalationInput,
  ) {
    return this.returns.escalateShopRejection(userId, role, id, body);
  }
}

@ApiTags('GHN Staging return pickup webhook')
@Controller('returns/webhooks/ghn-staging')
export class ReturnGhnWebhookController {
  constructor(private readonly returns: ReturnService) {}

  @Post()
  receive(
    @Headers('x-scanms-ghn-secret') secret: string | undefined,
    @Body() body: { OrderCode?: string; Status?: string; ShopID?: number },
  ) {
    return this.returns.handleGhnWebhook(secret, body);
  }
}

@ApiTags('Admin return disputes')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SYSTEM_ADMIN, UserRole.SYSTEM_MANAGER)
@Controller('admin/return-disputes')
export class ReturnDisputeAdminController {
  constructor(private readonly returns: ReturnService) {}

  @Get('queue')
  listQueue(
    @CurrentUser('role') role: UserRole,
    @Query('kind') kind: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('page') rawPage?: string,
    @Query('query') query = '',
    @Query('storeId') storeId?: string,
  ) {
    const allowed = [
      'active',
      'rejected',
      'ghn',
      'stalled',
      'disputes',
      'ruled',
    ] as const;
    if (!allowed.includes(kind as (typeof allowed)[number]))
      throw new BadRequestException('Nhóm hồ sơ không hợp lệ');
    const page = rawPage === undefined ? 1 : Number(rawPage);
    if (!Number.isSafeInteger(page) || page < 1 || page > 10000)
      throw new BadRequestException('Trang không hợp lệ');
    return this.returns.listOversightQueue(
      role,
      kind as (typeof allowed)[number],
      page,
      query,
      storeId,
      from, to,
    );
  }

  @Get('history')
  listHistory(
    @CurrentUser('role') role: UserRole,
    @Query(new ReturnZodPipe(returnHistoryQuerySchema))
    query: ReturnHistoryQuery,
  ) {
    return this.returns.listHistory(role, query.page, query.query, query.storeId, query.from, query.to);
  }

  @Get('active-returns')
  listActive(@CurrentUser('role') role: UserRole) {
    return this.returns.listForOversight(role);
  }

  @Get('ghn-claims')
  listGhnClaims(@CurrentUser('role') role: UserRole) {
    return this.returns.listGhnClaims(role);
  }

  @Get('rejected')
  listRejected(@CurrentUser('role') role: UserRole) {
    return this.returns.listRejectedForReview(role);
  }

  @Post('rejected/:id/open-review')
  openRejectedReview(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.returns.openRejectedReview(userId, role, id);
  }

  @Patch('ghn-claims/:id')
  updateGhnClaim(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ReturnZodPipe(ghnClaimActionSchema)) body: GhnClaimActionInput,
  ) {
    return this.returns.updateGhnClaim(userId, role, id, body);
  }

  @Patch('active-returns/:id/liability')
  assessLiability(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ReturnZodPipe(liabilityAssessmentSchema))
    body: LiabilityAssessmentInput,
  ) {
    return this.returns.assessLiability(userId, role, id, body);
  }

  @Post('active-returns/:id/refund/retry')
  retryPendingRefund(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.returns.retryPendingRefund(userId, role, id);
  }

  @Get('overdue-inspections')
  listStalled(@CurrentUser('role') role: UserRole) {
    return this.returns.listStalledInspections(role);
  }

  @Get()
  list(@CurrentUser('role') role: UserRole) {
    return this.returns.listDisputes(role);
  }

  @Patch(':id/resolve')
  resolve(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: UserRole,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ReturnZodPipe(resolveDisputeSchema)) body: ResolveDisputeInput,
  ) {
    return this.returns.resolveDispute(userId, role, id, body);
  }
}
