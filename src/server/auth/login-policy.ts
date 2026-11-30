/**
 * Reglas puras del límite de intentos de ingreso.
 * 5 intentos fallidos seguidos bloquean la cuenta 15 minutos.
 */
export const MAX_FAILED_LOGINS = 5;
export const LOCK_MINUTES = 15;

export function isLocked(lockedUntil: Date | null, now: Date): boolean {
  return lockedUntil !== null && lockedUntil.getTime() > now.getTime();
}

export function minutesLeft(lockedUntil: Date, now: Date): number {
  return Math.max(1, Math.ceil((lockedUntil.getTime() - now.getTime()) / 60_000));
}

/** Calcula el nuevo estado después de un intento fallido. */
export function registerFailure(
  failedLoginCount: number,
  now: Date,
): { failedLoginCount: number; lockedUntil: Date | null } {
  const next = failedLoginCount + 1;
  if (next >= MAX_FAILED_LOGINS) {
    return { failedLoginCount: 0, lockedUntil: new Date(now.getTime() + LOCK_MINUTES * 60_000) };
  }
  return { failedLoginCount: next, lockedUntil: null };
}

/** true si la sesión estuvo quieta más tiempo que el permitido por el negocio. */
export function isSessionIdle(lastActivity: Date, timeoutMinutes: number, now: Date): boolean {
  return now.getTime() - lastActivity.getTime() > timeoutMinutes * 60_000;
}
