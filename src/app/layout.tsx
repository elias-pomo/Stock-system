import type { Metadata } from "next";
import { Geist, Geist_Mono, Sora } from "next/font/google";

import "./globals.css";

// Geist para textos de interfaz, Geist Mono para números y códigos, Sora para títulos.
const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const sora = Sora({ variable: "--font-sora", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "[NOMBRE]",
  description: "Stock, ventas y métricas para tu local.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es-AR"
      className={`${geistSans.variable} ${geistMono.variable} ${sora.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
