export interface LoginCredentials {
  email: string;
  password: string;
}

export interface LoginFeatureState {
  showPassword: boolean;
  isLockedOut: boolean;
  isEmailUnverified: boolean;
  unverifiedEmail: string | null;
  isResendingVerification: boolean;
  resendVerificationMessage: string | null;
  resendVerificationError: string | null;
  attemptsRemaining: number | null;
  maxAttempts: number;
}
