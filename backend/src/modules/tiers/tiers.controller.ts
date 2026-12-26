import { Controller, Get, Post, Patch, Body, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { TiersService } from './tiers.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@prisma/client';

@ApiTags('Collaborator Tiers')
@Controller('tiers')
export class TiersController {
  constructor(private readonly tiersService: TiersService) {}

  @Get()
  @ApiOperation({
    summary: 'Lấy danh mục chính sách cấp bậc KOL đang được cấu hình',
  })
  async getAllTiers() {
    return this.tiersService.getAllTiers();
  }

  @Get('my-status')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'KOL xem cấp bậc hiện tại, doanh số hoàn thành và tiến độ thăng hạng',
  })
  async getMyTierStatus(@CurrentUser('id') userId: string) {
    return this.tiersService.getMyTierStatus(userId);
  }

  @Get('admin/rules')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SYSTEM_ADMIN)
  rules() { return this.tiersService.adminRules(); }

  @Get('admin/preview/:month')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SYSTEM_ADMIN)
  preview(@Param('month') month:string) { return this.tiersService.preview(month); }

  @Patch('admin/schedule')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SYSTEM_ADMIN)
  schedule(@CurrentUser('id') actor:string, @Body() body:Parameters<TiersService['changeSchedule']>[1]) {
    return this.tiersService.changeSchedule(actor,body);
  }

  @Patch('admin/rules/:kind/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SYSTEM_ADMIN)
  change(@CurrentUser('id') actor: string, @Param('kind') kind: string,
    @Param('id') id: string, @Body() body: {version:string; first:number; second:number}) {
    return this.tiersService.changeRule(actor, kind, id, body);
  }

  @Post('evaluate')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SYSTEM_ADMIN, UserRole.SHOP_MANAGER)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Kích hoạt động cơ quét doanh số và tự động thăng hạng cho toàn bộ KOL',
  })
  async evaluateTiers() {
    return this.tiersService.evaluateAllCollaborators();
  }
}
