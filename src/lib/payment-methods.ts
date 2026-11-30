// Medios de pago de la caja. ACCOUNT (cuenta corriente / fiado) llega en la Fase 5.

export const SALE_PAYMENT_METHODS = ["CASH", "DEBIT", "CREDIT", "TRANSFER", "QR"] as const;
export type SalePaymentMethod = (typeof SALE_PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  CASH: "Efectivo",
  DEBIT: "Débito",
  CREDIT: "Crédito",
  TRANSFER: "Transferencia",
  QR: "QR",
  ACCOUNT: "Cuenta corriente",
};
