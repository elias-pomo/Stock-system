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
import { listUsers } from "@/server/services/users";

import { CreateSellerForm } from "./create-seller-form";
import { UserRowActions } from "./user-row-actions";

export const metadata: Metadata = { title: "Usuarios · [NOMBRE]" };

export default function UsersPage() {
  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-3xl font-semibold">Usuarios</h1>
        <p className="text-muted-foreground">Vendedores de tu negocio y sus accesos.</p>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Cargando usuarios…</p>}>
        <UsersContent />
      </Suspense>
    </div>
  );
}

async function UsersContent() {
  const me = await requirePageUser(["ADMIN"]);
  const users = await listUsers(await requireSession());

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
      <Card>
        <CardHeader>
          <CardTitle>Equipo</CardTitle>
          <CardDescription>
            Los usuarios no se borran: se desactivan y dejan de poder ingresar.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Perfil</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="hidden xl:table-cell">Último ingreso</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((user) => (
                <TableRow key={user.id}>
                  <TableCell>
                    <p className="font-medium">
                      {user.name}
                      {user.id === me.userId && (
                        <span className="text-muted-foreground"> (vos)</span>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">{user.email}</p>
                  </TableCell>
                  <TableCell>{user.role === "ADMIN" ? "Administrador" : "Vendedor"}</TableCell>
                  <TableCell>
                    {user.active ? (
                      <Badge variant="secondary">Activo</Badge>
                    ) : (
                      <Badge variant="outline">Desactivado</Badge>
                    )}
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground xl:table-cell">
                    {user.lastLoginAt ? formatDateTime(user.lastLoginAt) : "Nunca"}
                  </TableCell>
                  <TableCell className="text-right">
                    {(user.role === "SELLER" || user.id === me.userId) && (
                      <UserRowActions
                        userId={user.id}
                        userName={user.name}
                        active={user.active}
                        canToggle={user.role === "SELLER"}
                      />
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card className="h-fit">
        <CardHeader>
          <CardTitle>Nuevo vendedor</CardTitle>
          <CardDescription>Va a poder vender y consultar stock, sin ver costos.</CardDescription>
        </CardHeader>
        <CardContent>
          <CreateSellerForm />
        </CardContent>
      </Card>
    </div>
  );
}
