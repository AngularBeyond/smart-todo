import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

export interface TwoFactorCodeRecord {
  id: string;
  userId: string;
  codeHash: string;
  attempts: number;
  expiresAt: Date;
  createdAt: Date;
  user?: {
    id: string;
    email: string;
    name: string;
  };
}

@Injectable()
export class TwoFactorCodeRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createCode(
    userId: string,
    codeHash: string,
    expiresAt: Date,
  ): Promise<{ id: string; userId: string; expiresAt: Date; createdAt: Date }> {
    // Clean up existing codes for this user before generating a new one
    await this.prisma.twoFactorCode.deleteMany({
      where: { userId },
    });

    return this.prisma.twoFactorCode.create({
      data: {
        userId,
        codeHash,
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
  }

  async findActiveCodeByUserId(userId: string): Promise<TwoFactorCodeRecord | null> {
    return this.prisma.twoFactorCode.findFirst({
      where: {
        userId,
        expiresAt: {
          gt: new Date(),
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
  }

  async incrementAttempts(id: string): Promise<TwoFactorCodeRecord> {
    return this.prisma.twoFactorCode.update({
      where: { id },
      data: {
        attempts: {
          increment: 1,
        },
      },
    });
  }

  async deleteCodeById(id: string): Promise<void> {
    await this.prisma.twoFactorCode.delete({
      where: { id },
    });
  }

  async deleteCodesByUserId(userId: string): Promise<{ count: number }> {
    return this.prisma.twoFactorCode.deleteMany({
      where: { userId },
    });
  }
}
