import { describe, expect, it } from "vitest";

import { centsToInput, formatCents, parseMoneyToCents } from "@/lib/money";

// Intl usa un espacio duro entre el signo y el número; lo normalizamos para comparar.
const normalize = (text: string) => text.replace(/\s/g, " ");

describe("formatCents", () => {
  it("formatea centavos como pesos argentinos", () => {
    expect(normalize(formatCents(123456))).toBe("$ 1.234,56");
  });

  it("formatea cero", () => {
    expect(normalize(formatCents(0))).toBe("$ 0,00");
  });

  it("rechaza montos con coma", () => {
    expect(() => formatCents(10.5)).toThrow("entero en centavos");
  });
});

describe("parseMoneyToCents", () => {
  it.each([
    ["1234,50", 123450],
    ["$ 1.234,50", 123450],
    ["1.234", 123400],
    ["1.234.567,8", 123456780],
    ["1234.5", 123450],
    ["1234", 123400],
    ["0,99", 99],
    [1234.5, 123450],
    [12000, 1200000],
  ])("convierte %s a %i centavos", (input, cents) => {
    expect(parseMoneyToCents(input)).toBe(cents);
  });

  it.each(["", "abc", "-10", "12,345", "1.23.4", "12,5,0", "1234.567"])("rechaza %s", (input) => {
    expect(parseMoneyToCents(input)).toBeNull();
  });

  it("rechaza números negativos o con más de 2 decimales", () => {
    expect(parseMoneyToCents(-1)).toBeNull();
    expect(parseMoneyToCents(10.555)).toBeNull();
  });
});

describe("centsToInput", () => {
  it("muestra centavos como texto para editar", () => {
    expect(centsToInput(123450)).toBe("1234,50");
    expect(centsToInput(120000)).toBe("1200");
    expect(centsToInput(5)).toBe("0,05");
  });
});
