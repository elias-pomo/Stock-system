import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePageUser } from "@/server/auth/session";

export const metadata: Metadata = { title: "Inicio · [NOMBRE]" };

export default function HomePage() {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
      <HomeContent />
    </Suspense>
  );
}

async function HomeContent() {
  const user = await requirePageUser();
  if (user.role === "SUPERADMIN") redirect("/negocios");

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
            {user.role === "ADMIN"
              ? "Por ahora podés gestionar los usuarios de tu negocio. Productos, stock, caja y métricas llegan en las próximas fases."
              : "La caja y la consulta de stock llegan en las próximas fases."}
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}
