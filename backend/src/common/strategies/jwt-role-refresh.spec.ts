import { JwtStrategy } from './jwt.strategy';

describe('authorization after KOL approval', () => {
  let previous: string | undefined;
  beforeEach(() => { previous = process.env.NODE_ENV; process.env.NODE_ENV = 'production'; JwtStrategy.clearCache(); });
  afterEach(() => { if(previous===undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV=previous; JwtStrategy.clearCache(); });
  it('uses newly approved database role immediately with the original customer token', async () => {
    let role='CUSTOMER';
    const prisma={user:{findUnique:jest.fn(async()=>({id:'buyer',role,isActive:true,isDeleted:false}))}};
    const strategy=new JwtStrategy({get:()=> 'unit-test-secret'} as any,prisma as any);
    const token={sub:'buyer',email:'buyer@example.test',role:'CUSTOMER'};
    expect((await strategy.validate(token)).role).toBe('CUSTOMER');
    role='COLLABORATOR';
    expect((await strategy.validate(token)).role).toBe('COLLABORATOR');
    expect(prisma.user.findUnique).toHaveBeenCalledTimes(2);
  });
  it('does not grant a role merely because a token claims it', async()=>{
    const prisma={user:{findUnique:jest.fn(async()=>({id:'buyer',role:'CUSTOMER',isActive:true,isDeleted:false}))}};
    const strategy=new JwtStrategy({get:()=> 'unit-test-secret'} as any,prisma as any);
    expect((await strategy.validate({sub:'buyer',email:'buyer@example.test',role:'COLLABORATOR'})).role).toBe('CUSTOMER');
  });
  it('rejects an account disabled after a cached customer read', async()=>{
    let isActive=true;
    const prisma={user:{findUnique:jest.fn(async()=>({id:'buyer',role:'CUSTOMER',isActive,isDeleted:false}))}};
    const strategy=new JwtStrategy({get:()=> 'unit-test-secret'} as any,prisma as any);
    const token={sub:'buyer',email:'buyer@example.test',role:'CUSTOMER'};
    await strategy.validate(token);isActive=false;
    await expect(strategy.validate(token)).rejects.toThrow();
  });
});
