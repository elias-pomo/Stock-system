import Link from "next/link";

import { BrandBackdrop, BrandName } from "@/components/brand-backdrop";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="dark relative isolate flex flex-1 flex-col overflow-hidden bg-background text-foreground">
      <BrandBackdrop />
      <header className="px-6 py-5">
        <Link href="/" className="text-lg">
          <BrandName />
        </Link>
      </header>
      <div className="flex flex-1 items-center justify-center px-4 py-12">{children}</div>
      <footer className="pb-8 text-center font-mono text-xs text-muted-foreground">
        por Hawken
      </footer>
    </main>
  );
}
