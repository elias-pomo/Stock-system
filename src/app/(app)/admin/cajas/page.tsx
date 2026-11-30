import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Pagination } from "@/components/pagination";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { requirePageUser, requireSession } from "@/server/auth/session";
import { listCashSessions } from "@/server/services/cash";
import { getMySettings } from "@/server/services/settings";

export const metadata: Metadata = { title: "Cajas · [NOMBRE]" };

export default function CashSessionsPage({ searchParams }: PageProps<"/admin/cajas">) {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-semibold">Cajas</h1>
        <p className="text-muted-foreground">Turnos de caja, cierres y diferencias.</p>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Cargando cajas…</p>}>
        <CashSessionsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function CashSessionsContent({
  searchParams,
}: {
  searchParams: PageProps<"/admin/cajas">["searchParams"];
}) {
  await requirePageUser(["ADMIN"]);
  const session = await requireSession();
  const params = await searchParams;
  const page = Number(typeof params.pagina === "string" ? params.pagina : 1) || 1;
  const [result, { timezone }] = await Promise.all([
    listCashSessions(session, { page }),
    getMySettings(session),
  ]);

  return (
    <Card>
      <CardContent>
        {result.items.length === 0 ? (
          <p className="text-muted-foreground">Todavía no se abrió ninguna caja.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Usuario</TableHead>
                <TableHead>Apertura</TableHead>
                <TableHead>Cierre</TableHead>
                <TableHead className="text-right">Ventas</TableHead>
                <TableHead className="text-right">Esperado</TableHead>
                <TableHead className="text-right">Contado</TableHead>
                <TableHead className="text-right">Diferencia</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.items.map((cash) => (
                <TableRow key={cash.id}>
                  <TableCell>
                    <Link href={`/admin/cajas/${cash.id}`} className="font-medium hover:underline">
                      {cash.user.name}
                    </Link>
                  </TableCell>
                  <TableCell>{formatDateTime(cash.openedAt, timezone)}</TableCell>
                  <TableCell>
                    {cash.closedAt ? (
                      formatDateTime(cash.closedAt, timezone)
                    ) : (
                      <Badge variant="outline">Abierta</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">{cash._count.sales}</TableCell>
                  <TableCell className="text-right font-mono">
                    {cash.expectedCents === null ? "—" : formatCents(cash.expectedCents)}
                  </TableCell>
                  <TableCell className="text-right font-mono">
                    {cash.countedCents === null ? "—" : formatCents(cash.countedCents)}
                  </TableCell>
                  <TableCell
                    className={`text-right font-mono ${
                      cash.differenceCents
                        ? "text-destructive"
                        : cash.differenceCents === 0
                          ? "text-success"
                          : ""
                    }`}
                  >
                    {cash.differenceCents === null ? "—" : formatCents(cash.differenceCents)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <Pagination
          page={result.page}
          pageSize={result.pageSize}
          total={result.total}
          hrefForPage={(p) => `/admin/cajas?pagina=${p}`}
        />
      </CardContent>
    </Card>
  );
}
