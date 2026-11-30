import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { requirePageUser, requireSession } from "@/server/auth/session";
import { getCashSessionDetail, getMyCashState } from "@/server/services/cash";
import { getMySettings } from "@/server/services/settings";

import { CashMovementForm } from "../cash-forms";

export const metadata: Metadata = { title: "Ingreso o retiro · [NOMBRE]" };

const TYPE_LABEL = { IN: "Ingreso", OUT: "Retiro", REFUND: "Devolución" } as const;

export default function CashMovementsPage() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Ingreso o retiro de efectivo</h1>
          <p className="text-muted-foreground">
            Plata que entra o sale de la caja sin ser una venta.
          </p>
        </div>
        <Link href="/caja" className={buttonVariants({ variant: "outline" })}>
          Volver a la caja
        </Link>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
        <CashMovementsContent />
      </Suspense>
    </div>
  );
}

async function CashMovementsContent() {
  await requirePageUser(["ADMIN", "SELLER"]);
  const session = await requireSession();
  const cash = await getMyCashState(session);
  if (!cash) redirect("/caja");
  const [{ movements }, { timezone }] = await Promise.all([
    getCashSessionDetail(session, cash.id),
    getMySettings(session),
  ]);

  return (
    <div className="grid gap-6 lg:grid-cols-[20rem_1fr]">
      <Card>
        <CardHeader>
          <CardTitle>Nuevo movimiento</CardTitle>
        </CardHeader>
        <CardContent>
          <CashMovementForm />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Movimientos de esta caja</CardTitle>
        </CardHeader>
        <CardContent>
          {movements.length === 0 ? (
            <p className="text-muted-foreground">Todavía no hay ingresos ni retiros.</p>
          ) : (
            <ul className="divide-y text-sm">
              {movements.map((movement) => (
                <li key={movement.id} className="flex items-center justify-between gap-3 py-2">
                  <div>
                    <p className="font-medium">
                      {TYPE_LABEL[movement.type]}: {movement.reason}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDateTime(movement.createdAt, timezone)} · {movement.user.name}
                    </p>
                  </div>
                  <p className="font-mono">
                    {movement.type === "IN" ? "+" : "−"}
                    {formatCents(movement.amountCents)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
