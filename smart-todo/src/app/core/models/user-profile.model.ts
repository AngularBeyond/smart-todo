export interface UserProfile {
  id: string;
  name: string;
  lastName: string;
  email: string;
  isEmailVerified?: boolean;
  isTwoFactorEnabled?: boolean;
  lastLoginAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}
