import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { NotFoundError } from "@/server/auth/errors";
import { requirePageUser, requireSession } from "@/server/auth/session";
import { getCashSessionDetail } from "@/server/services/cash";
import { getMySettings } from "@/server/services/settings";

export const metadata: Metadata = { title: "Cierre de caja · [NOMBRE]" };

export default function CashClosingPage({ params }: PageProps<"/caja/cierre/[id]">) {
  return (
    <div className="mx-auto flex max-w-md flex-col gap-6">
      <h1 className="text-3xl font-semibold">Cierre de caja</h1>
      <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
        <CashClosingContent params={params} />
      </Suspense>
    </div>
  );
}

async function CashClosingContent({ params }: Pick<PageProps<"/caja/cierre/[id]">, "params">) {
  await requirePageUser(["ADMIN", "SELLER"]);
  const session = await requireSession();
  const { id } = await params;
  const [{ cash, totals }, { timezone }] = await Promise.all([
    getCashSessionDetail(session, id).catch((error: unknown) => {
      if (error instanceof NotFoundError) notFound();
      throw error;
    }),
    getMySettings(session),
  ]);
  if (cash.status !== "CLOSED" || cash.countedCents === null) notFound();

  const diff = cash.differenceCents ?? 0;
  const rows: [string, number][] = [
    ["Apertura", totals.openingCents],
    ["Ventas en efectivo", totals.cashSalesCents],
    ["Ingresos", totals.inCents],
    ["Retiros", -totals.outCents],
    ["Devoluciones", -totals.refundCents],
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Caja cerrada</CardTitle>
        <CardDescription>
          {formatDateTime(cash.openedAt, timezone)}
          {cash.closedAt ? ` → ${formatDateTime(cash.closedAt, timezone)}` : ""}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-sm">
          {rows.map(([label, cents]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="text-right font-mono">{formatCents(cents)}</dd>
            </div>
          ))}
          <dt className="font-medium">Esperado</dt>
          <dd className="text-right font-mono font-medium">
            {formatCents(cash.expectedCents ?? totals.expectedCents)}
          </dd>
          <dt className="font-medium">Contado</dt>
          <dd className="text-right font-mono font-medium">{formatCents(cash.countedCents)}</dd>
          <dt className="font-semibold">Diferencia</dt>
          <dd
            className={`text-right font-mono font-semibold ${diff === 0 ? "text-success" : "text-destructive"}`}
          >
            {diff > 0 ? "+" : ""}
            {formatCents(diff)}
          </dd>
        </dl>
        <p role="status" className="text-sm">
          {diff === 0
            ? "Coincide con lo esperado."
            : diff > 0
              ? "Sobra efectivo respecto de lo esperado."
              : "Falta efectivo respecto de lo esperado."}
        </p>
        {cash.closingNote && (
          <p className="text-sm text-muted-foreground">Nota: {cash.closingNote}</p>
        )}
        <Link href="/caja" className={buttonVariants()}>
          Volver a la caja
        </Link>
      </CardContent>
    </Card>
  );
}
