/**
 * Único archivo que define qué puede hacer cada perfil.
 * Sale de la tabla "Permisos" de docs/01-producto.md. Si cambia uno, cambia el otro.
 *
 * La interfaz puede usar `can` para mostrar u ocultar opciones,
 * pero la verificación que vale es `assertCan` en cada servicio del servidor.
 */
import { ForbiddenError } from "./errors";
import type { AppSession, Role } from "./types";

type Rule = readonly Role[];

const PERMISSIONS = {
  "business.manage": ["SUPERADMIN"], // crear, suspender y reactivar negocios
  "business.viewAll": ["SUPERADMIN"], // ver datos de todos los negocios
  "user.manage": ["SUPERADMIN", "ADMIN"], // crear y desactivar usuarios del negocio
  "product.manage": ["SUPERADMIN", "ADMIN"], // productos, categorías y precios
  "stock.view": ["SUPERADMIN", "ADMIN", "SELLER"], // stock y precios de venta
  "cost.view": ["SUPERADMIN", "ADMIN"], // costos, márgenes y ganancia
  "purchase.manage": ["SUPERADMIN", "ADMIN"], // compras y proveedores
  "stock.adjust": ["SUPERADMIN", "ADMIN"], // ajustar stock con motivo
  "product.import": ["SUPERADMIN", "ADMIN"], // importar desde Excel
  "cash.operate": ["ADMIN", "SELLER"], // abrir y cerrar caja
  "sale.create": ["ADMIN", "SELLER"], // vender y cobrar
  "sale.discount": ["ADMIN", "SELLER"], // el tope del vendedor se valida en el servicio de venta
  "sale.void": ["ADMIN", "SELLER"], // el vendedor, solo propias y del día (ver canVoidSale)
  "sale.viewAll": ["ADMIN"], // ventas y cierres de caja de todo el negocio
  "customer.credit": ["ADMIN", "SELLER"], // vender fiado y registrar pagos
  "customer.create": ["ADMIN", "SELLER"],
  "customer.edit": ["ADMIN"], // editar clientes y su límite de fiado
  "promotion.manage": ["ADMIN"],
  "metrics.view": ["SUPERADMIN", "ADMIN"],
  "metrics.viewOwnDay": ["ADMIN", "SELLER"], // el vendedor ve solo sus ventas del día
  "settings.manage": ["SUPERADMIN", "ADMIN"],
  "audit.view": ["SUPERADMIN", "ADMIN"],
} as const satisfies Record<string, Rule>;

export type Action = keyof typeof PERMISSIONS;

export function can(session: AppSession, action: Action): boolean {
  const allowed: Rule = PERMISSIONS[action];
  return allowed.includes(session.role);
}

/** Corta la ejecución con un error en español si el perfil no puede hacer la acción. */
export function assertCan(session: AppSession, action: Action): void {
  if (!can(session, action)) {
    throw new ForbiddenError();
  }
}

/** Datos de la venta que hacen falta para decidir si se puede anular. */
export type VoidableSale = {
  businessId: string;
  sellerId: string;
  /** La venta es del mismo día (en la zona horaria del negocio) */
  isFromToday: boolean;
  /** La caja de la venta sigue abierta. Si ya cerró, solo anula el admin (decisión Fase 4). */
  cashSessionOpen?: boolean;
};

export function canVoidSale(session: AppSession, sale: VoidableSale): boolean {
  if (!can(session, "sale.void") || session.businessId !== sale.businessId) {
    return false;
  }
  if (session.role === "ADMIN") {
    return true;
  }
  return sale.sellerId === session.userId && sale.isFromToday && sale.cashSessionOpen !== false;
}
