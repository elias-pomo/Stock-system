import type { Metadata } from "next";
import { Suspense } from "react";

import { NativeSelect } from "@/components/native-select";
import { Pagination } from "@/components/pagination";
import { SalesTable } from "@/components/sales/sales-table";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCents } from "@/lib/money";
import { requirePageUser, requireSession } from "@/server/auth/session";
import { listSales } from "@/server/services/sales";
import { listUsers } from "@/server/services/users";

export const metadata: Metadata = { title: "Ventas · [NOMBRE]" };

export default function AdminSalesPage({ searchParams }: PageProps<"/admin/ventas">) {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-semibold">Ventas</h1>
        <p className="text-muted-foreground">
          Todas las ventas del negocio. Abrí una para anularla.
        </p>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Cargando ventas…</p>}>
        <AdminSalesContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function AdminSalesContent({
  searchParams,
}: {
  searchParams: PageProps<"/admin/ventas">["searchParams"];
}) {
  await requirePageUser(["ADMIN"]);
  const session = await requireSession();
  const params = await searchParams;
  const text = (key: string) => (typeof params[key] === "string" ? params[key] : undefined);
  const [result, users] = await Promise.all([
    listSales(session, {
      from: text("desde"),
      to: text("hasta"),
      sellerId: text("vendedor"),
      status: text("estado"),
      page: text("pagina"),
    }),
    listUsers(session),
  ]);
  const { filters } = result;

  const hrefForPage = (page: number) => {
    const query = new URLSearchParams({ pagina: String(page) });
    if (filters.from) query.set("desde", filters.from);
    if (filters.to) query.set("hasta", filters.to);
    if (filters.sellerId) query.set("vendedor", filters.sellerId);
    if (filters.status) query.set("estado", filters.status);
    return `/admin/ventas?${query.toString()}`;
  };

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardContent>
          <form className="grid gap-3 sm:grid-cols-5 sm:items-end">
            <div className="flex flex-col gap-1">
              <Label htmlFor="desde">Desde</Label>
              <Input id="desde" name="desde" type="date" defaultValue={filters.from} />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="hasta">Hasta</Label>
              <Input id="hasta" name="hasta" type="date" defaultValue={filters.to} />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="vendedor">Vendedor</Label>
              <NativeSelect id="vendedor" name="vendedor" defaultValue={filters.sellerId}>
                <option value="">Todos</option>
                {users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="estado">Estado</Label>
              <NativeSelect id="estado" name="estado" defaultValue={filters.status}>
                <option value="">Todas</option>
                <option value="COMPLETED">Completadas</option>
                <option value="VOIDED">Anuladas</option>
              </NativeSelect>
            </div>
            <Button type="submit" variant="outline">
              Filtrar
            </Button>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{formatCents(result.completedTotalCents)}</CardTitle>
          <CardDescription>
            {result.completedCount} {result.completedCount === 1 ? "venta" : "ventas"} con estos
            filtros, sin contar las anuladas.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {result.items.length === 0 ? (
            <p className="text-muted-foreground">No hay ventas para mostrar.</p>
          ) : (
            <SalesTable items={result.items} timezone={result.timezone} showSeller />
          )}
          <Pagination
            page={result.page}
            pageSize={result.pageSize}
            total={result.total}
            hrefForPage={hrefForPage}
          />
        </CardContent>
      </Card>
    </div>
  );
}
