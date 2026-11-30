import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Pagination } from "@/components/pagination";
import { StockBadge } from "@/components/stock-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requirePageUser, requireSession } from "@/server/auth/session";
import { listProducts } from "@/server/services/catalog";
import { listStockAlerts } from "@/server/services/stock";
import { listProductsSchema } from "@/server/validation/catalog";

import { AdjustStockForm } from "./adjust-form";

export const metadata: Metadata = { title: "Stock · [NOMBRE]" };

export default function StockPage({ searchParams }: PageProps<"/admin/stock">) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Stock</h1>
          <p className="text-muted-foreground">
            El stock cambia con compras, ajustes y (pronto) ventas. Cada cambio queda registrado.
          </p>
        </div>
        <Link href="/admin/stock/movimientos" className={buttonVariants({ variant: "outline" })}>
          Ver movimientos
        </Link>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Cargando stock…</p>}>
        <StockContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function StockContent({
  searchParams,
}: {
  searchParams: PageProps<"/admin/stock">["searchParams"];
}) {
  await requirePageUser(["ADMIN"]);
  const session = await requireSession();
  const params = await searchParams;
  const onlyAlerts = params.ver === "alertas";
  const filters = listProductsSchema.parse({
    q: typeof params.q === "string" ? params.q : undefined,
    page: typeof params.pagina === "string" ? params.pagina : undefined,
  });
  const [{ items: alerts, total: alertCount }, result] = await Promise.all([
    listStockAlerts(session),
    onlyAlerts ? null : listProducts(session, filters),
  ]);

  const hrefForPage = (page: number) => {
    const query = new URLSearchParams({ pagina: String(page) });
    if (filters.q) query.set("q", filters.q);
    return `/admin/stock?${query.toString()}`;
  };

  const rows = onlyAlerts
    ? alerts.map((a) => ({ ...a, barcode: null, sku: null }))
    : (result?.items ?? []);

  return (
    <div className="flex flex-col gap-6">
      <Card className={alerts.length > 0 ? "ring-warning/50" : undefined}>
        <CardHeader>
          <CardTitle>Alertas de stock</CardTitle>
          <CardDescription>
            {alertCount === 0
              ? "No hay productos sin stock ni por debajo del mínimo."
              : `${alertCount} ${alertCount === 1 ? "producto está" : "productos están"} sin stock o en el mínimo.${alertCount > alerts.length ? ` Se muestran los ${alerts.length} con menos stock.` : ""}`}
          </CardDescription>
        </CardHeader>
        {alerts.length > 0 && (
          <CardContent>
            <Link
              href={onlyAlerts ? "/admin/stock" : "/admin/stock?ver=alertas"}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              {onlyAlerts ? "Ver todos los productos" : "Ver solo los productos con alerta"}
            </Link>
          </CardContent>
        )}
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-4">
          {!onlyAlerts && (
            <form role="search" className="flex gap-2">
              <Input
                name="q"
                defaultValue={filters.q}
                placeholder="Buscar por nombre o código"
                aria-label="Buscar producto"
              />
              <Button type="submit" variant="outline">
                Buscar
              </Button>
            </form>
          )}
          {rows.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">No hay productos para mostrar.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Producto</TableHead>
                  <TableHead className="text-right">Mínimo</TableHead>
                  <TableHead className="text-right">Stock</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((product) => (
                  <TableRow key={product.id}>
                    <TableCell>
                      <p className="font-medium">{product.name}</p>
                      <Link
                        href={`/admin/stock/movimientos?producto=${product.id}`}
                        className="text-xs text-muted-foreground hover:underline"
                      >
                        Movimientos
                      </Link>
                    </TableCell>
                    <TableCell className="text-right font-mono">{product.minStock}</TableCell>
                    <TableCell className="text-right">
                      <StockBadge stock={product.stock} minStock={product.minStock} />
                    </TableCell>
                    <TableCell className="text-right align-top">
                      <AdjustStockForm productId={product.id} productName={product.name} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {result && (
            <Pagination
              page={result.page}
              pageSize={result.pageSize}
              total={result.total}
              hrefForPage={hrefForPage}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
