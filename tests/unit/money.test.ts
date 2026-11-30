import { describe, expect, it } from "vitest";

import { formatCents } from "@/lib/money";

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
