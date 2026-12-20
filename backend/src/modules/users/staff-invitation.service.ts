import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { createHash, createHmac, timingSafeEqual } from 'crypto';
import * as argon2 from 'argon2';
import { PrismaService } from '../../core/database/prisma.service';
import { JwtStrategy } from '../../common/strategies/jwt.strategy';
import { resolvePublicAppUrl } from '../../common/public-app-url';
import { MailService } from '../auth/mail.service';

const internal = ['SHOP_MANAGER', 'SYSTEM_MANAGER'];
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
type Invitation = { id: string; role: string; passwordVersion: string; expiresAt: number };

@Injectable()
export class StaffInvitationService {
  private readonly logger = new Logger(StaffInvitationService.name);
  constructor(private readonly prisma: PrismaService, private readonly mail: MailService) {}
  private secret() {
    const secret = process.env.JWT_SECRET;
    if (!secret) throw new Error('JWT_SECRET must be configured');
    return secret;
  }
  private sign(body: string) { return createHmac('sha256', this.secret()).update('staff-invitation:'+body).digest('hex'); }
  private appUrl() {
    // Email recipients can open the link on another device, even when issued locally.
    return resolvePublicAppUrl(process.env.STAFF_INVITATION_APP_URL, process.env.PUBLIC_APP_URL, process.env.PUBLIC_WEB_URL, process.env.FRONTEND_URL);
  }
  async send(userId: string): Promise<{status: 'SENT' | 'FAILED'; expiresInHours?: number}> {
    const user = await this.prisma.user.findUnique({where:{id:userId},select:{id:true,email:true,fullName:true,role:true,passwordHash:true,isActive:true,isDeleted:true,storeId:true}});
    if (!user || user.isDeleted || !user.isActive || !internal.includes(user.role)) throw new NotFoundException('Không tìm thấy nhân sự đang hoạt động');
    try {
      const store = user.storeId ? await this.prisma.store.findFirst({where:{id:user.storeId,isDeleted:false},select:{name:true}}) : null;
      const payload: Invitation = {id:user.id,role:user.role,passwordVersion:digest(user.passwordHash),expiresAt:Date.now()+24*60*60*1000};
      const body=Buffer.from(JSON.stringify(payload)).toString('base64url');
      const token=body+'.'+this.sign(body);
      const appUrl=this.appUrl();
      const sent = await this.mail.sendStaffAppointment({email:user.email,fullName:user.fullName,role:user.role,storeName:store?.name,activationUrl:`${appUrl}/staff/activate#token=${token}`,loginUrl:`${appUrl}/login`});
      if (!sent) throw new Error('DELIVERY_NOT_ACCEPTED');
      return {status:'SENT',expiresInHours:24};
    } catch {
      // Do not log credentials, activation links or raw mail transport errors.
      this.logger.warn('Staff appointment saved; invitation email delivery failed');
      return {status:'FAILED'};
    }
  }
  async accept(token: string, password: string) {
    const invalid=()=>new BadRequestException('Liên kết không hợp lệ, đã dùng hoặc hết hạn. Vui lòng nhờ Admin gửi lại email bổ nhiệm.');
    let payload: Invitation;
    try {
      const [body,signature,...extra]=token.split('.');
      if (!body || !/^[a-f0-9]{64}$/.test(signature || '') || extra.length) throw invalid();
      const expected=Buffer.from(this.sign(body),'hex'),actual=Buffer.from(signature,'hex');
      if (!timingSafeEqual(expected,actual)) throw invalid();
      payload=JSON.parse(Buffer.from(body,'base64url').toString());
      if (typeof payload.id!=='string' || !/^[a-f0-9-]{36}$/i.test(payload.id) || !internal.includes(payload.role) || typeof payload.expiresAt!=='number' || payload.expiresAt<=Date.now()) throw invalid();
    } catch { throw invalid(); }
    const user=await this.prisma.user.findUnique({where:{id:payload.id},select:{id:true,role:true,passwordHash:true,isActive:true,isDeleted:true}});
    if (!user || user.isDeleted || !user.isActive || user.role!==payload.role || digest(user.passwordHash)!==payload.passwordVersion) throw invalid();
    // A successful password update invalidates every link issued for the old hash.
    const passwordHash=await argon2.hash(password,{type:argon2.argon2id});
    await this.prisma.$transaction(async tx=>{
      const changed=await tx.user.updateMany({where:{id:user.id,passwordHash:user.passwordHash,role:user.role,isActive:true,isDeleted:false},data:{passwordHash}});
      if (changed.count!==1) throw invalid();
      await tx.auditLog.create({data:{userId:user.id,action:'STAFF_PASSWORD_ESTABLISHED',details:{method:'appointment_email'}}});
    });
    JwtStrategy.invalidateUser(user.id);
    return {success:true,message:'Đã thiết lập mật khẩu. Bạn có thể đăng nhập bằng email được bổ nhiệm.'};
  }
}
