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
import { formatDateTime } from "@/lib/dates";
import { requirePageUser, requireSession } from "@/server/auth/session";
import { listBusinesses } from "@/server/services/businesses";

import { BusinessStatusButton } from "./business-status-button";
import { CreateBusinessForm } from "./create-business-form";

export const metadata: Metadata = { title: "Negocios · [NOMBRE]" };

export default function BusinessesPage() {
  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-3xl font-semibold">Negocios</h1>
        <p className="text-muted-foreground">Alta, suspensión y reactivación de cada negocio.</p>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Cargando negocios…</p>}>
        <BusinessesContent />
      </Suspense>
    </div>
  );
}

async function BusinessesContent() {
  await requirePageUser(["SUPERADMIN"]);
  const businesses = await listBusinesses(await requireSession());

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
      <Card>
        <CardHeader>
          <CardTitle>Todos los negocios</CardTitle>
          <CardDescription>
            {businesses.length === 0
              ? "Todavía no hay negocios. Creá el primero."
              : `${businesses.length} ${businesses.length === 1 ? "negocio" : "negocios"}`}
          </CardDescription>
        </CardHeader>
        {businesses.length > 0 && (
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Negocio</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Usuarios</TableHead>
                  <TableHead>Último ingreso</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {businesses.map((business) => (
                  <TableRow key={business.id}>
                    <TableCell>
                      <p className="font-medium">{business.name}</p>
                      <p className="font-mono text-xs text-muted-foreground">{business.slug}</p>
                    </TableCell>
                    <TableCell>
                      {business.status === "ACTIVE" ? (
                        <Badge variant="secondary">Activo</Badge>
                      ) : (
                        <Badge variant="destructive">Suspendido</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-mono">{business.userCount}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {business.lastLoginAt ? formatDateTime(business.lastLoginAt) : "Nunca"}
                    </TableCell>
                    <TableCell className="text-right">
                      <BusinessStatusButton
                        businessId={business.id}
                        businessName={business.name}
                        suspended={business.status === "SUSPENDED"}
                      />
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
          <CardTitle>Nuevo negocio</CardTitle>
          <CardDescription>Se crea con una sucursal y su primer administrador.</CardDescription>
        </CardHeader>
        <CardContent>
          <CreateBusinessForm />
        </CardContent>
      </Card>
    </div>
  );
}
