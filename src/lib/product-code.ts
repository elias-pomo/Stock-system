// Código interno automático de los productos: 5 dígitos, de 00001 a 99999, por negocio.

export const AUTO_CODE_DIGITS = 5;
export const MAX_AUTO_CODE = 99_999;

const AUTO_CODE_PATTERN = /^\d{5}$/;

/** true si el código tiene la forma de los automáticos (5 dígitos). */
export function isAutoCode(code: string | null | undefined): code is string {
  return typeof code === "string" && AUTO_CODE_PATTERN.test(code);
}

export function formatAutoCode(value: number): string {
  return String(value).padStart(AUTO_CODE_DIGITS, "0");
}

/** Siguiente código después del último usado, o null si ya se llegó a 99999. */
export function nextAutoCode(lastUsed: number): string | null {
  const next = Math.max(0, Math.trunc(lastUsed)) + 1;
  return next > MAX_AUTO_CODE ? null : formatAutoCode(next);
}

/** Mayor código automático dentro de una lista (0 si no hay ninguno). */
export function highestAutoCode(codes: Iterable<string | null | undefined>): number {
  let highest = 0;
  for (const code of codes) {
    if (isAutoCode(code)) highest = Math.max(highest, Number(code));
  }
  return highest;
}

export const AUTO_CODES_EXHAUSTED_MESSAGE =
  "Se usaron todos los códigos automáticos (hasta 99999). Escribí el código interno a mano.";
