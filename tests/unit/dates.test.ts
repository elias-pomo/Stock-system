import { describe, expect, it } from "vitest";

import { formatDate, startOfDayInTimeZone, todayInTimeZone } from "@/lib/dates";

const TUCUMAN = "America/Argentina/Tucuman";

describe("fechas en la zona horaria del negocio", () => {
  it("el día empieza a las 03:00 UTC en Tucumán", () => {
    expect(startOfDayInTimeZone("2026-11-30", TUCUMAN).toISOString()).toBe(
      "2026-11-30T03:00:00.000Z",
    );
    expect(startOfDayInTimeZone("2026-11-30", TUCUMAN, 1).toISOString()).toBe(
      "2026-12-01T03:00:00.000Z",
    );
  });

  it("a las 01:00 UTC todavía es el día anterior en Tucumán", () => {
    expect(todayInTimeZone(TUCUMAN, new Date("2026-12-01T01:00:00Z"))).toBe("2026-11-30");
    expect(todayInTimeZone(TUCUMAN, new Date("2026-12-01T04:00:00Z"))).toBe("2026-12-01");
  });

  it("muestra las fechas como dd/mm/aaaa", () => {
    expect(formatDate(new Date("2026-11-30T15:00:00Z"), TUCUMAN)).toBe("30/11/2026");
  });
});
