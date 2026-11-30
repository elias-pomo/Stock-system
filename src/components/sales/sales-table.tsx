import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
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

export function SalesTable({
  items,
  timezone,
  showSeller = false,
}: {
  items: {
    id: string;
    ticketNumber: number;
    createdAt: Date;
    status: "COMPLETED" | "VOIDED";
    totalCents: number;
    seller: { name: string };
    _count: { items: number };
  }[];
  timezone: string;
  showSeller?: boolean;
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Ticket</TableHead>
          <TableHead>Fecha y hora</TableHead>
          {showSeller && <TableHead>Vendedor</TableHead>}
          <TableHead className="text-right">Ítems</TableHead>
          <TableHead className="text-right">Total</TableHead>
          <TableHead />
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((sale) => (
          <TableRow key={sale.id}>
            <TableCell className="font-mono">
              <Link href={`/ventas/${sale.id}`} className="hover:underline">
                {String(sale.ticketNumber).padStart(6, "0")}
              </Link>
            </TableCell>
            <TableCell>{formatDateTime(sale.createdAt, timezone)}</TableCell>
            {showSeller && <TableCell>{sale.seller.name}</TableCell>}
            <TableCell className="text-right">{sale._count.items}</TableCell>
            <TableCell className="text-right font-mono">
              <span className={sale.status === "VOIDED" ? "line-through opacity-60" : ""}>
                {formatCents(sale.totalCents)}
              </span>
            </TableCell>
            <TableCell className="text-right">
              {sale.status === "VOIDED" ? (
                <Badge variant="destructive">Anulada</Badge>
              ) : (
                <Link
                  href={`/ventas/${sale.id}`}
                  className={buttonVariants({ variant: "ghost", size: "sm" })}
                >
                  Ver ticket
                </Link>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
