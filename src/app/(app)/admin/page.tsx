import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { StockBadge } from "@/components/stock-badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePageUser, requireSession } from "@/server/auth/session";
import { listStockAlerts } from "@/server/services/stock";

export const metadata: Metadata = { title: "Inicio · [NOMBRE]" };

export default function AdminHomePage() {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
      <AdminHome />
    </Suspense>
  );
}

async function AdminHome() {
  const user = await requirePageUser(["ADMIN"]);
  const { items: alerts, total: alertCount } = await listStockAlerts(await requireSession());

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-semibold">Hola, {user.name}</h1>
        <p className="text-muted-foreground">{user.businessName}</p>
      </div>
      <Card className={alerts.length > 0 ? "ring-warning/60" : undefined}>
        <CardHeader>
          <CardTitle>Alertas de stock</CardTitle>
          <CardDescription>
            {alertCount === 0
              ? "Todo en orden: no hay productos sin stock ni por debajo del mínimo."
              : `${alertCount} ${alertCount === 1 ? "producto necesita" : "productos necesitan"} reposición.`}
          </CardDescription>
        </CardHeader>
        {alerts.length > 0 && (
          <CardContent className="flex flex-col gap-3">
            <ul className="flex flex-col gap-2">
              {alerts.slice(0, 5).map((product) => (
                <li key={product.id} className="flex items-center justify-between gap-4 text-sm">
                  <span>{product.name}</span>
                  <StockBadge stock={product.stock} minStock={product.minStock} />
                </li>
              ))}
            </ul>
            <Link
              href="/admin/stock?ver=alertas"
              className={buttonVariants({ variant: "outline", size: "sm", className: "w-fit" })}
            >
              Ver todas las alertas
            </Link>
          </CardContent>
        )}
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Tu panel está en construcción</CardTitle>
          <CardDescription>
            Ya podés cargar productos, stock, compras y proveedores. La caja y las métricas llegan
            en las próximas fases.
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}
