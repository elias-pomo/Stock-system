import { redirect } from "next/navigation";
import { Suspense } from "react";

import type { Role } from "@/server/auth/types";
import { requirePageUser } from "@/server/auth/session";

// Después de ingresar, cada perfil va a su pantalla principal.
const HOME_BY_ROLE: Record<Role, string> = {
  SUPERADMIN: "/plataforma",
  ADMIN: "/admin",
  SELLER: "/stock/consulta",
};

export default function HomeRedirectPage() {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
      <HomeRedirect />
    </Suspense>
  );
}

async function HomeRedirect(): Promise<never> {
  const user = await requirePageUser();
  redirect(HOME_BY_ROLE[user.role]);
}
