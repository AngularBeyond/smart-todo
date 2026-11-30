export interface ResetPasswordRequest {
  token: string;
  newPassword: string;
}

export interface ResetPasswordResponse {
  message: string;
}

export interface ResetPasswordState {
  token: string | null;
  showPassword: boolean;
  showConfirmPassword: boolean;
}
