import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore - Loaded from API's generated Prisma Client
import { PrismaClient } from '../../../smart-todo-api/node_modules/@prisma/client/index.js';
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore - Loaded from API's @node-rs/argon2
import * as argon2 from '../../../smart-todo-api/node_modules/@node-rs/argon2/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let prisma: any = null;

function getE2EDatabaseUrl(): string {
  try {
    const envPath = path.resolve(__dirname, '../../.env.e2e');
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, 'utf-8');
      for (const line of content.split('\n')) {
        const trimmed = line.trim();
        if (trimmed.startsWith('DATABASE_URL=')) {
          let val = trimmed.slice('DATABASE_URL='.length).trim();
          if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1);
          }
          return val;
        }
      }
    }
  } catch {
    // Fallback
  }
  return 'mysql://smart_todo_user:smart_todo_pass@localhost:3307/smart_todo';
}

export function getE2EPrisma(): any {
  if (!prisma) {
    const databaseUrl = getE2EDatabaseUrl();
    process.env['DATABASE_URL'] = databaseUrl;
    prisma = new PrismaClient({
      datasources: {
        db: {
          url: databaseUrl,
        },
      },
    });
  }
  return prisma;
}

export async function createPendingVerificationToken(email: string): Promise<string> {
  const db = getE2EPrisma();
  const pending = await db.pendingRegistration.findUnique({
    where: { email },
  });

  if (!pending) {
    throw new Error(`PendingRegistration with email "${email}" not found in test database`);
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  await db.pendingRegistration.update({
    where: { email },
    data: {
      tokenHash,
      expiresAt,
    },
  });

  return rawToken;
}

export async function getPendingRegistration(email: string): Promise<{
  id: string;
  name: string;
  lastName: string;
  email: string;
  tokenHash: string;
  expiresAt: Date;
  attempts: number;
  cooldownUntil: Date | null;
} | null> {
  const db = getE2EPrisma();
  return db.pendingRegistration.findUnique({
    where: { email },
    select: {
      id: true,
      name: true,
      lastName: true,
      email: true,
      tokenHash: true,
      expiresAt: true,
      attempts: true,
      cooldownUntil: true,
    },
  });
}

export async function createVerificationTokenForUser(email: string): Promise<string> {
  const db = getE2EPrisma();
  const user = await db.user.findUnique({
    where: { email },
  });

  if (!user) {
    throw new Error(`User with email "${email}" not found in test database`);
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  // Clean up any existing tokens for this user first
  await db.emailVerificationToken.deleteMany({
    where: { userId: user.id },
  });

  await db.emailVerificationToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt,
    },
  });

  return rawToken;
}

export async function createPasswordResetTokenForUser(email: string, expired = false): Promise<string> {
  const db = getE2EPrisma();
  const user = await db.user.findUnique({
    where: { email },
  });

  if (!user) {
    throw new Error(`User with email "${email}" not found in test database`);
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = expired
    ? new Date(Date.now() - 60 * 60 * 1000) // 1 hour ago
    : new Date(Date.now() + 60 * 60 * 1000); // 1 hour in the future

  // Clean up any existing tokens for this user first
  await db.passwordResetToken.deleteMany({
    where: { userId: user.id },
  });

  await db.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt,
    },
  });

  return rawToken;
}

export async function getUserVerificationStatus(email: string): Promise<boolean> {
  const db = getE2EPrisma();
  const user = await db.user.findUnique({
    where: { email },
    select: { isEmailVerified: true },
  });
  return !!user?.isEmailVerified;
}

export async function setTwoFactorForUser(email: string, enabled: boolean): Promise<void> {
  const db = getE2EPrisma();
  await db.user.update({
    where: { email },
    data: { isTwoFactorEnabled: enabled },
  });
}

export async function createTwoFactorCodeForUser(email: string, code = '123456'): Promise<string> {
  const db = getE2EPrisma();
  const user = await db.user.findUnique({
    where: { email },
  });
  if (!user) {
    throw new Error(`User with email "${email}" not found in test database`);
  }

  const codeHash = await argon2.hash(code);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  await db.twoFactorCode.deleteMany({
    where: { userId: user.id },
  });

  await db.twoFactorCode.create({
    data: {
      userId: user.id,
      codeHash,
      attempts: 0,
      expiresAt,
    },
  });

  return code;
}

export async function getTwoFactorCodeAttempts(email: string): Promise<number> {
  const db = getE2EPrisma();
  const user = await db.user.findUnique({
    where: { email },
  });
  if (!user) return 0;

  const record = await db.twoFactorCode.findFirst({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
  });
  return record?.attempts ?? 0;
}

export async function expireTwoFactorCooldownForUser(email: string): Promise<void> {
  const db = getE2EPrisma();
  const user = await db.user.findUnique({
    where: { email },
  });
  if (!user) return;

  await db.twoFactorCode.updateMany({
    where: { userId: user.id },
    data: {
      createdAt: new Date(Date.now() - 65 * 1000),
    },
  });
}

export async function closeE2EDb(): Promise<void> {
  if (prisma) {
    await prisma.$disconnect();
    prisma = null;
  }
}
