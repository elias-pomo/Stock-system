import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePageUser } from "@/server/auth/session";

import { ImportForm } from "./import-form";

export const metadata: Metadata = { title: "Importar productos · [NOMBRE]" };

export default function ImportProductsPage() {
  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <div>
        <h1 className="text-3xl font-semibold">Importar productos</h1>
        <p className="text-muted-foreground">
          Cargá muchos productos de una vez desde un Excel. Primero ves una vista previa con los
          errores y después confirmás.
        </p>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
        <ImportContent />
      </Suspense>
    </div>
  );
}

async function ImportContent() {
  await requirePageUser(["ADMIN"]);
  return (
    <Card>
      <CardHeader>
        <CardTitle>1. Descargá la plantilla</CardTitle>
        <CardDescription>
          Nombre y Precio son obligatorios. Si una categoría no existe, se crea sola. El stock
          inicial se carga más adelante, desde la pantalla de stock.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ImportForm />
      </CardContent>
    </Card>
  );
}
