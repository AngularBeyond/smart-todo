import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { HttpService } from '@core';
import { VerifyEmailService } from './verify-email.service';

describe('VerifyEmailService', () => {
  let service: VerifyEmailService;
  let httpMock: {
    post: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    httpMock = {
      post: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        VerifyEmailService,
        { provide: HttpService, useValue: httpMock },
      ],
    });

    service = TestBed.inject(VerifyEmailService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should call POST /api/v1/auth/verify-email with token payload', () => {
    const mockResponse = { success: true, data: { message: 'Verified' } };
    httpMock.post.mockReturnValue(of(mockResponse));

    service.verifyEmail('abc123token').subscribe((res) => {
      expect(res).toEqual(mockResponse);
    });

    expect(httpMock.post).toHaveBeenCalledWith('/api/v1/auth/verify-email', {
      token: 'abc123token',
    });
  });

  it('should call POST /api/v1/auth/resend-verification with email payload', () => {
    const mockResponse = { success: true, data: { message: 'Resent' } };
    httpMock.post.mockReturnValue(of(mockResponse));

    service.resendVerification('test@example.com').subscribe((res) => {
      expect(res).toEqual(mockResponse);
    });

    expect(httpMock.post).toHaveBeenCalledWith('/api/v1/auth/resend-verification', {
      email: 'test@example.com',
    });
  });
});
