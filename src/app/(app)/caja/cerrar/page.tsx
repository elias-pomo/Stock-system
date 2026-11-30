import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePageUser, requireSession } from "@/server/auth/session";
import { getMyCashState } from "@/server/services/cash";

import { CloseCashForm } from "../cash-forms";

export const metadata: Metadata = { title: "Cerrar caja · [NOMBRE]" };

export default function CloseCashPage() {
  return (
    <div className="mx-auto flex max-w-md flex-col gap-6">
      <h1 className="text-3xl font-semibold">Cerrar caja</h1>
      <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
        <CloseCashContent />
      </Suspense>
    </div>
  );
}

async function CloseCashContent() {
  await requirePageUser(["ADMIN", "SELLER"]);
  const cash = await getMyCashState(await requireSession());
  if (!cash) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-muted-foreground">No tenés una caja abierta.</p>
        <Link href="/caja" className={buttonVariants()}>
          Ir a la caja
        </Link>
      </div>
    );
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Arqueo</CardTitle>
        <CardDescription>
          Después de cerrar no vas a poder vender con esta caja hasta abrir una nueva.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <CloseCashForm />
      </CardContent>
    </Card>
  );
}
