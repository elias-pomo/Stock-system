import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { PAYMENT_METHOD_LABEL } from "@/lib/payment-methods";
import { NotFoundError } from "@/server/auth/errors";
import { requirePageUser, requireSession } from "@/server/auth/session";
import { getCashSessionDetail } from "@/server/services/cash";
import { getMySettings } from "@/server/services/settings";

export const metadata: Metadata = { title: "Detalle de caja · [NOMBRE]" };

const TYPE_LABEL = { IN: "Ingreso", OUT: "Retiro", REFUND: "Devolución" } as const;

export default function CashSessionPage({ params }: PageProps<"/admin/cajas/[id]">) {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Cargando caja…</p>}>
      <CashSessionContent params={params} />
    </Suspense>
  );
}

async function CashSessionContent({ params }: Pick<PageProps<"/admin/cajas/[id]">, "params">) {
  await requirePageUser(["ADMIN"]);
  const session = await requireSession();
  const { id } = await params;
  const [data, { timezone }] = await Promise.all([
    getCashSessionDetail(session, id).catch((error: unknown) => {
      if (error instanceof NotFoundError) notFound();
      throw error;
    }),
    getMySettings(session),
  ]);
  const { cash, totals, movements, byMethod } = data;
  const rows: [string, number][] = [
    ["Apertura", totals.openingCents],
    ["Ventas en efectivo", totals.cashSalesCents],
    ["Ingresos", totals.inCents],
    ["Retiros", -totals.outCents],
    ["Devoluciones", -totals.refundCents],
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Caja de {cash.user.name}</h1>
          <p className="text-muted-foreground">
            {formatDateTime(cash.openedAt, timezone)}
            {cash.closedAt ? ` → ${formatDateTime(cash.closedAt, timezone)}` : " · abierta"}
          </p>
        </div>
        <Link href="/admin/cajas" className={buttonVariants({ variant: "outline" })}>
          Volver a cajas
        </Link>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Efectivo</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-sm">
              {rows.map(([label, cents]) => (
                <div key={label} className="contents">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-right font-mono">{formatCents(cents)}</dd>
                </div>
              ))}
              <dt className="font-medium">Esperado</dt>
              <dd className="text-right font-mono font-medium">
                {formatCents(totals.expectedCents)}
              </dd>
              {cash.countedCents !== null && (
                <>
                  <dt className="font-medium">Contado</dt>
                  <dd className="text-right font-mono font-medium">
                    {formatCents(cash.countedCents)}
                  </dd>
                  <dt className="font-semibold">Diferencia</dt>
                  <dd className="text-right font-mono font-semibold">
                    {formatCents(cash.differenceCents ?? 0)}
                  </dd>
                </>
              )}
            </dl>
            {cash.closingNote && (
              <p className="mt-3 text-sm text-muted-foreground">Nota: {cash.closingNote}</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Cobrado por medio de pago</CardTitle>
          </CardHeader>
          <CardContent>
            {byMethod.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sin ventas en esta caja.</p>
            ) : (
              <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-sm">
                {byMethod.map((row) => (
                  <div key={row.method} className="contents">
                    <dt>{PAYMENT_METHOD_LABEL[row.method] ?? row.method}</dt>
                    <dd className="text-right font-mono">{formatCents(row.amountCents)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Ingresos, retiros y devoluciones</CardTitle>
        </CardHeader>
        <CardContent>
          {movements.length === 0 ? (
            <p className="text-sm text-muted-foreground">No hubo movimientos de efectivo.</p>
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
