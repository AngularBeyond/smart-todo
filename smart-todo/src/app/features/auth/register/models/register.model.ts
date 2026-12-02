export interface RegisterRequest {
  name: string;
  lastName: string;
  email: string;
  password: string;
}

export interface RegisterFeatureState {
  showPassword: boolean;
  submittedEmail: string | null;
  isResending: boolean;
  resendMessage: string | null;
  resendError: string | null;
}

export interface RegisterResponsePayload {
  message: string;
  email: string;
}

export interface ResendVerificationResponsePayload {
  message: string;
}

