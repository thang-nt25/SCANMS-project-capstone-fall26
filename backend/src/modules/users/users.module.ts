import { Module } from '@nestjs/common';
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { MailModule } from '../auth/mail.module';
import { StaffInvitationService } from './staff-invitation.service';
import { StaffInvitationController } from './staff-invitation.controller';

@Module({
  imports: [MailModule],
  controllers: [UsersController, StaffInvitationController],
  providers: [UsersService, StaffInvitationService],
  exports: [UsersService],
})
export class UsersModule {}
