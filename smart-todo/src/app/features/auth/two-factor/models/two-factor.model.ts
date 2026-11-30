export interface VerifyTwoFactorRequest {
  preAuthToken: string;
  otp: string;
}

export interface ResendTwoFactorRequest {
  preAuthToken: string;
}

export interface VerifyTwoFactorResponse {
  accessToken: string;
  user: {
    id: string;
    name: string;
    lastName: string;
    email: string;
  };
}

export interface ResendTwoFactorResponse {
  message: string;
}

export interface TwoFactorFeatureState {
  code: string[];
  attemptsRemaining: number;
  cooldownSeconds: number;
  isCountingDown: boolean;
  resendSuccessMessage: string | null;
}
