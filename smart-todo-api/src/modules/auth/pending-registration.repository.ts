import { Injectable } from '@nestjs/common';
import type { PendingRegistration } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service.js';

export interface UpsertPendingRegistrationData {
  name: string;
  lastName: string;
  email: string;
  passwordHash: string;
  tokenHash: string;
  expiresAt: Date;
  attempts: number;
  cooldownUntil: Date | null;
}

export interface UpdatePendingTokenData {
  tokenHash: string;
  expiresAt: Date;
  attempts: number;
  cooldownUntil: Date | null;
}

@Injectable()
export class PendingRegistrationRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByEmail(email: string): Promise<PendingRegistration | null> {
    return this.prisma.pendingRegistration.findUnique({
      where: { email },
    });
  }

  async findValidByTokenHash(tokenHash: string): Promise<PendingRegistration | null> {
    return this.prisma.pendingRegistration.findFirst({
      where: {
        tokenHash,
        expiresAt: {
          gt: new Date(),
        },
      },
    });
  }

  async upsertPending(data: UpsertPendingRegistrationData): Promise<PendingRegistration> {
    return this.prisma.pendingRegistration.upsert({
      where: { email: data.email },
      create: data,
      update: {
        name: data.name,
        lastName: data.lastName,
        passwordHash: data.passwordHash,
        tokenHash: data.tokenHash,
        expiresAt: data.expiresAt,
        attempts: data.attempts,
        cooldownUntil: data.cooldownUntil,
      },
    });
  }

  async updateTokenAndCooldown(
    id: string,
    data: UpdatePendingTokenData,
  ): Promise<PendingRegistration> {
    return this.prisma.pendingRegistration.update({
      where: { id },
      data,
    });
  }

  async deleteById(id: string): Promise<void> {
    await this.prisma.pendingRegistration.delete({
      where: { id },
    });
  }

  async deleteByEmail(email: string): Promise<{ count: number }> {
    return this.prisma.pendingRegistration.deleteMany({
      where: { email },
    });
  }
}
