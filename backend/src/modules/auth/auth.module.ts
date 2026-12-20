import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { MailModule } from './mail.module';
import { JwtStrategy } from '../../common/strategies/jwt.strategy';
import { PrismaModule } from '../../core/database/prisma.module';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [
    UsersModule,
    MailModule,
    PrismaModule,
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => {
        const secret =
          configService.get<string>('JWT_SECRET') || process.env.JWT_SECRET;
        if (!secret || !secret.trim()) {
          throw new Error('FATAL: JWT_SECRET must be configured');
        }
        return {
          secret,
          signOptions: {
            expiresIn: configService.get<string>('JWT_EXPIRATION') || '7d',
          },
        };
      },
      inject: [ConfigService],
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy],
  exports: [AuthService, MailModule, JwtStrategy, PassportModule, JwtModule],
})
export class AuthModule {}
