import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { TicketView } from "@/components/sales/ticket-view";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NotFoundError } from "@/server/auth/errors";
import { requirePageUser, requireSession } from "@/server/auth/session";
import { getSaleTicket } from "@/server/services/sales";

import { VoidSaleForm } from "../../caja/cash-forms";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Venta · [NOMBRE]" };

export default function SalePage({ params }: PageProps<"/ventas/[id]">) {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Cargando venta…</p>}>
      <SaleContent params={params} />
    </Suspense>
  );
}

async function SaleContent({ params }: Pick<PageProps<"/ventas/[id]">, "params">) {
  await requirePageUser(["ADMIN", "SELLER"]);
  const { id } = await params;
  const data = await getSaleTicket(await requireSession(), id).catch((error: unknown) => {
    if (error instanceof NotFoundError) notFound();
    throw error;
  });
  const { ticket, canVoid } = data;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <div className="flex flex-col gap-3">
        <TicketView ticket={ticket} />
        <div className="no-print flex justify-center">
          <PrintButton />
        </div>
      </div>
      {ticket.status === "COMPLETED" && (
        <Card className="no-print self-start">
          <CardHeader>
            <CardTitle>Anular venta</CardTitle>
          </CardHeader>
          <CardContent>
            {canVoid ? (
              <VoidSaleForm saleId={ticket.id} />
            ) : (
              <p className="text-sm text-muted-foreground">
                Solo podés anular tus propias ventas del día mientras tu caja esté abierta. Pedile
                al administrador que la anule.
              </p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
