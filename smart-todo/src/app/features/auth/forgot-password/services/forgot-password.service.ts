import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiResponse, HttpService } from '@core';
import { ForgotPasswordResponse } from '../models/forgot-password.model';

@Injectable({
  providedIn: 'root',
})
export class ForgotPasswordService {
  private readonly http = inject(HttpService);

  requestPasswordReset(email: string): Observable<ApiResponse<ForgotPasswordResponse>> {
    return this.http.post<ForgotPasswordResponse>('/api/v1/auth/forgot-password', { email });
  }
}
