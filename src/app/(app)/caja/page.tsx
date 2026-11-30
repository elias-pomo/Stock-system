import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { formatDateTime } from "@/lib/dates";
import { requirePageUser, requireSession } from "@/server/auth/session";
import { getMyCashState } from "@/server/services/cash";
import { getMySettings } from "@/server/services/settings";

import { PosScreen } from "./pos-screen";

export const metadata: Metadata = { title: "Caja · [NOMBRE]" };

export default function CashierPage() {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Cargando caja…</p>}>
      <CashierContent />
    </Suspense>
  );
}

async function CashierContent() {
  const user = await requirePageUser(["ADMIN", "SELLER"]);
  const session = await requireSession();
  const [cash, { settings, timezone }] = await Promise.all([
    getMyCashState(session),
    getMySettings(session),
  ]);

  // Sin caja abierta no se puede vender: lleva a Abrir caja.
  if (!cash) redirect("/caja/abrir");

  return (
    <PosScreen
      userId={user.userId}
      userName={user.name}
      role={user.role === "ADMIN" ? "ADMIN" : "SELLER"}
      openedAtLabel={formatDateTime(cash.openedAt, timezone)}
      maxDiscountPercent={settings.maxSellerDiscountPercent}
      allowNegativeStock={settings.allowNegativeStock}
    />
  );
}
