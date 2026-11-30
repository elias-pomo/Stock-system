import { formatDateTime } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { PAYMENT_METHOD_LABEL } from "@/lib/payment-methods";
import { cn } from "@/lib/utils";

export type TicketData = {
  ticketNumber: number;
  createdAt: Date;
  status: "COMPLETED" | "VOIDED";
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  voidReason: string | null;
  businessName: string;
  ticketHeader: string;
  ticketFooter: string;
  timezone: string;
  seller: { name: string };
  items: {
    id: string;
    productName: string;
    quantity: number;
    unitPriceCents: number;
    discountCents: number;
    totalCents: number;
  }[];
  payments: {
    method: string;
    amountCents: number;
    receivedCents: number | null;
    changeCents: number | null;
  }[];
};

/** Ticket de una venta, para la pantalla y para imprimir (A4 o papel angosto). */
export function TicketView({ ticket, narrow = false }: { ticket: TicketData; narrow?: boolean }) {
  const cashChange = ticket.payments.reduce((sum, p) => sum + (p.changeCents ?? 0), 0);
  return (
    <article
      aria-label={`Ticket ${ticket.ticketNumber}`}
      className={cn(
        "print-area mx-auto w-full max-w-sm rounded-lg border bg-card p-5 font-mono text-sm",
        narrow && "print-narrow",
      )}
    >
      <header className="text-center">
        <p className="font-sans text-base font-semibold">{ticket.businessName}</p>
        {ticket.ticketHeader && (
          <p className="text-xs whitespace-pre-line text-muted-foreground">{ticket.ticketHeader}</p>
        )}
        <p className="mt-2">Ticket N.º {String(ticket.ticketNumber).padStart(6, "0")}</p>
        <p className="text-xs">{formatDateTime(ticket.createdAt, ticket.timezone)}</p>
        <p className="text-xs">Atendió: {ticket.seller.name}</p>
        {ticket.status === "VOIDED" && (
          <p className="mt-2 font-sans font-bold text-destructive">
            ANULADA{ticket.voidReason ? `: ${ticket.voidReason}` : ""}
          </p>
        )}
      </header>
      <hr className="my-3 border-dashed" />
      <ul className="flex flex-col gap-1.5">
        {ticket.items.map((item) => (
          <li key={item.id}>
            <p>{item.productName}</p>
            <p className="flex justify-between text-xs">
              <span>
                {item.quantity} × {formatCents(item.unitPriceCents)}
                {item.discountCents > 0 && ` − ${formatCents(item.discountCents)}`}
              </span>
              <span>{formatCents(item.totalCents)}</span>
            </p>
          </li>
        ))}
      </ul>
      <hr className="my-3 border-dashed" />
      {ticket.discountCents > 0 && (
        <>
          <p className="flex justify-between">
            <span>Subtotal</span>
            <span>{formatCents(ticket.subtotalCents)}</span>
          </p>
          <p className="flex justify-between">
            <span>Descuento</span>
            <span>− {formatCents(ticket.discountCents)}</span>
          </p>
        </>
      )}
      <p className="flex justify-between text-base font-bold">
        <span>TOTAL</span>
        <span>{formatCents(ticket.totalCents)}</span>
      </p>
      <div className="mt-2 flex flex-col gap-0.5 text-xs">
        {ticket.payments.map((payment, index) => (
          <p key={index} className="flex justify-between">
            <span>
              {PAYMENT_METHOD_LABEL[payment.method] ?? payment.method}
              {payment.receivedCents !== null &&
                payment.receivedCents !== payment.amountCents &&
                ` (pagó ${formatCents(payment.receivedCents)})`}
            </span>
            <span>{formatCents(payment.amountCents)}</span>
          </p>
        ))}
        {cashChange > 0 && (
          <p className="flex justify-between font-semibold">
            <span>Vuelto</span>
            <span>{formatCents(cashChange)}</span>
          </p>
        )}
      </div>
      <hr className="my-3 border-dashed" />
      {ticket.ticketFooter && (
        <p className="text-center text-xs whitespace-pre-line">{ticket.ticketFooter}</p>
      )}
      <p className="mt-1 text-center text-xs font-semibold">Comprobante no válido como factura</p>
    </article>
  );
}
