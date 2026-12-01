export interface LoginCredentials {
  email: string;
  password: string;
}

export interface LoginFeatureState {
  showPassword: boolean;
  isLockedOut: boolean;
  attemptsRemaining: number | null;
  maxAttempts: number;
}
