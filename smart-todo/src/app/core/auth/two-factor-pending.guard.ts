import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AppStore } from '../store/app.store';

export const twoFactorPendingGuard: CanActivateFn = () => {
  const appStore = inject(AppStore);
  const router = inject(Router);

  if (!appStore.preAuthToken()) {
    return router.createUrlTree(['/login']);
  }

  return true;
};
