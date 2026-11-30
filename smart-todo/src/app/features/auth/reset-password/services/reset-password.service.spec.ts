import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { HttpService } from '@core';
import { ResetPasswordService } from './reset-password.service';

describe('ResetPasswordService', () => {
  let service: ResetPasswordService;
  let httpMock: { post: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    httpMock = { post: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        ResetPasswordService,
        { provide: HttpService, useValue: httpMock },
      ],
    });

    service = TestBed.inject(ResetPasswordService);
  });

  it('should call http.post with correct payload and endpoint', () => {
    const payload = { token: 'sample-token', newPassword: 'new-secret-password-123' };
    httpMock.post.mockReturnValue(of({ success: true, data: { message: 'Reset successful' } }));

    service.resetPassword(payload).subscribe((res) => {
      expect(res.data.message).toBe('Reset successful');
    });

    expect(httpMock.post).toHaveBeenCalledWith('/api/v1/auth/reset-password', payload);
  });
});
