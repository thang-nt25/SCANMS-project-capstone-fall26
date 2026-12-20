import { Module } from '@nestjs/common';
import { MatchingConfigService } from './matching-config.service';
import { AiRecommendationController } from './ai-recommendation.controller';
import { AiRecommendationService } from './ai-recommendation.service';
import { AiFraudController } from './ai-fraud.controller';
import { AiFraudService } from './ai-fraud.service';
import { PrismaModule } from '../../core/database/prisma.module';
import { SemanticModule } from '../../core/semantic/semantic.module';

@Module({
  imports: [PrismaModule, SemanticModule],
  controllers: [AiRecommendationController, AiFraudController],
  providers: [AiRecommendationService, AiFraudService, MatchingConfigService],
  exports: [AiRecommendationService, AiFraudService],
})
export class AiModule {}
