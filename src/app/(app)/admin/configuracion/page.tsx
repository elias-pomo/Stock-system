import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { requirePageUser, requireSession } from "@/server/auth/session";
import { getMySettings } from "@/server/services/settings";

import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Configuración · [NOMBRE]" };

export default function SettingsPage() {
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="text-3xl font-semibold">Configuración</h1>
        <p className="text-muted-foreground">Reglas de la caja y datos del ticket.</p>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
        <SettingsContent />
      </Suspense>
    </div>
  );
}

async function SettingsContent() {
  await requirePageUser(["ADMIN"]);
  const { settings } = await getMySettings(await requireSession());
  return (
    <Card>
      <CardContent>
        <SettingsForm
          allowNegativeStock={settings.allowNegativeStock}
          maxSellerDiscountPercent={settings.maxSellerDiscountPercent}
          ticketHeader={settings.ticketHeader}
          ticketFooter={settings.ticketFooter}
        />
      </CardContent>
    </Card>
  );
}
