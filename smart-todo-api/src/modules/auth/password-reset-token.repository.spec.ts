import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PasswordResetTokenRepository } from './password-reset-token.repository.js';
import { PrismaService } from '../../prisma/prisma.service.js';

describe('PasswordResetTokenRepository', () => {
  let repository: PasswordResetTokenRepository;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      passwordResetToken: {
        create: vi.fn(),
        findFirst: vi.fn(),
        deleteMany: vi.fn(),
        delete: vi.fn(),
      },
      user: {
        update: vi.fn(),
      },
      refreshToken: {
        updateMany: vi.fn(),
      },
      $transaction: vi.fn(),
    };

    repository = new PasswordResetTokenRepository(mockPrisma as PrismaService);
  });

  it('should create a password reset token', async () => {
    const expiresAt = new Date(Date.now() + 3600000);
    const mockCreated = {
      id: 'rst-123',
      userId: 'user-1',
      expiresAt,
      createdAt: new Date(),
    };

    mockPrisma.passwordResetToken.create.mockResolvedValue(mockCreated);

    const result = await repository.createToken('user-1', 'hash-xyz', expiresAt);

    expect(result).toEqual(mockCreated);
    expect(mockPrisma.passwordResetToken.create).toHaveBeenCalledWith({
      data: {
        userId: 'user-1',
        tokenHash: 'hash-xyz',
        expiresAt,
      },
      select: {
        id: true,
        userId: true,
        expiresAt: true,
        createdAt: true,
      },
    });
  });

  it('should find a valid unexpired token by hash', async () => {
    const mockToken = {
      id: 'rst-123',
      userId: 'user-1',
      tokenHash: 'hash-xyz',
      expiresAt: new Date(Date.now() + 10000),
      createdAt: new Date(),
      user: {
        id: 'user-1',
        email: 'user@example.com',
        name: 'Alex',
      },
    };

    mockPrisma.passwordResetToken.findFirst.mockResolvedValue(mockToken);

    const result = await repository.findValidToken('hash-xyz');

    expect(result).toEqual(mockToken);
    expect(mockPrisma.passwordResetToken.findFirst).toHaveBeenCalledWith({
      where: {
        tokenHash: 'hash-xyz',
        expiresAt: {
          gt: expect.any(Date),
        },
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
          },
        },
      },
    });
  });

  it('should delete existing tokens by user ID', async () => {
    mockPrisma.passwordResetToken.deleteMany.mockResolvedValue({ count: 2 });

    const result = await repository.deleteTokensByUserId('user-1');

    expect(result).toEqual({ count: 2 });
    expect(mockPrisma.passwordResetToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
    });
  });

  it('should delete a token by its primary key ID', async () => {
    mockPrisma.passwordResetToken.delete.mockResolvedValue({ id: 'rst-123' });

    await repository.deleteTokenById('rst-123');

    expect(mockPrisma.passwordResetToken.delete).toHaveBeenCalledWith({
      where: { id: 'rst-123' },
    });
  });

  it('should delete expired tokens', async () => {
    mockPrisma.passwordResetToken.deleteMany.mockResolvedValue({ count: 5 });

    const result = await repository.deleteExpiredTokens();

    expect(result).toEqual({ count: 5 });
    expect(mockPrisma.passwordResetToken.deleteMany).toHaveBeenCalledWith({
      where: {
        expiresAt: {
          lt: expect.any(Date),
        },
      },
    });
  });

  it('should reset user password, consume token, and revoke active sessions in a transaction', async () => {
    mockPrisma.$transaction.mockImplementation(async (ops: any[]) => Promise.all(ops));

    await repository.resetUserPasswordAndRevokeSessions('user-1', 'tok-abc', 'new-hash-456');

    expect(mockPrisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: {
        passwordHash: 'new-hash-456',
        isEmailVerified: true,
        emailVerifiedAt: expect.any(Date),
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });
    expect(mockPrisma.passwordResetToken.delete).toHaveBeenCalledWith({
      where: { id: 'tok-abc' },
    });
    expect(mockPrisma.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(mockPrisma.$transaction).toHaveBeenCalled();
  });
});
