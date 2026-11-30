import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePageUser } from "@/server/auth/session";

export const metadata: Metadata = { title: "Inicio · [NOMBRE]" };

export default function AdminHomePage() {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
      <AdminHome />
    </Suspense>
  );
}

async function AdminHome() {
  const user = await requirePageUser(["ADMIN"]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-semibold">Hola, {user.name}</h1>
        <p className="text-muted-foreground">{user.businessName}</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Tu panel está en construcción</CardTitle>
          <CardDescription>
            Ya podés cargar productos, categorías y usuarios. Stock, caja y métricas llegan en las
            próximas fases.
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}
