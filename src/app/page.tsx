import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

export default function HomePage() {
  return (
    <main className="dark relative isolate flex flex-1 flex-col overflow-hidden bg-background text-foreground">
      {/* Brillo de fondo con el degradé de marca */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-48 left-1/2 -z-10 h-[36rem] w-[60rem] -translate-x-1/2 rounded-full opacity-25 blur-3xl"
        style={{ backgroundImage: "var(--brand-gradient)" }}
      />
      {/* Grilla sutil */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 [background-image:linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_70%)] [background-size:56px_56px]"
      />

      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-8 px-6 py-24 text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card/60 px-3 py-1 font-mono text-xs text-muted-foreground backdrop-blur">
          <span className="size-1.5 rounded-full bg-volt shadow-[0_0_12px_var(--volt)]" />
          En construcción
        </span>

        <h1 className="text-5xl font-semibold sm:text-7xl">
          <span
            className="bg-clip-text text-transparent"
            style={{ backgroundImage: "var(--brand-gradient)" }}
          >
            [NOMBRE]
          </span>
        </h1>

        <p className="max-w-xl text-lg text-balance text-muted-foreground sm:text-xl">
          Stock, ventas y métricas para tu local, en un solo lugar y en tiempo real.
        </p>

        <Link href="/login" className={buttonVariants({ size: "lg" })}>
          Ingresar
        </Link>
      </div>

      <footer className="pb-8 text-center font-mono text-xs text-muted-foreground">
        por Hawken
      </footer>
    </main>
  );
}
