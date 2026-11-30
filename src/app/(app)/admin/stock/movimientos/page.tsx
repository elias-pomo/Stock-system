import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { NativeSelect } from "@/components/native-select";
import { Pagination } from "@/components/pagination";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime } from "@/lib/dates";
import { requirePageUser, requireSession } from "@/server/auth/session";
import { ADJUSTMENT_REASON_LABEL, listMovements } from "@/server/services/stock";

export const metadata: Metadata = { title: "Movimientos de stock · [NOMBRE]" };

const TYPE_LABEL = {
  INITIAL: "Carga inicial",
  PURCHASE: "Compra",
  PURCHASE_VOID: "Compra anulada",
  SALE: "Venta",
  SALE_VOID: "Venta anulada",
  ADJUSTMENT: "Ajuste",
} as const;

export default function MovementsPage({ searchParams }: PageProps<"/admin/stock/movimientos">) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Movimientos de stock</h1>
          <p className="text-muted-foreground">
            Cada suma o resta de stock, con quién la hizo y por qué.
          </p>
        </div>
        <Link href="/admin/stock" className={buttonVariants({ variant: "outline" })}>
          Volver a stock
        </Link>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Cargando movimientos…</p>}>
        <MovementsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function MovementsContent({
  searchParams,
}: {
  searchParams: PageProps<"/admin/stock/movimientos">["searchParams"];
}) {
  await requirePageUser(["ADMIN"]);
  const params = await searchParams;
  const text = (key: string) => (typeof params[key] === "string" ? params[key] : undefined);
  const result = await listMovements(await requireSession(), {
    productId: text("producto"),
    type: text("tipo"),
    from: text("desde"),
    to: text("hasta"),
    page: text("pagina"),
  });
  const { filters } = result;

  const hrefForPage = (page: number) => {
    const query = new URLSearchParams({ pagina: String(page) });
    if (filters.productId) query.set("producto", filters.productId);
    if (filters.type) query.set("tipo", filters.type);
    if (filters.from) query.set("desde", filters.from);
    if (filters.to) query.set("hasta", filters.to);
    return `/admin/stock/movimientos?${query.toString()}`;
  };

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <form className="grid gap-3 sm:grid-cols-[12rem_10rem_10rem_auto] sm:items-end">
          {filters.productId && <input type="hidden" name="producto" value={filters.productId} />}
          <div className="flex flex-col gap-1">
            <Label htmlFor="tipo">Tipo</Label>
            <NativeSelect id="tipo" name="tipo" defaultValue={filters.type}>
              <option value="">Todos</option>
              {Object.entries(TYPE_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="desde">Desde</Label>
            <Input id="desde" name="desde" type="date" defaultValue={filters.from} />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="hasta">Hasta</Label>
            <Input id="hasta" name="hasta" type="date" defaultValue={filters.to} />
          </div>
          <Button type="submit" variant="outline">
            Filtrar
          </Button>
        </form>
        {filters.productId && (
          <p className="text-sm text-muted-foreground">
            Filtrando un producto.{" "}
            <Link href="/admin/stock/movimientos" className="underline">
              Ver todos
            </Link>
          </p>
        )}

        {result.items.length === 0 ? (
          <p className="py-8 text-center text-muted-foreground">
            No hay movimientos con esos filtros.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead>Producto</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead className="text-right">Cantidad</TableHead>
                <TableHead className="text-right">Queda</TableHead>
                <TableHead className="hidden lg:table-cell">Detalle</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.items.map((movement) => (
                <TableRow key={movement.id}>
                  <TableCell className="whitespace-nowrap">
                    {formatDateTime(movement.createdAt)}
                  </TableCell>
                  <TableCell>
                    <Link
                      href={`/admin/stock/movimientos?producto=${movement.product.id}`}
                      className="hover:underline"
                    >
                      {movement.product.name}
                    </Link>
                  </TableCell>
                  <TableCell>{TYPE_LABEL[movement.type]}</TableCell>
                  <TableCell
                    className={`text-right font-mono ${movement.quantity > 0 ? "text-success" : "text-destructive"}`}
                  >
                    {movement.quantity > 0 ? `+${movement.quantity}` : movement.quantity}
                  </TableCell>
                  <TableCell className="text-right font-mono">{movement.stockAfter}</TableCell>
                  <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                    {[
                      movement.reason ? ADJUSTMENT_REASON_LABEL[movement.reason] : null,
                      movement.note,
                      movement.user.name,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    {movement.purchaseId && (
                      <>
                        {" · "}
                        <Link href={`/admin/compras/${movement.purchaseId}`} className="underline">
                          Ver compra
                        </Link>
                      </>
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
          hrefForPage={hrefForPage}
        />
      </CardContent>
    </Card>
  );
}
