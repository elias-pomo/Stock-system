import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { requirePageUser, requireSession } from "@/server/auth/session";
import { listCategories, suggestNextProductCode } from "@/server/services/catalog";

import { ProductForm } from "../product-form";

export const metadata: Metadata = { title: "Nuevo producto · [NOMBRE]" };

export default function NewProductPage() {
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <h1 className="text-3xl font-semibold">Nuevo producto</h1>
      <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
        <NewProductContent />
      </Suspense>
    </div>
  );
}

async function NewProductContent() {
  await requirePageUser(["ADMIN"]);
  const session = await requireSession();
  const [categories, suggestedSku] = await Promise.all([
    listCategories(session),
    suggestNextProductCode(session),
  ]);
  return (
    <Card>
      <CardContent>
        <ProductForm categories={categories} suggestedSku={suggestedSku} />
      </CardContent>
    </Card>
  );
}
