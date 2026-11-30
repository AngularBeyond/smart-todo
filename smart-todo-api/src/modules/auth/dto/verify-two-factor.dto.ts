import { IsNotEmpty, IsString, Length, Matches } from 'class-validator';

export class VerifyTwoFactorDto {
  @IsString()
  @IsNotEmpty({ message: 'Pre-authentication token is required.' })
  preAuthToken!: string;

  @IsString()
  @IsNotEmpty({ message: 'Verification code is required.' })
  @Length(6, 6, { message: 'OTP must be exactly 6 digits.' })
  @Matches(/^\d{6}$/, { message: 'OTP must contain digits only.' })
  otp!: string;
}
