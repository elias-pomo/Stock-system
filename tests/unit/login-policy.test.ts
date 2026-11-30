import { describe, expect, it } from "vitest";

import {
  isLocked,
  isSessionIdle,
  LOCK_MINUTES,
  MAX_FAILED_LOGINS,
  minutesLeft,
  registerFailure,
} from "@/server/auth/login-policy";

const now = new Date("2026-11-30T12:00:00Z");

describe("registerFailure", () => {
  it("suma intentos sin bloquear antes del límite", () => {
    expect(registerFailure(0, now)).toEqual({ failedLoginCount: 1, lockedUntil: null });
    expect(registerFailure(MAX_FAILED_LOGINS - 2, now).lockedUntil).toBeNull();
  });

  it("bloquea 15 minutos al llegar al quinto intento y reinicia el contador", () => {
    const result = registerFailure(MAX_FAILED_LOGINS - 1, now);
    expect(result.failedLoginCount).toBe(0);
    expect(result.lockedUntil?.getTime()).toBe(now.getTime() + LOCK_MINUTES * 60_000);
  });
});

describe("isLocked", () => {
  it("está bloqueado mientras no pase la hora de desbloqueo", () => {
    expect(isLocked(new Date(now.getTime() + 1000), now)).toBe(true);
    expect(isLocked(new Date(now.getTime() - 1000), now)).toBe(false);
    expect(isLocked(null, now)).toBe(false);
  });

  it("informa los minutos que faltan, como mínimo 1", () => {
    expect(minutesLeft(new Date(now.getTime() + 14.2 * 60_000), now)).toBe(15);
    expect(minutesLeft(new Date(now.getTime() + 1000), now)).toBe(1);
  });
});

describe("isSessionIdle", () => {
  it("vence cuando la inactividad supera el tiempo del negocio", () => {
    const eightHoursAgo = new Date(now.getTime() - 480 * 60_000 - 1);
    expect(isSessionIdle(eightHoursAgo, 480, now)).toBe(true);
    expect(isSessionIdle(new Date(now.getTime() - 60_000), 480, now)).toBe(false);
  });
});
