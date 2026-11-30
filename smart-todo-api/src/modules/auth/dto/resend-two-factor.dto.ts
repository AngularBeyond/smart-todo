import { IsNotEmpty, IsString } from 'class-validator';

export class ResendTwoFactorDto {
  @IsString()
  @IsNotEmpty({ message: 'Pre-authentication token is required.' })
  preAuthToken!: string;
}
