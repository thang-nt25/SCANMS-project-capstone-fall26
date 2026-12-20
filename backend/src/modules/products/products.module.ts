import { ProductEntryPolicyService } from './product-entry-policy.service';
import { ProductEvidenceService } from './product-evidence.service';
import { CommissionSettingsService } from '../commissions/commission-settings.service';
import { Module } from '@nestjs/common';
import { ProductsService } from './products.service';
import { ProductsController } from './products.controller';
import { PublicProductsController } from './public-products.controller';
import { PrismaModule } from '../../core/database/prisma.module';
import { ReviewEvidenceService } from './review-evidence.service';
import { ProductSemanticMatcher } from './product-semantic-matcher.service';
import { SemanticModule } from '../../core/semantic/semantic.module';
import { ProductReportsController } from './product-reports.controller';
import { ProductReportsService } from './product-reports.service';
import { PricingEstimatePolicyService } from '../pricing/pricing-estimate-policy.service';

@Module({
  imports: [PrismaModule, SemanticModule],
  controllers: [ProductsController, PublicProductsController, ProductReportsController],
  providers: [ProductEntryPolicyService, ProductEvidenceService, ProductsService, ReviewEvidenceService, ProductSemanticMatcher, ProductReportsService, PricingEstimatePolicyService, CommissionSettingsService],
  exports: [ProductsService],
})
export class ProductsModule {}
