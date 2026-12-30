import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  Headers,
  BadRequestException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
} from '@nestjs/swagger';
import { AiRecommendationService } from './ai-recommendation.service';
import { MatchingConfigService, defaults } from './matching-config.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@prisma/client';
import {
  RecommendKolsQueryDto,
  AiRecommendationResponseDto,
  MatchAnalysisRequestDto,
} from './dto/ai-recommendation.dto';

@ApiTags('AI Smart KOL Recommendation & Matching Engine')
@ApiBearerAuth()
@Controller('ai')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AiRecommendationController {
  constructor(
    private readonly aiRecommendationService: AiRecommendationService,
    private readonly config: MatchingConfigService,
  ) {}

  @Get('matching-config')
  @Roles(UserRole.SYSTEM_ADMIN, UserRole.SYSTEM_MANAGER, UserRole.SHOP_MANAGER)
  async getConfig() {
    return { ...await this.config.current(), defaults };
  }

  @Get('matching-config/history')
  @Roles(UserRole.SYSTEM_ADMIN)
  history() { return this.config.history(); }

  @Post('matching-config')
  @Roles(UserRole.SYSTEM_ADMIN)
  @HttpCode(200)
  saveConfig(@Body() input: Parameters<MatchingConfigService['save']>[0], @CurrentUser() user: {id:string}) {
    return this.config.save(input, user.id);
  }

  @Post('matching-config/store-preset')
  @Roles(UserRole.SHOP_MANAGER, UserRole.SYSTEM_ADMIN)
  @HttpCode(200)
  saveStorePreset(
    @Body()
    body: {
      storeId: string;
      mode: 'PERFORMANCE' | 'COLD_START';
      goal: 'BALANCED' | 'CONVERSION' | 'AWARENESS' | 'COLD_START';
      weights: { semantic: number; conversion: number; priceFit: number; social: number; trust: number };
    },
    @CurrentUser() user: { id: string; role: string },
  ) {
    if (!body?.storeId) {
      throw new BadRequestException('Thiếu mã cửa hàng.');
    }
    return this.config.saveStorePreset(
      body.storeId,
      { mode: body.mode, goal: body.goal, weights: body.weights },
      user.id,
      user.role,
    );
  }

  @Get('my-discoverability')
  @Roles(UserRole.COLLABORATOR)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Lấy trạng thái thực tế giúp CTV tối ưu khả năng xuất hiện trên bảng đề xuất',
  })
  getMyDiscoverability(@CurrentUser() user: { id: string }) {
    return this.aiRecommendationService.getMyDiscoverability(user.id);
  }

  // ─── 1. Gợi ý Top KOLs theo sản phẩm cụ thể ───────────────────────────
  @Get('recommend-kols/:productId')
  @Roles(
    UserRole.SHOP_MANAGER,
    UserRole.SYSTEM_ADMIN,
    UserRole.SYSTEM_MANAGER,
    UserRole.COLLABORATOR,
  )
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'AI Gợi ý Top KOLs phù hợp nhất cho 1 sản phẩm cụ thể',
    description:
      'Đối sánh ba tiêu chí WSM thống nhất bằng embedding/BM25 (RRF + IMDb smoothing), Beta-Binomial 95% + Net GMV và Gaussian Weber–Fechner, kèm cảnh báo vận hành/rủi ro trực quan; điểm 0–100 chỉ để tham khảo.',
  })
  @ApiParam({
    name: 'productId',
    description: 'ID của sản phẩm cần tìm KOLs tương thích',
    type: String,
  })
  @ApiResponse({
    status: 200,
    description:
      'Danh sách Top KOLs gợi ý kèm điểm tương thích và lời giải thích AI.',
    type: AiRecommendationResponseDto,
  })
  getRecommendationsForProduct(
    @Param('productId', new ParseUUIDPipe()) productId: string,
    @Query() query: RecommendKolsQueryDto,
    @CurrentUser() user: any,
    @Headers('x-refresh-recommendations') refresh?: string,
  ) {
    return this.aiRecommendationService.getRecommendedKols(
      { ...query, productId },
      user?.id,
      user?.role,
      undefined,
      refresh === '1',
    );
  }

  // ─── 2. Gợi ý KOLs theo bộ lọc tùy chỉnh ──────────────────────────────
  @Get('recommend-kols')
  @Roles(
    UserRole.SHOP_MANAGER,
    UserRole.SYSTEM_ADMIN,
    UserRole.SYSTEM_MANAGER,
    UserRole.COLLABORATOR,
  )
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'AI Gợi ý KOLs theo danh mục ngành hàng, phân khúc giá và cấp bậc',
  })
  @ApiResponse({
    status: 200,
    description: 'Danh sách KOLs được xếp hạng theo điểm tương thích.',
    type: AiRecommendationResponseDto,
  })
  getGeneralRecommendations(
    @Query() query: RecommendKolsQueryDto,
    @CurrentUser() user: any,
    @Headers('x-refresh-recommendations') refresh?: string,
  ) {
    return this.aiRecommendationService.getRecommendedKols(
      query,
      user?.id,
      user?.role,
      undefined,
      refresh === '1',
    );
  }

  // ─── 3. Phân tích chi tiết mức độ tương thích 1-1 ────────────────────
  @Post('match-analysis')
  @Roles(
    UserRole.SHOP_MANAGER,
    UserRole.SYSTEM_ADMIN,
    UserRole.SYSTEM_MANAGER,
    UserRole.COLLABORATOR,
  )
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Phân tích chi tiết mức độ tương thích giữa 1 Sản phẩm và 1 KOL cụ thể',
    description:
      'Trả về ba tiêu chí WSM, cảnh báo vận hành/rủi ro và căn cứ xếp hạng cho cửa hàng.',
  })
  analyzeMatch(@Body() dto: MatchAnalysisRequestDto, @CurrentUser() user: any) {
    return this.aiRecommendationService.analyzeMatch(dto, user.id, user.role);
  }
}
