import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiResponse, HttpService } from '@core';
import {
  ResendTwoFactorRequest,
  ResendTwoFactorResponse,
  VerifyTwoFactorRequest,
  VerifyTwoFactorResponse,
} from '../models';

@Injectable({
  providedIn: 'root',
})
export class TwoFactorService {
  private readonly http = inject(HttpService);

  verifyTwoFactor(request: VerifyTwoFactorRequest): Observable<ApiResponse<VerifyTwoFactorResponse>> {
    return this.http.post<VerifyTwoFactorResponse>('/api/v1/auth/verify-2fa', request);
  }

  resendTwoFactor(request: ResendTwoFactorRequest): Observable<ApiResponse<ResendTwoFactorResponse>> {
    return this.http.post<ResendTwoFactorResponse>('/api/v1/auth/resend-2fa', request);
  }
}
