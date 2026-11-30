import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePageUser, requireSession } from "@/server/auth/session";
import { getMyCashState } from "@/server/services/cash";

import { OpenCashForm } from "../cash-forms";

export const metadata: Metadata = { title: "Abrir caja · [NOMBRE]" };

export default function OpenCashPage() {
  return (
    <div className="mx-auto flex max-w-md flex-col gap-6">
      <h1 className="text-3xl font-semibold">Abrir caja</h1>
      <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
        <OpenCashContent />
      </Suspense>
    </div>
  );
}

async function OpenCashContent() {
  await requirePageUser(["ADMIN", "SELLER"]);
  // Si ya tiene una caja abierta, va directo a vender.
  if (await getMyCashState(await requireSession())) redirect("/caja");
  return (
    <Card>
      <CardHeader>
        <CardTitle>¿Con cuánto efectivo arrancás?</CardTitle>
        <CardDescription>
          Contá el cambio que hay en la caja antes de empezar a vender.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <OpenCashForm />
      </CardContent>
    </Card>
  );
}
