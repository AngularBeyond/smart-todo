import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiResponse, HttpService } from '@core';
import { ResetPasswordRequest, ResetPasswordResponse } from '../models';

@Injectable({
  providedIn: 'root',
})
export class ResetPasswordService {
  private readonly http = inject(HttpService);

  resetPassword(payload: ResetPasswordRequest): Observable<ApiResponse<ResetPasswordResponse>> {
    return this.http.post<ResetPasswordResponse>('/api/v1/auth/reset-password', payload);
  }
}
