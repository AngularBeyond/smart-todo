import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiResponse, HttpService } from '@core';
import {
  VerifyEmailRequest,
  VerifyEmailResponse,
  ResendVerificationRequest,
  ResendVerificationResponse,
} from '../models';

@Injectable({
  providedIn: 'root',
})
export class VerifyEmailService {
  private readonly http = inject(HttpService);

  verifyEmail(token: string): Observable<ApiResponse<VerifyEmailResponse>> {
    const payload: VerifyEmailRequest = { token };
    return this.http.post<VerifyEmailResponse>('/api/v1/auth/verify-email', payload);
  }

  resendVerification(email: string): Observable<ApiResponse<ResendVerificationResponse>> {
    const payload: ResendVerificationRequest = { email };
    return this.http.post<ResendVerificationResponse>('/api/v1/auth/resend-verification', payload);
  }
}
