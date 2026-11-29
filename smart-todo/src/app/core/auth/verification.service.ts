import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiResponse } from '../http/api-response.model';
import { HttpService } from '../http/http.service';

export interface VerifyEmailResponse {
  message: string;
}

export interface ResendVerificationResponse {
  message: string;
}

@Injectable({
  providedIn: 'root',
})
export class VerificationService {
  private readonly http = inject(HttpService);

  verifyEmail(token: string): Observable<ApiResponse<VerifyEmailResponse>> {
    return this.http.post<VerifyEmailResponse>('/api/v1/auth/verify-email', { token });
  }

  resendVerification(email: string): Observable<ApiResponse<ResendVerificationResponse>> {
    return this.http.post<ResendVerificationResponse>('/api/v1/auth/resend-verification', { email });
  }
}
