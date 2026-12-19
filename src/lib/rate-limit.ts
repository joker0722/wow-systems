import { prisma } from "@/lib/prisma";

export const MAX_FAILED_ATTEMPTS_PER_MINUTE = 10;
export const WINDOW_MS = 60 * 1000; // 1 minuto

const LOCK_DURATIONS_MS = {
  1: 1 * 60 * 60 * 1000, // 1 hora (1ª violação)
  2: 4 * 60 * 60 * 1000, // 4 horas (2ª violação)
  3: 24 * 60 * 60 * 1000, // 24 horas (3ª+ violação)
} as const;

export type RateLimitStatus = {
  ip: string;
  blocked: boolean;
  failedAttempts: number;
  remainingAttempts: number;
  strikeCount: number;
  lockedUntil: string | null;
  remainingSeconds: number;
};

function getLockDurationMs(strikeCount: number): number {
  if (strikeCount <= 1) return LOCK_DURATIONS_MS[1];
  if (strikeCount === 2) return LOCK_DURATIONS_MS[2];
  return LOCK_DURATIONS_MS[3];
}

export async function getIpRateLimitStatus(ip: string): Promise<RateLimitStatus> {
  const now = new Date();
  const record = await prisma.ipRateLimit.findUnique({ where: { ip } });

  if (!record) {
    return {
      ip,
      blocked: false,
      failedAttempts: 0,
      remainingAttempts: MAX_FAILED_ATTEMPTS_PER_MINUTE,
      strikeCount: 0,
      lockedUntil: null,
      remainingSeconds: 0,
    };
  }

  if (record.lockedUntil && record.lockedUntil > now) {
    const remainingSeconds = Math.max(
      1,
      Math.ceil((record.lockedUntil.getTime() - now.getTime()) / 1000)
    );
    return {
      ip,
      blocked: true,
      failedAttempts: record.failedAttempts,
      remainingAttempts: 0,
      strikeCount: record.strikeCount,
      lockedUntil: record.lockedUntil.toISOString(),
      remainingSeconds,
    };
  }

  // Verifica se a janela de 1 minuto expirou
  const windowExpired = now.getTime() - record.windowStart.getTime() >= WINDOW_MS;
  const effectiveAttempts = windowExpired ? 0 : record.failedAttempts;

  return {
    ip,
    blocked: false,
    failedAttempts: effectiveAttempts,
    remainingAttempts: Math.max(0, MAX_FAILED_ATTEMPTS_PER_MINUTE - effectiveAttempts),
    strikeCount: record.strikeCount,
    lockedUntil: null,
    remainingSeconds: 0,
  };
}

export async function registerFailedLoginAttempt(
  ip: string,
  userAgent: string | null
): Promise<RateLimitStatus> {
  const now = new Date();

  const updated = await prisma.$transaction(async (tx) => {
    await tx.loginAttempt.create({
      data: {
        ip,
        success: false,
        userAgent: userAgent?.slice(0, 250) ?? null,
      },
    });

    const existing = await tx.ipRateLimit.findUnique({ where: { ip } });

    if (!existing) {
      return tx.ipRateLimit.create({
        data: {
          ip,
          failedAttempts: 1,
          windowStart: now,
          lockedUntil: null,
          strikeCount: 0,
        },
      });
    }

    // Se já está bloqueado, mantém bloqueio atual
    if (existing.lockedUntil && existing.lockedUntil > now) {
      return existing;
    }

    const windowExpired = now.getTime() - existing.windowStart.getTime() >= WINDOW_MS;
    const nextAttempts = windowExpired ? 1 : existing.failedAttempts + 1;
    const nextWindowStart = windowExpired ? now : existing.windowStart;

    if (nextAttempts >= MAX_FAILED_ATTEMPTS_PER_MINUTE) {
      const nextStrike = existing.strikeCount + 1;
      const lockDuration = getLockDurationMs(nextStrike);
      const lockedUntil = new Date(now.getTime() + lockDuration);

      return tx.ipRateLimit.update({
        where: { ip },
        data: {
          failedAttempts: 0,
          windowStart: now,
          lockedUntil,
          strikeCount: nextStrike,
        },
      });
    }

    return tx.ipRateLimit.update({
      where: { ip },
      data: {
        failedAttempts: nextAttempts,
        windowStart: nextWindowStart,
        lockedUntil: null,
      },
    });
  });

  if (updated.lockedUntil && updated.lockedUntil > now) {
    return {
      ip,
      blocked: true,
      failedAttempts: MAX_FAILED_ATTEMPTS_PER_MINUTE,
      remainingAttempts: 0,
      strikeCount: updated.strikeCount,
      lockedUntil: updated.lockedUntil.toISOString(),
      remainingSeconds: Math.max(
        1,
        Math.ceil((updated.lockedUntil.getTime() - now.getTime()) / 1000)
      ),
    };
  }

  return {
    ip,
    blocked: false,
    failedAttempts: updated.failedAttempts,
    remainingAttempts: Math.max(0, MAX_FAILED_ATTEMPTS_PER_MINUTE - updated.failedAttempts),
    strikeCount: updated.strikeCount,
    lockedUntil: null,
    remainingSeconds: 0,
  };
}

export async function registerSuccessfulLogin(
  ip: string,
  userId: string,
  userAgent: string | null
): Promise<void> {
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.loginAttempt.create({
      data: {
        ip,
        success: true,
        userId,
        userAgent: userAgent?.slice(0, 250) ?? null,
      },
    });

    await tx.ipRateLimit.upsert({
      where: { ip },
      update: {
        failedAttempts: 0,
        windowStart: now,
        lockedUntil: null,
      },
      create: {
        ip,
        failedAttempts: 0,
        windowStart: now,
        lockedUntil: null,
        strikeCount: 0,
      },
    });
  });
}

export async function unlockIpByAdmin(ip: string): Promise<void> {
  await prisma.ipRateLimit.upsert({
    where: { ip },
    update: {
      failedAttempts: 0,
      lockedUntil: null,
      strikeCount: 0,
      windowStart: new Date(),
    },
    create: {
      ip,
      failedAttempts: 0,
      lockedUntil: null,
      strikeCount: 0,
      windowStart: new Date(),
    },
  });
}
