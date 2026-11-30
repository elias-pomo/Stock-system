import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { SalesTable } from "@/components/sales/sales-table";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCents } from "@/lib/money";
import { requirePageUser, requireSession } from "@/server/auth/session";
import { listMySalesToday } from "@/server/services/sales";

export const metadata: Metadata = { title: "Mis ventas de hoy · [NOMBRE]" };

export default function MySalesPage() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Mis ventas de hoy</h1>
          <p className="text-muted-foreground">Podés anular tus ventas del día con un motivo.</p>
        </div>
        <Link href="/caja" className={buttonVariants({ variant: "outline" })}>
          Volver a la caja
        </Link>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Cargando ventas…</p>}>
        <MySalesContent />
      </Suspense>
    </div>
  );
}

async function MySalesContent() {
  await requirePageUser(["ADMIN", "SELLER"]);
  const { items, completedCount, completedTotalCents, timezone } = await listMySalesToday(
    await requireSession(),
  );
  return (
    <Card>
      <CardHeader>
        <CardTitle>{formatCents(completedTotalCents)}</CardTitle>
        <CardDescription>
          {completedCount} {completedCount === 1 ? "venta" : "ventas"} hoy, sin contar las anuladas.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="text-muted-foreground">Todavía no vendiste nada hoy.</p>
        ) : (
          <SalesTable items={items} timezone={timezone} />
        )}
      </CardContent>
    </Card>
  );
}
