import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, beforeEach } from 'vitest';
import { PasswordStrengthMeterComponent } from './password-strength-meter';

describe('PasswordStrengthMeterComponent', () => {
  let fixture: ComponentFixture<PasswordStrengthMeterComponent>;
  let component: PasswordStrengthMeterComponent;
  let element: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PasswordStrengthMeterComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(PasswordStrengthMeterComponent);
    component = fixture.componentInstance;
    element = fixture.nativeElement;
    fixture.detectChanges();
  });

  it('should not render the meter when password is empty', () => {
    expect(element.querySelector('[data-testid="password-strength-meter"]')).toBeNull();
  });

  it('should render Weak label with destructive styling for short or low-complexity passwords', () => {
    fixture.componentRef.setInput('password', 'abc123');
    fixture.detectChanges();

    expect(component.strength().label).toBe('Weak');
    expect(element.textContent).toContain('Password strength:');
    expect(element.textContent).toContain('Weak');
    expect(element.querySelectorAll('.bg-destructive').length).toBe(1);
  });

  it('should render Fair label for moderate passwords', () => {
    fixture.componentRef.setInput('password', 'password1');
    fixture.detectChanges();

    expect(component.strength().label).toBe('Fair');
    expect(element.textContent).toContain('Fair');
    expect(element.querySelectorAll('.bg-amber-500').length).toBe(2);
  });

  it('should render Good label for 4-criteria passwords', () => {
    fixture.componentRef.setInput('password', 'Password1');
    fixture.detectChanges();

    expect(component.strength().label).toBe('Good');
    expect(element.textContent).toContain('Good');
    expect(element.querySelectorAll('.bg-blue-500').length).toBe(3);
  });

  it('should render Strong label with emerald styling for 5-criteria passwords', () => {
    fixture.componentRef.setInput('password', 'StrongPass123!');
    fixture.detectChanges();

    expect(component.strength().label).toBe('Strong');
    expect(element.textContent).toContain('Strong');
    expect(element.querySelectorAll('.bg-emerald-500').length).toBe(4);
  });
});
