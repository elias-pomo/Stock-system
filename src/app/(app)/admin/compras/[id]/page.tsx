import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { NotFoundError } from "@/server/auth/errors";
import { requirePageUser, requireSession } from "@/server/auth/session";
import { getPurchase } from "@/server/services/purchasing";

import { VoidPurchaseForm } from "../void-purchase-form";

export const metadata: Metadata = { title: "Compra · [NOMBRE]" };

export default function PurchaseDetailPage({
  params,
  searchParams,
}: PageProps<"/admin/compras/[id]">) {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Cargando compra…</p>}>
      <PurchaseDetail params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function PurchaseDetail({
  params,
  searchParams,
}: Pick<PageProps<"/admin/compras/[id]">, "params" | "searchParams">) {
  await requirePageUser(["ADMIN"]);
  const { id } = await params;
  const { creada } = await searchParams;
  const purchase = await getPurchase(await requireSession(), id).catch((error: unknown) => {
    if (error instanceof NotFoundError) notFound();
    throw error;
  });

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Compra a {purchase.supplier.name}</h1>
          <p className="text-muted-foreground">
            Factura {purchase.invoiceNumber ?? "sin número"} · {formatDate(purchase.date)} · cargada
            por {purchase.user.name}
          </p>
        </div>
        {purchase.status === "CONFIRMED" ? (
          <Badge variant="secondary">Confirmada</Badge>
        ) : (
          <Badge variant="destructive">Anulada</Badge>
        )}
      </div>
      {creada === "1" && (
        <p role="status" className="text-sm text-success">
          Compra confirmada: el stock y los costos ya se actualizaron.
        </p>
      )}
      {purchase.status === "VOIDED" && (
        <p className="rounded-lg border border-border bg-muted p-3 text-sm">
          Anulada el {purchase.voidedAt ? formatDateTime(purchase.voidedAt) : "—"} por{" "}
          {purchase.voidedBy?.name ?? "—"}. Motivo: {purchase.voidReason}
        </p>
      )}

      <Card>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Producto</TableHead>
                <TableHead className="text-right">Cantidad</TableHead>
                <TableHead className="text-right">Costo unitario</TableHead>
                <TableHead className="text-right">Subtotal</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {purchase.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <Link href={`/admin/productos/${item.product.id}`} className="hover:underline">
                      {item.product.name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-right font-mono">{item.quantity}</TableCell>
                  <TableCell className="text-right font-mono">
                    {formatCents(item.unitCostCents)}
                  </TableCell>
                  <TableCell className="text-right font-mono">
                    {formatCents(item.unitCostCents * item.quantity)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="pt-4 text-right text-lg">
            Total:{" "}
            <span className="font-mono font-semibold">{formatCents(purchase.totalCents)}</span>
          </p>
        </CardContent>
      </Card>

      {purchase.status === "CONFIRMED" && (
        <Card>
          <CardHeader>
            <CardTitle>Anular compra</CardTitle>
            <CardDescription>
              Resta del stock lo que sumó esta compra y vuelve cada producto a su costo anterior (si
              no hubo una compra más nueva). Si ya vendiste parte, no se puede anular: hacé un
              ajuste de stock.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <VoidPurchaseForm purchaseId={purchase.id} />
          </CardContent>
        </Card>
      )}
      <Link
        href="/admin/compras"
        className={buttonVariants({ variant: "ghost", className: "w-fit" })}
      >
        Volver a compras
      </Link>
    </div>
  );
}
