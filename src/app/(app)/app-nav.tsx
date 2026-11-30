import Link from "next/link";

import { Button } from "@/components/ui/button";
import type { Role } from "@/server/auth/types";
import { requirePageUser } from "@/server/auth/session";

import { signOutAction } from "./actions";

const ROLE_LABEL: Record<Role, string> = {
  SUPERADMIN: "Hawken",
  ADMIN: "Administrador",
  SELLER: "Vendedor",
};

type NavItem = { href: string; label: string };

const NAV_BY_ROLE: Record<Role, NavItem[]> = {
  SUPERADMIN: [{ href: "/plataforma", label: "Negocios" }],
  ADMIN: [
    { href: "/admin", label: "Inicio" },
    { href: "/caja", label: "Caja" },
    { href: "/admin/ventas", label: "Ventas" },
    { href: "/admin/cajas", label: "Cajas" },
    { href: "/admin/productos", label: "Productos" },
    { href: "/admin/categorias", label: "Categorías" },
    { href: "/admin/stock", label: "Stock" },
    { href: "/admin/compras", label: "Compras" },
    { href: "/admin/proveedores", label: "Proveedores" },
    { href: "/admin/usuarios", label: "Usuarios" },
    { href: "/admin/configuracion", label: "Configuración" },
  ],
  SELLER: [
    { href: "/caja", label: "Caja" },
    { href: "/caja/ventas", label: "Mis ventas de hoy" },
    { href: "/stock/consulta", label: "Consulta de stock" },
  ],
};

export async function AppNav() {
  const user = await requirePageUser();

  return (
    <>
      <nav
        aria-label="Menú principal"
        className="flex flex-1 [scrollbar-width:none] items-center gap-1 overflow-x-auto"
      >
        {NAV_BY_ROLE[user.role].map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            {item.label}
          </Link>
        ))}
      </nav>
      <div className="flex items-center gap-3">
        <div className="hidden text-right text-xs leading-tight sm:block">
          <p className="font-medium">{user.name}</p>
          <p className="text-muted-foreground">
            {ROLE_LABEL[user.role]}
            {user.businessName ? ` · ${user.businessName}` : ""}
          </p>
        </div>
        <form action={signOutAction}>
          <Button type="submit" variant="outline" size="sm">
            Salir
          </Button>
        </form>
      </div>
    </>
  );
}
