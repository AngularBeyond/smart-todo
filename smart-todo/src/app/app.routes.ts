import { Routes } from '@angular/router';
import { authGuard, guestGuard, twoFactorPendingGuard } from '@core';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('@layout').then((m) => m.FullScreenLayout),
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/auth/login/pages/login-page/login-page').then((m) => m.LoginPage),
      },
    ],
  },
  {
    path: 'signup',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('@layout').then((m) => m.FullScreenLayout),
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/auth/register/pages/register-page/register-page').then((m) => m.RegisterPage),
      },
    ],
  },
  {
    path: 'register',
    redirectTo: 'signup',
    pathMatch: 'full',
  },
  {
    path: 'forgot-password',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('@layout').then((m) => m.FullScreenLayout),
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/auth/forgot-password/pages/forgot-password-page/forgot-password-page').then(
            (m) => m.ForgotPasswordPage,
          ),
      },
    ],
  },
  {
    path: 'reset-password',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('@layout').then((m) => m.FullScreenLayout),
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/auth/reset-password/pages/reset-password-page/reset-password-page').then(
            (m) => m.ResetPasswordPage,
          ),
      },
    ],
  },
  {
    path: 'verify',
    canActivate: [twoFactorPendingGuard],
    loadComponent: () =>
      import('@layout').then((m) => m.FullScreenLayout),
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/auth/two-factor/pages/verify-page/verify-page').then(
            (m) => m.VerifyPage,
          ),
      },
    ],
  },
  {
    path: 'verify-email',
    loadComponent: () =>
      import('@layout').then((m) => m.FullScreenLayout),
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/auth/verify-email/pages/verify-email-page/verify-email-page').then(
            (m) => m.VerifyEmailPageComponent,
          ),
      },
    ],
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () =>
      import('@layout').then((m) => m.Main),
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () =>
          import('./features/todos/pages/todos-page/todos-page').then((m) => m.TodosPage),
      },
      {
        path: 'tasks',
        loadComponent: () =>
          import('./features/todos/pages/todos-page/todos-page').then((m) => m.TodosPage),
      },
      {
        path: 'settings',
        loadComponent: () =>
          import('./features/settings/pages/settings-page/settings-page').then((m) => m.SettingsPage),
      },
      {
        path: 'profile',
        loadComponent: () =>
          import('./features/profile/pages/profile-page/profile-page').then((m) => m.ProfilePage),
      },
      {
        path: 'about',
        loadComponent: () =>
          import('./features/about/pages/about-page/about-page.component').then((m) => m.AboutPageComponent),
      },
    ],
  },
  {
    path: '**',
    redirectTo: '',
  },
];
