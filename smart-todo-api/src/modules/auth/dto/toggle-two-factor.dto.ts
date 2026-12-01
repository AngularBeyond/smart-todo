import { IsBoolean } from 'class-validator';

export class ToggleTwoFactorDto {
  @IsBoolean({ message: 'Enabled flag must be a boolean.' })
  enabled!: boolean;
}
