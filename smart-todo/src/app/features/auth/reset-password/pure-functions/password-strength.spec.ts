import { describe, expect, it } from 'vitest';
import { calculatePasswordStrength } from './password-strength';

describe('calculatePasswordStrength', () => {
  it('should return Very Weak for empty password', () => {
    const result = calculatePasswordStrength('');
    expect(result.score).toBe(0);
    expect(result.label).toBe('Very Weak');
    expect(result.hasMinLength).toBe(false);
  });

  it('should return Weak for short passwords', () => {
    const result = calculatePasswordStrength('Ab1!');
    expect(result.hasMinLength).toBe(false);
    expect(result.score).toBe(1);
    expect(result.label).toBe('Weak');
  });

  it('should return Weak for 8 chars without varied character types', () => {
    const result = calculatePasswordStrength('abcdefgh');
    expect(result.hasMinLength).toBe(true);
    expect(result.hasLowercase).toBe(true);
    expect(result.hasUppercase).toBe(false);
    expect(result.score).toBe(1);
    expect(result.label).toBe('Weak');
  });

  it('should return Fair for 8 chars with lowercase and numbers', () => {
    const result = calculatePasswordStrength('abcdefg1');
    expect(result.hasMinLength).toBe(true);
    expect(result.hasLowercase).toBe(true);
    expect(result.hasNumber).toBe(true);
    expect(result.score).toBe(2);
    expect(result.label).toBe('Fair');
  });

  it('should return Good for 8 chars with uppercase, lowercase, and numbers', () => {
    const result = calculatePasswordStrength('Abcdefg1');
    expect(result.hasMinLength).toBe(true);
    expect(result.hasUppercase).toBe(true);
    expect(result.hasLowercase).toBe(true);
    expect(result.hasNumber).toBe(true);
    expect(result.score).toBe(3);
    expect(result.label).toBe('Good');
  });

  it('should return Strong for full combination of criteria', () => {
    const result = calculatePasswordStrength('Abcdefg1!');
    expect(result.hasMinLength).toBe(true);
    expect(result.hasUppercase).toBe(true);
    expect(result.hasLowercase).toBe(true);
    expect(result.hasNumber).toBe(true);
    expect(result.hasSpecialChar).toBe(true);
    expect(result.score).toBe(4);
    expect(result.label).toBe('Strong');
    expect(result.colorClass).toBe('bg-emerald-500');
  });
});
