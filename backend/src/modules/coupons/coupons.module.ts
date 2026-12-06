import { Module } from '@nestjs/common';
import { PrismaModule } from '../../core/database/prisma.module';
import { CouponsService } from './coupons.service';
import { ChatModule } from '../chat/chat.module';
import {
  PublicCouponsController,
  CollaboratorCouponsController,
  StoreCouponsController,
  AdminCouponsController,
} from './coupons.controller';

@Module({
  imports: [PrismaModule, ChatModule],
  controllers: [
    PublicCouponsController,
    CollaboratorCouponsController,
    StoreCouponsController,
    AdminCouponsController,
  ],
  providers: [CouponsService],
  exports: [CouponsService],
})
export class CouponsModule {}
