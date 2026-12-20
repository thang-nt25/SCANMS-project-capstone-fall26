import { Body, Controller, Post } from '@nestjs/common';
import { IsString, Length, Matches, MaxLength } from 'class-validator';
import { StaffInvitationService } from './staff-invitation.service';

export class AcceptStaffInvitationDto {
  @IsString() @Length(20, 2000)
  token: string;
  @IsString() @Length(8, 50) @MaxLength(50)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, {message:'Mật khẩu cần chữ hoa, chữ thường và số'})
  password: string;
}
@Controller('users/staff-invitations')
export class StaffInvitationController {
  constructor(private readonly invitations: StaffInvitationService) {}
  @Post('accept')
  accept(@Body() dto: AcceptStaffInvitationDto) { return this.invitations.accept(dto.token,dto.password); }
}
