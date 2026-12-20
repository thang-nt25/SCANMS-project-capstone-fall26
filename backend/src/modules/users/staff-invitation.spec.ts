import { BadRequestException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { StaffInvitationService } from './staff-invitation.service';
import { AcceptStaffInvitationDto } from './staff-invitation.controller';
import { UsersService } from './users.service';
import { MailService } from '../auth/mail.service';

describe('staff appointment email and one-use setup link',()=>{
  const id='c02172dd-cbba-56d5-8c18-c243109ba220';
  let db:any,mail:any,service:StaffInvitationService,user:any;
  const oldSecret=process.env.JWT_SECRET;
  const urlKeys=['STAFF_INVITATION_APP_URL','PUBLIC_APP_URL','PUBLIC_WEB_URL','FRONTEND_URL'] as const;
  const oldUrls=Object.fromEntries(urlKeys.map(key=>[key,process.env[key]]));
  beforeEach(()=>{
    process.env.JWT_SECRET='test-only-signing-secret';
    user={id,email:'staff@example.test',fullName:'Nguyễn Thị Mai',role:'SHOP_MANAGER',passwordHash:'old-hash',isActive:true,isDeleted:false,storeId:id};
    db={user:{findUnique:jest.fn(async()=>({...user})),updateMany:jest.fn(async({where,data}:any)=>{
      if(where.passwordHash!==user.passwordHash)return {count:0};user.passwordHash=data.passwordHash;return {count:1};
    })},store:{findFirst:jest.fn().mockResolvedValue({name:'Sora Skincare'})},auditLog:{create:jest.fn()}};
    db.$transaction=jest.fn((fn:any)=>fn(db));mail={sendStaffAppointment:jest.fn().mockResolvedValue(true)};service=new StaffInvitationService(db,mail);
  });
  afterEach(()=>{jest.restoreAllMocks();if(oldSecret===undefined)delete process.env.JWT_SECRET;else process.env.JWT_SECRET=oldSecret;for(const key of urlKeys){if(oldUrls[key]===undefined)delete process.env[key];else process.env[key]=oldUrls[key];}});
  const issue=async()=>{await service.send(id);const input=mail.sendStaffAppointment.mock.calls.at(-1)[0];return new URLSearchParams(new URL(input.activationUrl).hash.slice(1)).get('token')!};
  it('sends appointment to staff email with role and assigned store, never password',async()=>{
    expect(await service.send(id)).toEqual({status:'SENT',expiresInHours:24});
    const message=mail.sendStaffAppointment.mock.calls[0][0];
    expect(message).toMatchObject({email:user.email,role:'SHOP_MANAGER',storeName:'Sora Skincare'});
    expect(message.activationUrl).toContain('/staff/activate#token=');expect(JSON.stringify(message)).not.toContain('old-hash');
  });
  it('reports actual delivery failure without pretending an email was sent',async()=>{
    mail.sendStaffAppointment.mockRejectedValue(new Error('SMTP unavailable'));expect(await service.send(id)).toEqual({status:'FAILED'});
    mail.sendStaffAppointment.mockResolvedValue(false);expect(await service.send(id)).toEqual({status:'FAILED'});
  });
  it('never emails a localhost link even when the appointment is created on a developer machine',async()=>{
    for(const key of urlKeys)process.env[key]='http://localhost:5173';
    await service.send(id);
    const message=mail.sendStaffAppointment.mock.calls[0][0];
    expect(message.activationUrl).toMatch(/^https:\/\/scanms\.io\.vn\/staff\/activate#token=/);
    expect(message.loginUrl).toBe('https://scanms.io.vn/login');
  });
  it('does not issue setup links to Admin, external, deleted or inactive accounts',async()=>{
    for(const patch of [{role:'SYSTEM_ADMIN'},{role:'CUSTOMER'},{role:'COLLABORATOR'},{isActive:false},{isDeleted:true}]){
      db.user.findUnique.mockResolvedValue({...user,...patch});await expect(service.send(id)).rejects.toBeInstanceOf(NotFoundException);
    }expect(mail.sendStaffAppointment).not.toHaveBeenCalled();
  });
  it('accepts a link only once, hashes the password and records no token in audit',async()=>{
    const token=await issue();expect(await service.accept(token,'NewPassword2026')).toMatchObject({success:true});
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);expect(db.auditLog.create).toHaveBeenCalledWith({data:{userId:id,action:'STAFF_PASSWORD_ESTABLISHED',details:{method:'appointment_email'}}});
    await expect(service.accept(token,'OtherPassword2026')).rejects.toBeInstanceOf(BadRequestException);
  });
  it('rejects expired and tampered links without modifying a password',async()=>{
    const token=await issue();await expect(service.accept(token.slice(0,-1)+(token.endsWith('a')?'b':'a'),'NewPassword2026')).rejects.toBeInstanceOf(BadRequestException);
    const now=Date.now();jest.spyOn(Date,'now').mockReturnValue(now+25*60*60*1000);await expect(service.accept(token,'NewPassword2026')).rejects.toBeInstanceOf(BadRequestException);expect(db.user.updateMany).not.toHaveBeenCalled();
  });
  it('rejects links after password or role changes, deactivation or deletion',async()=>{
    const token=await issue();for(const patch of [{passwordHash:'changed'},{role:'SYSTEM_MANAGER'},{isActive:false},{isDeleted:true}]){
      db.user.findUnique.mockResolvedValue({...user,...patch});await expect(service.accept(token,'NewPassword2026')).rejects.toBeInstanceOf(BadRequestException);
    }expect(db.user.updateMany).not.toHaveBeenCalled();
  });
  it('uses a compare-and-swap so parallel submissions cannot both succeed',async()=>{
    const token=await issue();const result=await Promise.allSettled([service.accept(token,'FirstPassword2026'),service.accept(token,'SecondPassword2026')]);
    expect(result.filter(r=>r.status==='fulfilled')).toHaveLength(1);expect(db.auditLog.create).toHaveBeenCalledTimes(1);
  });
  it('validates setup password strength and token lengths at the public API',()=>{
    expect(validateSync(plainToInstance(AcceptStaffInvitationDto,{token:'x'.repeat(30),password:'short'})).length).toBeGreaterThan(0);
    expect(validateSync(plainToInstance(AcceptStaffInvitationDto,{token:'x'.repeat(30),password:'Password2026'}))).toHaveLength(0);
  });
  it('dispatches only after the appointment transaction has committed and preserves staff on failed delivery',async()=>{
    let committed=false;
    const prisma:any={user:{findUnique:jest.fn().mockResolvedValue(null)},$transaction:jest.fn(async(fn:any)=>{const r=await fn({user:{create:jest.fn().mockResolvedValue({id})},store:{findFirst:jest.fn().mockResolvedValue({id}),updateMany:jest.fn()}});committed=true;return r;})};
    const invitations:any={send:jest.fn(async()=>{expect(committed).toBe(true);return {status:'FAILED'};})};
    const users=new UsersService(prisma,invitations);jest.spyOn(users,'findOneWithStore').mockResolvedValue(user);
    expect(await users.createInternalStaff({fullName:user.fullName,email:user.email,password:'Password2026',role:'SHOP_MANAGER',storeId:id} as any)).toMatchObject({id,appointmentEmail:{status:'FAILED'}});
    expect(invitations.send).toHaveBeenCalledWith(id);
  });
  it('renders escaped content and sends through strict SMTP delivery without credentials',async()=>{
    const service=Object.create(MailService.prototype) as MailService;
    const send=jest.fn().mockResolvedValue(true);(service as any).sendMail=send;
    await service.sendStaffAppointment({email:'staff@example.test',fullName:'<script>bad</script>',role:'SHOP_MANAGER',storeName:'Store & Co',activationUrl:'https://example.test/staff/activate#token=example',loginUrl:'https://example.test/login'});
    const args=send.mock.calls[0];expect(args[2]).toContain('&lt;script&gt;');expect(args[2]).toContain('Store &amp; Co');expect(args[2]).not.toContain('<script>');expect(args[3]).toContain('24 giờ');expect(args[4]).toBe(true);
  });
});
