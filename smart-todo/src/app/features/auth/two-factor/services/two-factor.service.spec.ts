import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { HttpService } from '@core';
import { TwoFactorService } from './two-factor.service';
import {
  ResendTwoFactorRequest,
  ResendTwoFactorResponse,
  VerifyTwoFactorRequest,
  VerifyTwoFactorResponse,
} from '../models';

describe('TwoFactorService', () => {
  let service: TwoFactorService;
  let httpMock: {
    post: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    httpMock = {
      post: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        TwoFactorService,
        { provide: HttpService, useValue: httpMock },
      ],
    });

    service = TestBed.inject(TwoFactorService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('verifyTwoFactor', () => {
    it('should send POST request to /api/v1/auth/verify-2fa with code and preAuthToken', () => {
      const request: VerifyTwoFactorRequest = {
        preAuthToken: 'mock-token',
        code: '123456',
      };
      const mockResponse = {
        success: true,
        data: {
          accessToken: 'new-token',
          user: {
            id: 'u-1',
            name: 'John',
            lastName: 'Doe',
            email: 'john@example.com',
          },
        } as VerifyTwoFactorResponse,
      };
      httpMock.post.mockReturnValue(of(mockResponse));

      let result: unknown;
      service.verifyTwoFactor(request).subscribe((res) => {
        result = res;
      });

      expect(httpMock.post).toHaveBeenCalledWith('/api/v1/auth/verify-2fa', request);
      expect(result).toEqual(mockResponse);
    });
  });

  describe('resendTwoFactor', () => {
    it('should send POST request to /api/v1/auth/resend-2fa with preAuthToken', () => {
      const request: ResendTwoFactorRequest = {
        preAuthToken: 'mock-token',
      };
      const mockResponse = {
        success: true,
        data: {
          message: 'Verification code resent successfully.',
        } as ResendTwoFactorResponse,
      };
      httpMock.post.mockReturnValue(of(mockResponse));

      let result: unknown;
      service.resendTwoFactor(request).subscribe((res) => {
        result = res;
      });

      expect(httpMock.post).toHaveBeenCalledWith('/api/v1/auth/resend-2fa', request);
      expect(result).toEqual(mockResponse);
    });
  });
});
