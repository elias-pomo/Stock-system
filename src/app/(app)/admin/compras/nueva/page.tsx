import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { todayInTimeZone } from "@/lib/dates";
import { requirePageUser, requireSession } from "@/server/auth/session";
import { listSuppliers } from "@/server/services/purchasing";

import { PurchaseForm } from "../purchase-form";

export const metadata: Metadata = { title: "Nueva compra · [NOMBRE]" };

export default function NewPurchasePage() {
  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <div>
        <h1 className="text-3xl font-semibold">Nueva compra</h1>
        <p className="text-muted-foreground">
          Al confirmar, suma el stock y deja el costo de esta compra en cada producto.
        </p>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
        <NewPurchaseContent />
      </Suspense>
    </div>
  );
}

async function NewPurchaseContent() {
  await requirePageUser(["ADMIN"]);
  const suppliers = await listSuppliers(await requireSession());

  if (suppliers.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-start gap-3">
          <p>Para registrar una compra primero cargá un proveedor.</p>
          <Link href="/admin/proveedores" className={buttonVariants()}>
            Ir a proveedores
          </Link>
        </CardContent>
      </Card>
    );
  }
  return (
    <Card>
      <CardContent>
        <PurchaseForm
          suppliers={suppliers.map(({ id, name }) => ({ id, name }))}
          today={todayInTimeZone()}
        />
      </CardContent>
    </Card>
  );
}
