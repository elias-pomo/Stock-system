// La plata se guarda siempre en centavos, como enteros (regla 6 de CLAUDE.md).
// Este módulo solo convierte centavos a texto para mostrar.

const arsFormatter = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatCents(cents: number): string {
  if (!Number.isSafeInteger(cents)) {
    throw new Error(`El monto debe ser un entero en centavos y llegó ${cents}.`);
  }
  return arsFormatter.format(cents / 100);
}

/** Máximo aceptado por producto: $ 20.000.000 (entra en un entero de la base). */
export const MAX_PRICE_CENTS = 2_000_000_000;

/**
 * Convierte un monto escrito por una persona o leído de Excel a centavos enteros.
 * Formato argentino: punto para miles y coma para decimales ("$ 1.234,50").
 * También acepta números de Excel (1234.5) y un punto decimal con 1 o 2 decimales ("1234.5").
 * Devuelve null si el texto no es un monto válido (negativo, más de 2 decimales, letras).
 */
export function parseMoneyToCents(input: string | number): number | null {
  if (typeof input === "number") {
    if (!Number.isFinite(input) || input < 0) return null;
    const cents = Math.round(input * 100);
    if (Math.abs(cents - input * 100) > 1e-6) return null; // más de 2 decimales
    return cents <= MAX_PRICE_CENTS ? cents : null;
  }

  let text = input.replace(/\s|\$/g, "");
  if (text === "") return null;

  if (text.includes(",")) {
    // "1.234,50" → miles con punto, decimales con coma
    if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(text)) return null;
    text = text.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(text)) {
    // "1.234" o "1.234.567" → solo miles
    text = text.replace(/\./g, "");
  } else if (!/^\d+(\.\d{1,2})?$/.test(text)) {
    return null;
  }

  const [whole = "0", decimals = ""] = text.split(".");
  const cents = Number(whole) * 100 + Number(decimals.padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents <= MAX_PRICE_CENTS ? cents : null;
}

/** Centavos a texto editable en un campo: 123450 → "1234,50". */
export function centsToInput(cents: number): string {
  const whole = Math.trunc(cents / 100);
  const decimals = String(cents % 100).padStart(2, "0");
  return decimals === "00" ? String(whole) : `${whole},${decimals}`;
}
