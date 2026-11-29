import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { HttpService } from '../http/http.service';
import { VerificationService } from './verification.service';

describe('VerificationService', () => {
  let service: VerificationService;
  let httpMock: {
    post: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    httpMock = {
      post: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        VerificationService,
        { provide: HttpService, useValue: httpMock },
      ],
    });

    service = TestBed.inject(VerificationService);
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
