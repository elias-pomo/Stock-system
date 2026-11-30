import type { Metadata } from "next";
import { Suspense } from "react";

import { Pagination } from "@/components/pagination";
import { StockBadge } from "@/components/stock-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCents } from "@/lib/money";
import { requirePageUser, requireSession } from "@/server/auth/session";
import { listProducts } from "@/server/services/catalog";
import { listProductsSchema } from "@/server/validation/catalog";

export const metadata: Metadata = { title: "Consulta de stock · [NOMBRE]" };

export default function StockLookupPage({ searchParams }: PageProps<"/stock/consulta">) {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-semibold">Consulta de stock</h1>
        <p className="text-muted-foreground">
          Buscá un producto para ver su precio y cuántos quedan.
        </p>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
        <StockLookupContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function StockLookupContent({
  searchParams,
}: {
  searchParams: PageProps<"/stock/consulta">["searchParams"];
}) {
  await requirePageUser(["ADMIN", "SELLER"]);
  const params = await searchParams;
  const filters = listProductsSchema.parse({
    q: typeof params.q === "string" ? params.q : undefined,
    page: typeof params.pagina === "string" ? params.pagina : undefined,
  });
  // Para el vendedor, el servicio no lee el costo de la base.
  const result = await listProducts(await requireSession(), { ...filters, status: "active" });

  const hrefForPage = (page: number) => {
    const query = new URLSearchParams({ pagina: String(page) });
    if (filters.q) query.set("q", filters.q);
    return `/stock/consulta?${query.toString()}`;
  };

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <form role="search" className="flex gap-2">
          <Input
            name="q"
            defaultValue={filters.q}
            placeholder="Nombre, código de barras o código interno"
            aria-label="Buscar producto"
            autoFocus
          />
          <Button type="submit">Buscar</Button>
        </form>
        {result.items.length === 0 ? (
          <p className="py-8 text-center text-muted-foreground">
            {filters.q
              ? `No encontramos productos para "${filters.q}".`
              : "Todavía no hay productos."}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Producto</TableHead>
                <TableHead className="text-right">Precio</TableHead>
                <TableHead className="text-right">Stock</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.items.map((product) => (
                <TableRow key={product.id}>
                  <TableCell>
                    <p className="font-medium">{product.name}</p>
                    <p className="font-mono text-xs text-muted-foreground">
                      {[product.barcode, product.sku].filter(Boolean).join(" · ") || "Sin código"}
                    </p>
                  </TableCell>
                  <TableCell className="text-right font-mono text-base">
                    {formatCents(product.priceCents)}
                  </TableCell>
                  <TableCell className="text-right">
                    <StockBadge stock={product.stock} minStock={product.minStock} />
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
