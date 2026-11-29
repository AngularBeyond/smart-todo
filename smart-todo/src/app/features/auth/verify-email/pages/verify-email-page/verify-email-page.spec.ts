import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { convertToParamMap } from '@angular/router';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { signal } from '@angular/core';
import { AppStore } from '@core';
import { VerifyEmailPageComponent } from './verify-email-page';
import { VerifyEmailStore } from '../../store/verify-email.store';

describe('VerifyEmailPageComponent', () => {
  let component: VerifyEmailPageComponent;
  let fixture: ComponentFixture<VerifyEmailPageComponent>;
  let verifyEmailStoreMock: {
    verify: ReturnType<typeof vi.fn>;
    isVerifying: ReturnType<typeof signal>;
    isSuccess: ReturnType<typeof signal>;
    isError: ReturnType<typeof signal>;
    successMessage: ReturnType<typeof signal>;
    errorMessage: ReturnType<typeof signal>;
  };
  let appStoreMock: {
    isAuthenticated: ReturnType<typeof signal>;
  };

  const createComponent = async (tokenParam: string | null) => {
    verifyEmailStoreMock = {
      verify: vi.fn(),
      isVerifying: signal(false),
      isSuccess: signal(false),
      isError: signal(false),
      successMessage: signal<string | null>(null),
      errorMessage: signal<string | null>(null),
    };

    appStoreMock = {
      isAuthenticated: signal(false),
    };

    await TestBed.configureTestingModule({
      imports: [VerifyEmailPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap(tokenParam ? { token: tokenParam } : {}),
            },
          },
        },
        { provide: AppStore, useValue: appStoreMock },
      ],
    })
      .overrideComponent(VerifyEmailPageComponent, {
        set: {
          providers: [
            { provide: VerifyEmailStore, useValue: verifyEmailStoreMock },
          ],
        },
      })
      .compileComponents();

    fixture = TestBed.createComponent(VerifyEmailPageComponent);
    component = fixture.componentInstance;
  };

  it('should create the component and trigger verification with token from query params', async () => {
    await createComponent('test-token-12345');
    fixture.detectChanges();

    expect(component).toBeTruthy();
    expect(verifyEmailStoreMock.verify).toHaveBeenCalledWith('test-token-12345');
  });

  it('should trigger verification with empty string if no token param exists', async () => {
    await createComponent(null);
    fixture.detectChanges();

    expect(component).toBeTruthy();
    expect(verifyEmailStoreMock.verify).toHaveBeenCalledWith('');
  });

  it('should render loading state when isVerifying is true', async () => {
    await createComponent('test-token');
    verifyEmailStoreMock.isVerifying.set(true);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Verifying your email');
  });

  it('should render success state when isSuccess is true', async () => {
    await createComponent('test-token');
    verifyEmailStoreMock.isSuccess.set(true);
    verifyEmailStoreMock.successMessage.set('Email verified successfully!');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Email verified!');
    expect(compiled.textContent).toContain('Email verified successfully!');
  });

  it('should render error state when isError is true', async () => {
    await createComponent('test-token');
    verifyEmailStoreMock.isError.set(true);
    verifyEmailStoreMock.errorMessage.set('The verification link is invalid or has expired.');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Verification failed');
    expect(compiled.textContent).toContain('The verification link is invalid or has expired.');
  });
});
