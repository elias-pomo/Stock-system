import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { StockBadge } from "@/components/stock-badge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime } from "@/lib/dates";
import { centsToInput, formatCents } from "@/lib/money";
import { NotFoundError } from "@/server/auth/errors";
import { requirePageUser, requireSession } from "@/server/auth/session";
import { getProductForEdit, listCategories } from "@/server/services/catalog";

import { ProductActiveToggle } from "../product-active-toggle";
import { ProductForm } from "../product-form";

export const metadata: Metadata = { title: "Producto · [NOMBRE]" };

export default function EditProductPage({
  params,
  searchParams,
}: PageProps<"/admin/productos/[id]">) {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Cargando producto…</p>}>
      <EditProductContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function EditProductContent({
  params,
  searchParams,
}: Pick<PageProps<"/admin/productos/[id]">, "params" | "searchParams">) {
  await requirePageUser(["ADMIN"]);
  const session = await requireSession();
  const { id } = await params;
  const { creado } = await searchParams;

  const data = await getProductForEdit(session, id).catch((error: unknown) => {
    if (error instanceof NotFoundError) notFound();
    throw error;
  });
  const categories = await listCategories(session);
  const { product, priceHistory } = data;

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">{product.name}</h1>
          <div className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
            Stock: <StockBadge stock={product.stock} minStock={product.minStock} />
            {!product.active && <Badge variant="outline">Desactivado</Badge>}
          </div>
        </div>
        <ProductActiveToggle id={product.id} name={product.name} active={product.active} />
      </div>
      {creado === "1" && (
        <p role="status" className="text-sm text-success">
          Producto creado. Podés seguir editándolo acá.
        </p>
      )}
      <Card>
        <CardContent>
          <ProductForm
            categories={categories}
            initial={{
              productId: product.id,
              name: product.name,
              barcode: product.barcode ?? "",
              sku: product.sku ?? "",
              categoryId: product.category?.id ?? "",
              price: centsToInput(product.priceCents),
              cost: centsToInput(product.costCents),
              minStock: String(product.minStock),
            }}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Historial de precios</CardTitle>
          <CardDescription>
            Cambiar el precio no modifica ventas pasadas: cada venta guarda su precio.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {priceHistory.length === 0 ? (
            <p className="text-sm text-muted-foreground">El precio no cambió desde el alta.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead className="text-right">Antes</TableHead>
                  <TableHead className="text-right">Después</TableHead>
                  <TableHead>Quién</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {priceHistory.map((change) => (
                  <TableRow key={change.id}>
                    <TableCell>{formatDateTime(change.createdAt)}</TableCell>
                    <TableCell className="text-right font-mono text-muted-foreground">
                      {formatCents(change.oldPriceCents)}
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {formatCents(change.newPriceCents)}
                    </TableCell>
                    <TableCell>{change.user.name}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
