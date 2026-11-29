export interface VerifyEmailRequest {
  token: string;
}

export interface VerifyEmailResponse {
  message: string;
}

export interface ResendVerificationRequest {
  email: string;
}

export interface ResendVerificationResponse {
  message: string;
}

export type VerificationStatus = 'idle' | 'verifying' | 'success' | 'error';

export interface VerifyEmailState {
  token: string | null;
  status: VerificationStatus;
  errorMessage: string | null;
  successMessage: string | null;
}
