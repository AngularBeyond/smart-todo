import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { RegisterPage } from './register-page';
import { RegisterStore } from '../../store/register.store';

describe('RegisterPage with Signal Forms', () => {
  let fixture: ComponentFixture<RegisterPage>;
  let component: RegisterPage;
  let element: HTMLElement;

  let storeMock: {
    error: ReturnType<typeof signal<string | null>>;
    isPending: ReturnType<typeof signal<boolean>>;
    isFulfilled: ReturnType<typeof signal<boolean>>;
    showPassword: ReturnType<typeof signal<boolean>>;
    submittedEmail: ReturnType<typeof signal<string | null>>;
    isResending: ReturnType<typeof signal<boolean>>;
    resendMessage: ReturnType<typeof signal<string | null>>;
    resendError: ReturnType<typeof signal<string | null>>;
    clearError: ReturnType<typeof vi.fn>;
    resetState: ReturnType<typeof vi.fn>;
    toggleShowPassword: ReturnType<typeof vi.fn>;
    register: ReturnType<typeof vi.fn>;
    resendVerification: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    storeMock = {
      error: signal<string | null>(null),
      isPending: signal<boolean>(false),
      isFulfilled: signal<boolean>(false),
      showPassword: signal<boolean>(false),
      submittedEmail: signal<string | null>(null),
      isResending: signal<boolean>(false),
      resendMessage: signal<string | null>(null),
      resendError: signal<string | null>(null),
      clearError: vi.fn(),
      resetState: vi.fn(),
      toggleShowPassword: vi.fn(() => storeMock.showPassword.update((val) => !val)),
      register: vi.fn(),
      resendVerification: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [RegisterPage],
      providers: [provideRouter([])],
    })
      .overrideComponent(RegisterPage, {
        set: {
          providers: [{ provide: RegisterStore, useValue: storeMock }],
        },
      })
      .compileComponents();

    fixture = TestBed.createComponent(RegisterPage);
    component = fixture.componentInstance;
    element = fixture.nativeElement;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create the component', () => {
    expect(component).toBeTruthy();
  });

  it('should not display validation errors on initial render', () => {
    const errorElements = element.querySelectorAll('p.text-destructive');
    expect(errorElements.length).toBe(0);

    const nameInput = element.querySelector<HTMLInputElement>('#name');
    expect(nameInput?.getAttribute('data-matches-spartan-invalid')).toBeNull();
  });

  it('should display error message and mark input invalid on blur when first name is empty', async () => {
    const nameInput = element.querySelector<HTMLInputElement>('#name');
    expect(nameInput).toBeTruthy();

    nameInput?.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.registerForm.name().touched()).toBe(true);
    expect(nameInput?.getAttribute('data-matches-spartan-invalid')).toBe('true');

    const errorParagraph = element.querySelector('p.text-destructive');
    expect(errorParagraph?.textContent?.trim()).toBe('First name is required.');
  });

  it('should display error message on blur when email is invalid', async () => {
    const emailInput = element.querySelector<HTMLInputElement>('#email');
    expect(emailInput).toBeTruthy();

    component.registerModel.update((m) => ({ ...m, email: 'invalid-email' }));
    emailInput?.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.registerForm.email().touched()).toBe(true);
    expect(emailInput?.getAttribute('data-matches-spartan-invalid')).toBe('true');

    const emailError = Array.from(element.querySelectorAll('p.text-destructive')).find((p) =>
      p.textContent?.includes('Please enter a valid email address.')
    );
    expect(emailError).toBeTruthy();
  });

  it('should display error message on blur when password has fewer than 8 characters', async () => {
    const passwordInput = element.querySelector<HTMLInputElement>('#password');
    expect(passwordInput).toBeTruthy();

    component.registerModel.update((m) => ({ ...m, password: 'short' }));
    passwordInput?.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.registerForm.password().touched()).toBe(true);
    expect(passwordInput?.getAttribute('data-matches-spartan-invalid')).toBe('true');

    const passwordError = Array.from(element.querySelectorAll('p.text-destructive')).find((p) =>
      p.textContent?.includes('Password must be at least 8 characters.')
    );
    expect(passwordError).toBeTruthy();
  });

  it('should mark fields as touched and prevent register call when submitting invalid form', async () => {
    const formEl = element.querySelector('form');
    expect(formEl).toBeTruthy();

    formEl?.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.registerForm.name().touched()).toBe(true);
    expect(component.registerForm.email().touched()).toBe(true);
    expect(component.registerForm.password().touched()).toBe(true);
    expect(storeMock.register).not.toHaveBeenCalled();

    const errors = element.querySelectorAll('p.text-destructive');
    expect(errors.length).toBeGreaterThanOrEqual(3);
  });

  it('should call store.register with valid credentials when submitting valid form', async () => {
    component.registerModel.set({
      name: 'Jordan',
      lastName: 'Davis',
      email: 'Jordan.Davis@example.com',
      password: 'validPassword123',
    });
    fixture.detectChanges();
    await fixture.whenStable();

    const formEl = element.querySelector('form');
    formEl?.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(storeMock.register).toHaveBeenCalledWith({
      name: 'Jordan',
      lastName: 'Davis',
      email: 'jordan.davis@example.com',
      password: 'validPassword123',
    });
  });

  it('should split full name if last name is omitted on submit', async () => {
    component.registerModel.set({
      name: 'Taylor Swift',
      lastName: '',
      email: 'taylor@example.com',
      password: 'password123',
    });
    fixture.detectChanges();
    await fixture.whenStable();

    const formEl = element.querySelector('form');
    formEl?.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(storeMock.register).toHaveBeenCalledWith({
      name: 'Taylor',
      lastName: 'Swift',
      email: 'taylor@example.com',
      password: 'password123',
    });
  });

  it('should toggle password visibility when button clicked', async () => {
    const passwordInput = element.querySelector<HTMLInputElement>('#password');
    expect(passwordInput?.type).toBe('password');

    const toggleBtn = element.querySelector<HTMLButtonElement>('button[aria-label="Show password"]');
    expect(toggleBtn).toBeTruthy();

    toggleBtn?.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(storeMock.toggleShowPassword).toHaveBeenCalled();
    expect(passwordInput?.type).toBe('text');
  });

  it('should display error alert when store.error has value and dismiss it on button click', async () => {
    storeMock.error.set('Registration failed: Email already in use');
    fixture.detectChanges();
    await fixture.whenStable();

    const alertEl = element.querySelector('[hlmAlert]');
    expect(alertEl).toBeTruthy();
    expect(alertEl?.textContent).toContain('Registration failed: Email already in use');

    const dismissBtn = element.querySelector<HTMLButtonElement>('button[aria-label="Dismiss error"]');
    dismissBtn?.click();
    expect(storeMock.clearError).toHaveBeenCalled();
  });

  it('should display primary asterisk suffix for required field labels', () => {
    const nameLabel = element.querySelector('label[for="name"]');
    const lastNameLabel = element.querySelector('label[for="lastName"]');
    const emailLabel = element.querySelector('label[for="email"]');
    const passwordLabel = element.querySelector('label[for="password"]');

    expect(nameLabel?.querySelector('.text-primary')?.textContent?.trim()).toBe('*');
    expect(lastNameLabel?.querySelector('.text-primary')).toBeNull();
    expect(emailLabel?.querySelector('.text-primary')?.textContent?.trim()).toBe('*');
    expect(passwordLabel?.querySelector('.text-primary')?.textContent?.trim()).toBe('*');
  });

  it('should disable submit button when form is invalid and enable when form is valid', async () => {
    const submitBtn = element.querySelector<HTMLButtonElement>('button[type="submit"]');
    expect(submitBtn?.disabled).toBe(true);

    component.registerModel.set({
      name: 'Jordan',
      lastName: 'Davis',
      email: 'jordan@example.com',
      password: 'password123',
    });
    fixture.detectChanges();
    await fixture.whenStable();

    expect(submitBtn?.disabled).toBe(false);
  });

  it('should render live password strength meter as user enters a password', async () => {
    expect(element.querySelector('[data-testid="password-strength-meter"]')).toBeNull();

    component.registerModel.update((m) => ({ ...m, password: 'weak' }));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(element.querySelector('[data-testid="password-strength-meter"]')).toBeTruthy();
    expect(element.textContent).toContain('Password strength:');

    component.registerModel.update((m) => ({ ...m, password: 'StrongPass123!' }));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(element.textContent).toContain('Strong');
  });

  it('should render Create account button label', () => {
    const submitBtn = element.querySelector<HTMLButtonElement>('button[type="submit"]');
    expect(submitBtn?.textContent).toContain('Create account');
  });

  it('should render Check your email confirmation card when fulfilled and trigger resendVerification', async () => {
    storeMock.submittedEmail.set('jordan@example.com');
    storeMock.isFulfilled.set(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const card = element.querySelector('[data-testid="register-confirmation-card"]');
    expect(card).toBeTruthy();
    expect(card?.textContent).toContain('Check your email');
    expect(card?.textContent).toContain('jordan@example.com');
    expect(card?.querySelector('a[routerLink="/login"]')).toBeTruthy();

    const resendBtn = element.querySelector<HTMLButtonElement>(
      '[data-testid="resend-verification-button"]',
    );
    expect(resendBtn).toBeTruthy();
    resendBtn?.click();
    expect(storeMock.resendVerification).toHaveBeenCalled();

    storeMock.resendMessage.set('A new verification link has been sent.');
    fixture.detectChanges();
    expect(card?.textContent).toContain('A new verification link has been sent.');
  });
});
