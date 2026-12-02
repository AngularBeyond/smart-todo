import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtStrategy } from './strategies/jwt.strategy.js';
import { VerificationTokenRepository } from './verification-token.repository.js';
import { PasswordResetTokenRepository } from './password-reset-token.repository.js';
import { PendingRegistrationRepository } from './pending-registration.repository.js';
import { TwoFactorCodeRepository } from './two-factor-code.repository.js';
import { TwoFactorService } from './two-factor.service.js';
import { EmailModule } from '../email/email.module.js';

@Module({
  imports: [
    EmailModule,
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_ACCESS_SECRET') ?? 'default-access-secret',
        signOptions: {
          expiresIn: '15m',
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    TwoFactorService,
    JwtStrategy,
    VerificationTokenRepository,
    PasswordResetTokenRepository,
    PendingRegistrationRepository,
    TwoFactorCodeRepository,
  ],
  exports: [
    AuthService,
    TwoFactorService,
    JwtModule,
    VerificationTokenRepository,
    PasswordResetTokenRepository,
    PendingRegistrationRepository,
    TwoFactorCodeRepository,
  ],
})
export class AuthModule {}
