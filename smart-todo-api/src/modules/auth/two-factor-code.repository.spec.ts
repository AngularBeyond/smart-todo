import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TwoFactorCodeRepository } from './two-factor-code.repository.js';
import { PrismaService } from '../../prisma/prisma.service.js';

describe('TwoFactorCodeRepository', () => {
  let repository: TwoFactorCodeRepository;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      twoFactorCode: {
        create: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
        deleteMany: vi.fn(),
      },
    };

    repository = new TwoFactorCodeRepository(mockPrisma as PrismaService);
  });

  it('should clean up old codes and create a new two-factor code', async () => {
    const expiresAt = new Date(Date.now() + 600000);
    const mockCreated = {
      id: '2fa-123',
      userId: 'user-1',
      expiresAt,
      createdAt: new Date(),
    };

    mockPrisma.twoFactorCode.deleteMany.mockResolvedValue({ count: 1 });
    mockPrisma.twoFactorCode.create.mockResolvedValue(mockCreated);

    const result = await repository.createCode('user-1', 'argon2-hash-xyz', expiresAt);

    expect(mockPrisma.twoFactorCode.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
    });
    expect(mockPrisma.twoFactorCode.create).toHaveBeenCalledWith({
      data: {
        userId: 'user-1',
        codeHash: 'argon2-hash-xyz',
        expiresAt,
        attempts: 0,
      },
      select: {
        id: true,
        userId: true,
        expiresAt: true,
        createdAt: true,
      },
    });
    expect(result).toEqual(mockCreated);
  });

  it('should find active code by userId', async () => {
    const mockRecord = {
      id: '2fa-123',
      userId: 'user-1',
      codeHash: 'argon2-hash-xyz',
      attempts: 1,
      expiresAt: new Date(Date.now() + 500000),
      createdAt: new Date(),
      user: {
        id: 'user-1',
        email: 'alex@example.com',
        name: 'Alex',
      },
    };

    mockPrisma.twoFactorCode.findFirst.mockResolvedValue(mockRecord);

    const result = await repository.findActiveCodeByUserId('user-1');

    expect(result).toEqual(mockRecord);
    expect(mockPrisma.twoFactorCode.findFirst).toHaveBeenCalledWith({
      where: {
        userId: 'user-1',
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

  it('should increment attempts on code', async () => {
    const updatedRecord = {
      id: '2fa-123',
      userId: 'user-1',
      codeHash: 'hash',
      attempts: 2,
      expiresAt: new Date(),
      createdAt: new Date(),
    };

    mockPrisma.twoFactorCode.update.mockResolvedValue(updatedRecord);

    const result = await repository.incrementAttempts('2fa-123');

    expect(result.attempts).toBe(2);
    expect(mockPrisma.twoFactorCode.update).toHaveBeenCalledWith({
      where: { id: '2fa-123' },
      data: {
        attempts: {
          increment: 1,
        },
      },
    });
  });

  it('should delete code by id', async () => {
    mockPrisma.twoFactorCode.delete.mockResolvedValue({ id: '2fa-123' });

    await repository.deleteCodeById('2fa-123');

    expect(mockPrisma.twoFactorCode.delete).toHaveBeenCalledWith({
      where: { id: '2fa-123' },
    });
  });

  it('should delete codes by userId', async () => {
    mockPrisma.twoFactorCode.deleteMany.mockResolvedValue({ count: 2 });

    const result = await repository.deleteCodesByUserId('user-1');

    expect(result).toEqual({ count: 2 });
    expect(mockPrisma.twoFactorCode.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
    });
  });
});
