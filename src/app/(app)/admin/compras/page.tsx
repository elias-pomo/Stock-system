import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Pagination } from "@/components/pagination";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { requirePageUser, requireSession } from "@/server/auth/session";
import { listPurchases } from "@/server/services/purchasing";

export const metadata: Metadata = { title: "Compras · [NOMBRE]" };

export default function PurchasesPage({ searchParams }: PageProps<"/admin/compras">) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Compras</h1>
          <p className="text-muted-foreground">Mercadería que entra de tus proveedores.</p>
        </div>
        <Link href="/admin/compras/nueva" className={buttonVariants()}>
          Nueva compra
        </Link>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Cargando compras…</p>}>
        <PurchasesContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function PurchasesContent({
  searchParams,
}: {
  searchParams: PageProps<"/admin/compras">["searchParams"];
}) {
  await requirePageUser(["ADMIN"]);
  const params = await searchParams;
  const page = Number(typeof params.pagina === "string" ? params.pagina : 1);
  const result = await listPurchases(await requireSession(), page);

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        {result.items.length === 0 ? (
          <p className="py-8 text-center text-muted-foreground">Todavía no registraste compras.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead>Proveedor</TableHead>
                <TableHead className="hidden md:table-cell">Factura</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead>Estado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.items.map((purchase) => (
                <TableRow key={purchase.id}>
                  <TableCell>
                    <Link href={`/admin/compras/${purchase.id}`} className="hover:underline">
                      {formatDate(purchase.date)}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Link
                      href={`/admin/compras/${purchase.id}`}
                      className="font-medium hover:underline"
                    >
                      {purchase.supplier.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {purchase._count.items}{" "}
                      {purchase._count.items === 1 ? "producto" : "productos"}
                    </p>
                  </TableCell>
                  <TableCell className="hidden font-mono text-muted-foreground md:table-cell">
                    {purchase.invoiceNumber ?? "—"}
                  </TableCell>
                  <TableCell className="text-right font-mono">
                    {formatCents(purchase.totalCents)}
                  </TableCell>
                  <TableCell>
                    {purchase.status === "CONFIRMED" ? (
                      <Badge variant="secondary">Confirmada</Badge>
                    ) : (
                      <Badge variant="destructive">Anulada</Badge>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <Pagination
          page={result.page}
          pageSize={result.pageSize}
          total={result.total}
          hrefForPage={(p) => `/admin/compras?pagina=${p}`}
        />
      </CardContent>
    </Card>
  );
}
