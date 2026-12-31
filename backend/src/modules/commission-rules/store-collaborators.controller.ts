import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Delete,
  Query,
  ParseUUIDPipe,
  Req,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthenticatedRequest } from '../../common/interfaces/authenticated-request.interface';
import { InviteStoreCollaboratorDto } from './dto/invite-store-collaborator.dto';
import { StoreCollaboratorsService } from './store-collaborators.service';
import { RequestStoreCooperationDto } from './dto/request-store-cooperation.dto';
import { TerminateStoreCooperationDto } from './dto/terminate-store-cooperation.dto';

@Controller('store-collaborators')
@UseGuards(JwtAuthGuard, RolesGuard)
export class StoreCollaboratorsController {
  constructor(private readonly service: StoreCollaboratorsService) {}

  @Get('shop/:collaboratorId/performance')
  @Roles(UserRole.SHOP_MANAGER)
  performance(@Req() req: AuthenticatedRequest,
    @Param('collaboratorId', ParseUUIDPipe) collaboratorId: string,
    @Query('range') range = '30d', @Query('storeId') storeId?: string) {
    return this.service.getPartnerPerformance(req.user!.id, collaboratorId, range, storeId);
  }

  @Post('request')
  @Roles(UserRole.COLLABORATOR)
  request(
    @Req() req: AuthenticatedRequest,
    @Body() dto: RequestStoreCooperationDto,
  ) {
    return this.service.requestCooperation(req.user!.id, dto.storeId, dto.note);
  }

  @Patch(':id/shop-approve')
  @Roles(UserRole.SHOP_MANAGER)
  approveRequest(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.service.reviewRequest(req.user!.id, id, true);
  }

  @Patch(':id/shop-reject')
  @Roles(UserRole.SHOP_MANAGER)
  rejectRequest(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.service.reviewRequest(req.user!.id, id, false);
  }

  @Get('shop')
  @Roles(UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN)
  getShopTeam(
    @Req() req: AuthenticatedRequest,
    @Query('storeId') storeId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.service.getShopTeam(req.user!.id, storeId, from, to);
  }

  @Post('invite')
  @Roles(UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN)
  invite(
    @Req() req: AuthenticatedRequest,
    @Body() dto: InviteStoreCollaboratorDto,
  ) {
    return this.service.invite(req.user!.id, dto);
  }

  @Get('my-invitations')
  @Roles(UserRole.COLLABORATOR)
  getMyInvitations(@Req() req: AuthenticatedRequest, @Query('view') view?: string) {
    if (view === 'approved-stores') return this.service.getApprovedReportStores(req.user!.id);
    return this.service.getMyInvitations(req.user!.id);
  }

  @Patch(':id/withdraw')
  @Roles(UserRole.SHOP_MANAGER, UserRole.COLLABORATOR)
  withdraw(@Req() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.withdrawPending(req.user!.id, req.user!.role, id);
  }

  @Patch(':id/accept')
  @Roles(UserRole.COLLABORATOR)
  accept(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.service.respond(req.user!.id, id, true);
  }

  @Patch(':id/reject')
  @Roles(UserRole.COLLABORATOR)
  reject(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.service.respond(req.user!.id, id, false);
  }

  @Get(':id/termination-eligibility')
  @Roles(UserRole.SHOP_MANAGER, UserRole.COLLABORATOR, UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN)
  getTerminationEligibility(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Query('storeId') storeId?: string,
  ) {
    return this.service.getTerminationEligibility(req.user!.id, req.user!.role, id, storeId);
  }

  @Get(':id/termination-eligibility/:kind')
  @Roles(UserRole.SHOP_MANAGER, UserRole.COLLABORATOR)
  getTerminationBlockerDetails(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Param('kind') kind: string,
    @Query('storeId') storeId?: string,
    @Query('page') page?: string,
  ) {
    return this.service.getTerminationBlockerDetails(req.user!.id, req.user!.role, id, kind, storeId, page === undefined ? 1 : Number(page));
  }

  @Delete(':id')
  @Roles(UserRole.SHOP_MANAGER, UserRole.COLLABORATOR, UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN)
  terminate(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Query('storeId') storeId?: string,
    @Query('reason') queryReason?: string,
    @Body() dto?: TerminateStoreCooperationDto,
  ) {
    return this.service.terminateCooperation(req.user!.id, req.user!.role, id, storeId, dto?.reason ?? queryReason);
  }

  @Post(':id/terminate')
  @Roles(UserRole.SHOP_MANAGER, UserRole.COLLABORATOR, UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN)
  terminatePost(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Query('storeId') storeId?: string,
    @Query('reason') queryReason?: string,
    @Body() dto?: TerminateStoreCooperationDto,
  ) {
    return this.service.terminateCooperation(req.user!.id, req.user!.role, id, storeId, dto?.reason ?? queryReason);
  }
}
