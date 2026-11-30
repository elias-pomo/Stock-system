import { describe, expect, it } from "vitest";

import { formatAutoCode, highestAutoCode, isAutoCode, nextAutoCode } from "@/lib/product-code";

describe("código interno automático", () => {
  it("empieza en 00001 y sigue al último usado", () => {
    expect(nextAutoCode(0)).toBe("00001");
    expect(nextAutoCode(41)).toBe("00042");
    expect(nextAutoCode(99_998)).toBe("99999");
  });

  it("después de 99999 no hay más códigos", () => {
    expect(nextAutoCode(99_999)).toBeNull();
  });

  it("solo los códigos de 5 dígitos cuentan como automáticos", () => {
    expect(isAutoCode("00042")).toBe(true);
    expect(isAutoCode("42")).toBe(false);
    expect(isAutoCode("GAS-1")).toBe(false);
    expect(isAutoCode("123456")).toBe(false);
    expect(isAutoCode(null)).toBe(false);
  });

  it("toma el mayor código automático e ignora los demás", () => {
    expect(highestAutoCode(["00007", "GAS-1", null, "00120", "9999999"])).toBe(120);
    expect(highestAutoCode([])).toBe(0);
  });

  it("completa con ceros a la izquierda", () => {
    expect(formatAutoCode(7)).toBe("00007");
  });
});
