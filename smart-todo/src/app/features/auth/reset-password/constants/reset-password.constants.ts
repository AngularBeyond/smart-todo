export const RESET_PASSWORD_MESSAGES = {
  SUCCESS: 'Your password has been reset successfully. You can now sign in with your new password.',
  MISSING_TOKEN: 'Password reset token is missing or invalid. Please request a new password reset link.',
  PASSWORDS_MUST_MATCH: 'Passwords do not match.',
  DEFAULT_ERROR: 'Failed to reset password. The link may have expired or is invalid.',
} as const;
