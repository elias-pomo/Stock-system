import type { Metadata } from "next";
import { Suspense } from "react";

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
import { requirePageUser, requireSession } from "@/server/auth/session";
import { listSuppliers } from "@/server/services/purchasing";

import { CreateSupplierForm, SupplierRowActions } from "./supplier-forms";

export const metadata: Metadata = { title: "Proveedores · [NOMBRE]" };

export default function SuppliersPage() {
  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-3xl font-semibold">Proveedores</h1>
        <p className="text-muted-foreground">A quién le comprás la mercadería.</p>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Cargando proveedores…</p>}>
        <SuppliersContent />
      </Suspense>
    </div>
  );
}

async function SuppliersContent() {
  await requirePageUser(["ADMIN"]);
  const suppliers = await listSuppliers(await requireSession(), { includeInactive: true });

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
      <Card>
        <CardHeader>
          <CardTitle>Tus proveedores</CardTitle>
          <CardDescription>
            {suppliers.length === 0
              ? "Todavía no hay proveedores. Creá el primero para registrar compras."
              : "Los proveedores no se borran: se desactivan."}
          </CardDescription>
        </CardHeader>
        {suppliers.length > 0 && (
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Proveedor</TableHead>
                  <TableHead className="hidden md:table-cell">Contacto</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {suppliers.map((supplier) => (
                  <TableRow key={supplier.id}>
                    <TableCell>
                      <p className="font-medium">{supplier.name}</p>
                      {supplier.taxId && (
                        <p className="font-mono text-xs text-muted-foreground">
                          CUIT {supplier.taxId}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground md:table-cell">
                      {supplier.phone ?? "—"}
                    </TableCell>
                    <TableCell>
                      {supplier.active ? (
                        <Badge variant="secondary">Activo</Badge>
                      ) : (
                        <Badge variant="outline">Desactivado</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right align-top">
                      <SupplierRowActions supplier={supplier} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        )}
      </Card>
      <Card className="h-fit">
        <CardHeader>
          <CardTitle>Nuevo proveedor</CardTitle>
        </CardHeader>
        <CardContent>
          <CreateSupplierForm />
        </CardContent>
      </Card>
    </div>
  );
}
