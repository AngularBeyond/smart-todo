export interface PasswordStrength {
  score: number; // 0 to 4
  label: 'Very Weak' | 'Weak' | 'Fair' | 'Good' | 'Strong';
  colorClass: string;
  hasMinLength: boolean;
  hasLowercase: boolean;
  hasUppercase: boolean;
  hasNumber: boolean;
  hasSpecialChar: boolean;
}

export function calculatePasswordStrength(password: string): PasswordStrength {
  if (!password) {
    return {
      score: 0,
      label: 'Very Weak',
      colorClass: 'bg-muted',
      hasMinLength: false,
      hasLowercase: false,
      hasUppercase: false,
      hasNumber: false,
      hasSpecialChar: false,
    };
  }

  const hasMinLength = password.length >= 8;
  const hasLowercase = /[a-z]/.test(password);
  const hasUppercase = /[A-Z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecialChar = /[^A-Za-z0-9]/.test(password);

  let criteriaMet = 0;
  if (hasMinLength) criteriaMet++;
  if (hasLowercase) criteriaMet++;
  if (hasUppercase) criteriaMet++;
  if (hasNumber) criteriaMet++;
  if (hasSpecialChar) criteriaMet++;

  // Calculate score 0-4
  let score = 0;
  if (!hasMinLength) {
    score = criteriaMet >= 2 ? 1 : 0;
  } else if (criteriaMet <= 2) {
    score = 1;
  } else if (criteriaMet === 3) {
    score = 2;
  } else if (criteriaMet === 4) {
    score = 3;
  } else {
    score = 4;
  }

  switch (score) {
    case 1:
      return {
        score,
        label: 'Weak',
        colorClass: 'bg-destructive',
        hasMinLength,
        hasLowercase,
        hasUppercase,
        hasNumber,
        hasSpecialChar,
      };
    case 2:
      return {
        score,
        label: 'Fair',
        colorClass: 'bg-amber-500',
        hasMinLength,
        hasLowercase,
        hasUppercase,
        hasNumber,
        hasSpecialChar,
      };
    case 3:
      return {
        score,
        label: 'Good',
        colorClass: 'bg-blue-500',
        hasMinLength,
        hasLowercase,
        hasUppercase,
        hasNumber,
        hasSpecialChar,
      };
    case 4:
      return {
        score,
        label: 'Strong',
        colorClass: 'bg-emerald-500',
        hasMinLength,
        hasLowercase,
        hasUppercase,
        hasNumber,
        hasSpecialChar,
      };
    default:
      return {
        score: 0,
        label: 'Very Weak',
        colorClass: 'bg-muted',
        hasMinLength,
        hasLowercase,
        hasUppercase,
        hasNumber,
        hasSpecialChar,
      };
  }
}
