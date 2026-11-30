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
