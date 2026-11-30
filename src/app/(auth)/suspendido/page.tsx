import type { Metadata } from "next";

import { buttonVariants } from "@/components/ui/button";
import { HAWKEN_CONTACT } from "@/lib/platform";

export const metadata: Metadata = { title: "Negocio suspendido · [NOMBRE]" };

export default function SuspendedPage() {
  return (
    <div className="flex max-w-md flex-col items-center gap-4 text-center">
      <h1 className="text-3xl font-semibold">Negocio suspendido</h1>
      <p className="text-muted-foreground">
        El acceso de tu negocio está suspendido. Para reactivarlo, comunicate con Hawken.
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <a
          href={`mailto:${HAWKEN_CONTACT.email}`}
          className={buttonVariants({ variant: "outline" })}
        >
          {HAWKEN_CONTACT.email}
        </a>
        <a
          href={HAWKEN_CONTACT.whatsappUrl}
          target="_blank"
          rel="noreferrer"
          className={buttonVariants()}
        >
          WhatsApp {HAWKEN_CONTACT.whatsapp}
        </a>
      </div>
    </div>
  );
}
