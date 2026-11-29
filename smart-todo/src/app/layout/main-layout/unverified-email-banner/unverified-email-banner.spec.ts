import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { AppStore, ToastService, VerificationService } from '@core';
import { UnverifiedEmailBannerComponent } from './unverified-email-banner';

describe('UnverifiedEmailBannerComponent', () => {
  let component: UnverifiedEmailBannerComponent;
  let fixture: ComponentFixture<UnverifiedEmailBannerComponent>;
  let appStoreMock: {
    profile: ReturnType<typeof signal>;
    dismissVerificationBanner: ReturnType<typeof vi.fn>;
  };
  let verificationServiceMock: {
    resendVerification: ReturnType<typeof vi.fn>;
  };
  let toastServiceMock: {
    success: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    appStoreMock = {
      profile: signal({
        id: 'u-1',
        name: 'Jordan',
        lastName: 'Doe',
        email: 'jordan@example.com',
        isEmailVerified: false,
      }),
      dismissVerificationBanner: vi.fn(),
    };

    verificationServiceMock = {
      resendVerification: vi.fn(),
    };

    toastServiceMock = {
      success: vi.fn(),
      error: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [UnverifiedEmailBannerComponent],
      providers: [
        { provide: AppStore, useValue: appStoreMock },
        { provide: VerificationService, useValue: verificationServiceMock },
        { provide: ToastService, useValue: toastServiceMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(UnverifiedEmailBannerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the component and render warning text', () => {
    expect(component).toBeTruthy();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Please verify your email address');
  });

  it('should call resendVerification and show success toast on click', () => {
    verificationServiceMock.resendVerification.mockReturnValue(
      of({ success: true, data: { message: 'Link dispatched' } }),
    );

    component.resendVerification();

    expect(verificationServiceMock.resendVerification).toHaveBeenCalledWith('jordan@example.com');
    expect(toastServiceMock.success).toHaveBeenCalledWith('Link dispatched');
    expect(component.cooldown()).toBe(true);
  });

  it('should show error toast if resendVerification fails', () => {
    verificationServiceMock.resendVerification.mockReturnValue(
      throwError(() => ({ error: { message: 'Rate limit exceeded' } })),
    );

    component.resendVerification();

    expect(verificationServiceMock.resendVerification).toHaveBeenCalledWith('jordan@example.com');
    expect(toastServiceMock.error).toHaveBeenCalledWith('Rate limit exceeded');
    expect(component.isResending()).toBe(false);
  });

  it('should call appStore.dismissVerificationBanner when dismiss is clicked', () => {
    component.dismiss();
    expect(appStoreMock.dismissVerificationBanner).toHaveBeenCalled();
  });
});
