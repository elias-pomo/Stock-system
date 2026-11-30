import type { Metadata } from "next";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Sin permiso · [NOMBRE]" };

export default function NoPermissionPage() {
  return (
    <div className="flex max-w-md flex-col items-center gap-4 text-center">
      <h1 className="text-3xl font-semibold">Sin permiso</h1>
      <p className="text-muted-foreground">
        Tu perfil no puede entrar a esta pantalla. Si creés que es un error, hablá con el
        administrador de tu negocio.
      </p>
      <Link href="/inicio" className={buttonVariants({ variant: "outline" })}>
        Volver al inicio
      </Link>
    </div>
  );
}
