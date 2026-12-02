import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PendingRegistrationRepository } from './pending-registration.repository.js';
import { PrismaService } from '../../prisma/prisma.service.js';

describe('PendingRegistrationRepository', () => {
  let repository: PendingRegistrationRepository;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      pendingRegistration: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        upsert: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
        deleteMany: vi.fn(),
      },
    };

    repository = new PendingRegistrationRepository(mockPrisma as PrismaService);
  });

  it('should find a pending registration by email', async () => {
    const mockRecord = { id: 'pending-1', email: 'user@example.com' };
    mockPrisma.pendingRegistration.findUnique.mockResolvedValue(mockRecord);

    const result = await repository.findByEmail('user@example.com');

    expect(result).toEqual(mockRecord);
    expect(mockPrisma.pendingRegistration.findUnique).toHaveBeenCalledWith({
      where: { email: 'user@example.com' },
    });
  });

  it('should find a valid unexpired pending registration by tokenHash', async () => {
    const mockRecord = { id: 'pending-1', tokenHash: 'hash-123' };
    mockPrisma.pendingRegistration.findFirst.mockResolvedValue(mockRecord);

    const result = await repository.findValidByTokenHash('hash-123');

    expect(result).toEqual(mockRecord);
    expect(mockPrisma.pendingRegistration.findFirst).toHaveBeenCalledWith({
      where: {
        tokenHash: 'hash-123',
        expiresAt: {
          gt: expect.any(Date),
        },
      },
    });
  });

  it('should upsert a pending registration overwriting existing unverified signup details', async () => {
    const expiresAt = new Date(Date.now() + 86_400_000);
    const input = {
      name: 'Jordan',
      lastName: 'Davis',
      email: 'jordan@example.com',
      passwordHash: 'argon2-hash',
      tokenHash: 'token-hash-1',
      expiresAt,
      attempts: 2,
      cooldownUntil: null,
    };
    const mockUpserted = { id: 'pending-1', ...input };
    mockPrisma.pendingRegistration.upsert.mockResolvedValue(mockUpserted);

    const result = await repository.upsertPending(input);

    expect(result).toEqual(mockUpserted);
    expect(mockPrisma.pendingRegistration.upsert).toHaveBeenCalledWith({
      where: { email: 'jordan@example.com' },
      create: input,
      update: {
        name: input.name,
        lastName: input.lastName,
        passwordHash: input.passwordHash,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
        attempts: input.attempts,
        cooldownUntil: input.cooldownUntil,
      },
    });
  });

  it('should update tokenHash, expiration, attempts, and cooldownUntil', async () => {
    const expiresAt = new Date(Date.now() + 86_400_000);
    const cooldownUntil = new Date(Date.now() + 300_000);
    const updateData = {
      tokenHash: 'rotated-hash',
      expiresAt,
      attempts: 3,
      cooldownUntil,
    };
    const mockUpdated = { id: 'pending-1', ...updateData };
    mockPrisma.pendingRegistration.update.mockResolvedValue(mockUpdated);

    const result = await repository.updateTokenAndCooldown('pending-1', updateData);

    expect(result).toEqual(mockUpdated);
    expect(mockPrisma.pendingRegistration.update).toHaveBeenCalledWith({
      where: { id: 'pending-1' },
      data: updateData,
    });
  });

  it('should delete a pending registration by ID', async () => {
    mockPrisma.pendingRegistration.delete.mockResolvedValue({ id: 'pending-1' });

    await repository.deleteById('pending-1');

    expect(mockPrisma.pendingRegistration.delete).toHaveBeenCalledWith({
      where: { id: 'pending-1' },
    });
  });

  it('should delete pending registrations by email', async () => {
    mockPrisma.pendingRegistration.deleteMany.mockResolvedValue({ count: 1 });

    const result = await repository.deleteByEmail('jordan@example.com');

    expect(result).toEqual({ count: 1 });
    expect(mockPrisma.pendingRegistration.deleteMany).toHaveBeenCalledWith({
      where: { email: 'jordan@example.com' },
    });
  });
});
