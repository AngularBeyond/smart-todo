# ADR-008: Defense-in-Depth Rate Limiting and 30-Minute Timed Account Lockout

## Status
Accepted (Extends [ADR-001](./ADR-001-configurable-multi-tier-rate-limiting.md))

## Date
2026-11-30

## Context
In [ADR-001](./ADR-001-configurable-multi-tier-rate-limiting.md), Smart TODO introduced configurable IP-based multi-tier HTTP rate limiting (`AppThrottlerGuard` with `default`, `auth`, and `refresh` tiers) backed by `@nestjs/throttler` in-memory storage.

As Phase 2 added transactional email workflows (AWS SES), email verification, self-service password reset, and Two-Factor Authentication (2FA) via 6-digit email OTPs — alongside serverless staging deployments on Vercel — several security gaps emerged that IP-based in-memory throttling alone cannot close:

1. **Serverless Cold Starts & Distributed Attacks**: In-memory IP throttler counters reset whenever a serverless function cold-starts or scales horizontally, and can be bypassed by rotating source IP addresses (botnets / proxy pools) targeting a single user account.
2. **High-Headroom Auth Tier Limit**: `THROTTLE_AUTH_LIMIT` defaults to `40` requests per minute to keep development and E2E suites smooth. Relying solely on IP throttling leaves individual accounts exposed to repeated password guessing or 6-digit OTP brute-forcing across multiple sessions.
3. **Session-Only OTP Invalidation Was Bypassable**: Deleting an OTP after 5 failed attempts without locking the underlying account allowed an attacker with a compromised password to immediately restart `/login`, request a fresh 6-digit code, and repeat indefinitely.
4. **Transactional Email Abuse (SES Quota & Inbox Flooding)**: Unbounded 2FA resend requests could spam users' inboxes and exhaust AWS SES sending limits.

## Decision
We adopted a **three-layer, defense-in-depth rate limiting and brute-force protection model** that extends `ADR-001` with persistent, database-backed account-level controls:

### 1. Layer 1: Configurable IP-Based HTTP Throttling (Retained from ADR-001)
- `AppThrottlerGuard` remains registered globally via `APP_GUARD`, protecting all routes at the HTTP edge before controller logic or database queries run.
- All Phase 2 authentication routes (`verify-2fa`, `resend-2fa`, `verify-email`, `resend-verification`, `forgot-password`, `reset-password`) are decorated with `@Throttle({ auth: ... })`, while `refresh` uses the `refresh` tier and CRUD/profile endpoints use the `default` tier.

### 2. Layer 2: Database-Backed 30-Minute Timed Account Lockout
- Added two columns to the `users` table via incremental Prisma migration (`20261201024350_add_account_lockout`):
  - `failed_login_attempts` (`INT NOT NULL DEFAULT 0`)
  - `locked_until` (`DATETIME(3) NULL`)
- Defined centralized constants in `AuthService`:
  - `MAX_FAILED_LOGIN_ATTEMPTS = 5`
  - `ACCOUNT_LOCKOUT_DURATION_MINUTES = 30`
- Enforced `assertAccountNotLocked()` before credential or OTP verification across:
  - `POST /api/v1/auth/login`
  - `PATCH /api/v1/auth/change-password`
  - `POST /api/v1/auth/verify-2fa`
  - `POST /api/v1/auth/resend-2fa`
- **Lockout Triggers**:
  - **Login & Change-Password failures**: Each wrong password (or wrong current password in `change-password`) increments `failed_login_attempts`. On the 5th consecutive failure, the service sets `locked_until = now + 30 minutes`, resets `failed_login_attempts = 0`, and responds with HTTP `429 Too Many Requests`.
  - **2FA OTP failures**: On the 5th invalid OTP (`MAX_ATTEMPTS_EXCEEDED`), the OTP record is deleted, `locked_until = now + 30 minutes` is persisted on the `User` row, and HTTP `429 Too Many Requests` is returned.
- **Lockout Responses & Recovery**:
  - While `locked_until > now`, all login, 2FA verification, and 2FA resend requests are rejected immediately with HTTP `429` and the exact remaining lockout duration in minutes.
  - Successful authentication resets `failed_login_attempts = 0` and `locked_until = null`.
  - Completing a verified email password reset (`PasswordResetTokenRepository.resetUserPasswordAndRevokeSessions`) atomically clears `failed_login_attempts` and `locked_until` so legitimate account owners can recover immediately without waiting 30 minutes.
- **Frontend Alignment**:
  - `LoginStore` displays the server's `429` lockout message directly in the sign-in alert.
  - `TwoFactorStore` sets `attemptsRemaining = 0` immediately on HTTP `429` / lockout responses, disabling OTP inputs and displaying the 30-minute lockout notice on `VerifyPage`.

### 3. Layer 3: Per-Token Brute-Force Ceiling & Email Resend Cooldown
- Each 2FA OTP is hashed with Argon2id, expires after **10 minutes** (`OTP_TTL_MINUTES = 10`), is deleted immediately after single-use consumption, and allows at most **5 attempts** (`MAX_2FA_ATTEMPTS = 5`).
- `POST /api/v1/auth/resend-2fa` enforces a database-backed **60-second cooldown** based on the active code's `createdAt` timestamp, returning HTTP `429` with the exact remaining seconds to protect AWS SES quotas and user inboxes.

## Alternatives Considered

### Alternative 1: Rely Solely on `@nestjs/throttler` IP Rate Limiting
- **Pros**: No database schema migration or extra user-row updates.
- **Cons**: In-memory counters do not persist across serverless cold starts or multi-instance deployments, and attackers can bypass IP limits using rotating proxies against one target email.
- **Rejected**: Insufficient protection for credential stuffing and 2FA brute-force attacks.

### Alternative 2: Store Lockout Counters in Redis Only
- **Pros**: Fast TTL-based key expiration without adding columns to `users`.
- **Cons**: Introduces a separate Redis infrastructure dependency for local dev, E2E containers, Vercel staging, and Hostinger production — disproportionate operational complexity for Smart TODO's modular monolith architecture.
- **Rejected**: MySQL / TiDB is already queried during `login`, `verifyTwoFactor`, and `resendTwoFactor`, making `users.locked_until` zero-infrastructure and transactional.

### Alternative 3: Permanent Lockout Requiring Manual Admin Unlock
- **Pros**: Maximum resistance against persistent attackers.
- **Cons**: Smart TODO is a self-service application without an admin support portal; permanent lockouts turn automated attacks into permanent Denial of Service against legitimate users.
- **Rejected**: A 30-minute timed lockout paired with self-service email password reset recovery balances strong brute-force deterrence with uninterrupted user self-recovery.

### Alternative 4: Keep Session-Only OTP Invalidation Without Account Lockout
- **Pros**: Zero impact on `/login`.
- **Cons**: An attacker who obtains a user's password could trigger unlimited new 6-digit OTPs (5 guesses per login cycle) while flooding the user's inbox with 2FA emails.
- **Rejected**: Fails to enforce a real brute-force boundary across login attempts.

## Consequences

### Positive
- **Serverless & Multi-IP Resilience**: Account lockouts and 2FA resend cooldowns persist in MySQL/TiDB, remaining effective across Vercel cold starts, restarts, and rotating client IPs.
- **True Brute-Force Protection**: Both password guessing and 2FA OTP guessing are bounded to 5 consecutive failures followed by a hard 30-minute lockout.
- **Self-Service Recovery**: Legitimate users locked out by an attacker (or forgotten passwords) can immediately unlock their account by completing the email-verified password reset flow.
- **SES Quota Protection**: Locked accounts cannot trigger `resend-2fa`, and active sessions are bounded by a 60-second resend cooldown.
- **Full Test Coverage**: Lockout triggers, remaining-time messages, password-reset unlocking, and frontend `429` lockout states are covered by unit tests in `auth.service.spec.ts`, `password-reset-token.repository.spec.ts`, and `two-factor.store.spec.ts`.

### Trade-offs / Considerations
- **Account Enumeration / Lockout Griefing**: Returning a specific HTTP `429` lockout message discloses that an account exists after 5 consecutive failures, and an attacker knowing a user's email can trigger a 30-minute login lock. This is mitigated by allowing immediate recovery via verified email password reset.
- **Database Write on Failed Logins**: Failed password attempts perform an extra `UPDATE users SET failed_login_attempts = ...` query; Layer 1 IP throttling (`AppThrottlerGuard`) bounds request volume before it reaches the database.
- **Per-Route Auth Tier Override**: Because `AppThrottlerGuard` resolves all `throttler.name === 'auth'` handlers using `THROTTLE_AUTH_LIMIT`, tightening individual Phase 2 endpoints (e.g., `forgot-password` at 5 req/min independently from `login` at 40 req/min) in the future will require adding a dedicated named tier (such as `email` or `sensitive`) to `AppThrottlerGuard`.
