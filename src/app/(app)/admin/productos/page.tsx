import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { NativeSelect } from "@/components/native-select";
import { Pagination } from "@/components/pagination";
import { StockBadge } from "@/components/stock-badge";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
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
import { listCategories, listProducts } from "@/server/services/catalog";
import { listProductsSchema } from "@/server/validation/catalog";

export const metadata: Metadata = { title: "Productos · [NOMBRE]" };

export default function ProductsPage({ searchParams }: PageProps<"/admin/productos">) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Productos</h1>
          <p className="text-muted-foreground">Precios finales, con IVA incluido.</p>
        </div>
        <div className="flex gap-2">
          <Link href="/admin/productos/importar" className={buttonVariants({ variant: "outline" })}>
            Importar desde Excel
          </Link>
          <Link href="/admin/productos/nuevo" className={buttonVariants()}>
            Nuevo producto
          </Link>
        </div>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Cargando productos…</p>}>
        <ProductsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ProductsContent({
  searchParams,
}: {
  searchParams: PageProps<"/admin/productos">["searchParams"];
}) {
  await requirePageUser(["ADMIN"]);
  const session = await requireSession();
  const params = await searchParams;
  const filters = listProductsSchema.parse({
    q: typeof params.q === "string" ? params.q : undefined,
    categoryId: typeof params.categoria === "string" ? params.categoria : undefined,
    status: typeof params.estado === "string" ? params.estado : undefined,
    page: typeof params.pagina === "string" ? params.pagina : undefined,
  });
  const [result, categories] = await Promise.all([
    listProducts(session, filters),
    listCategories(session),
  ]);

  const hrefForPage = (page: number) => {
    const query = new URLSearchParams();
    if (filters.q) query.set("q", filters.q);
    if (filters.categoryId) query.set("categoria", filters.categoryId);
    if (filters.status !== "active") query.set("estado", filters.status);
    query.set("pagina", String(page));
    return `/admin/productos?${query.toString()}`;
  };

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <form role="search" className="grid gap-3 sm:grid-cols-[1fr_12rem_10rem_auto]">
          <Input
            name="q"
            defaultValue={filters.q}
            placeholder="Buscar por nombre o código"
            aria-label="Buscar por nombre, código de barras o código interno"
          />
          <NativeSelect name="categoria" defaultValue={filters.categoryId} aria-label="Categoría">
            <option value="">Todas las categorías</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect name="estado" defaultValue={filters.status} aria-label="Estado">
            <option value="active">Activos</option>
            <option value="inactive">Desactivados</option>
            <option value="all">Todos</option>
          </NativeSelect>
          <Button type="submit" variant="outline">
            Buscar
          </Button>
        </form>

        {result.items.length === 0 ? (
          <p className="py-8 text-center text-muted-foreground">
            {filters.q || filters.categoryId
              ? "No hay productos que coincidan con la búsqueda."
              : "Todavía no hay productos. Creá el primero o importalos desde Excel."}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Producto</TableHead>
                <TableHead className="hidden md:table-cell">Categoría</TableHead>
                <TableHead className="text-right">Precio</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Costo</TableHead>
                <TableHead className="text-right">Stock</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.items.map((product) => (
                <TableRow key={product.id}>
                  <TableCell>
                    <Link
                      href={`/admin/productos/${product.id}`}
                      className="font-medium hover:underline"
                    >
                      {product.name}
                    </Link>
                    {!product.active && (
                      <Badge variant="outline" className="ml-2">
                        Desactivado
                      </Badge>
                    )}
                    <p className="font-mono text-xs text-muted-foreground">
                      {[product.barcode, product.sku].filter(Boolean).join(" · ") || "Sin código"}
                    </p>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">
                    {product.category?.name ?? "—"}
                  </TableCell>
                  <TableCell className="text-right font-mono">
                    {formatCents(product.priceCents)}
                  </TableCell>
                  <TableCell className="hidden text-right font-mono text-muted-foreground sm:table-cell">
                    {"costCents" in product ? formatCents(product.costCents) : "—"}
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
