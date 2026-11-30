import Link from "next/link";
import { Suspense } from "react";

import { BrandName } from "@/components/brand-backdrop";

import { AppNav } from "./app-nav";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex flex-1 flex-col bg-background">
      <header className="sticky top-0 z-20 border-b border-border bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-6 px-4">
          <Link href="/inicio" className="text-lg">
            <BrandName />
          </Link>
          {/* El menú depende del perfil: se lee la sesión dentro de un Suspense */}
          <Suspense fallback={<div className="flex-1" />}>
            <AppNav />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
    </div>
  );
}
