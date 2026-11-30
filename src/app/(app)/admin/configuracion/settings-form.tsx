"use client";

import { useActionState } from "react";

import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { initialActionResult } from "@/lib/action-result";

import { updateSettingsAction } from "./actions";

type Props = {
  allowNegativeStock: boolean;
  maxSellerDiscountPercent: number;
  ticketHeader: string;
  ticketFooter: string;
};

const textareaClass =
  "min-h-20 w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

export function SettingsForm(props: Props) {
  const [result, action, pending] = useActionState(updateSettingsAction, initialActionResult);

  return (
    <form action={action} className="flex flex-col gap-8">
      <fieldset className="flex flex-col gap-4">
        <legend className="mb-3 text-sm font-semibold tracking-wide text-muted-foreground uppercase">
          Caja
        </legend>
        <div className="flex items-start gap-3">
          <input
            id="allowNegativeStock"
            name="allowNegativeStock"
            type="checkbox"
            defaultChecked={props.allowNegativeStock}
            className="mt-1 size-4 accent-primary"
          />
          <div>
            <Label htmlFor="allowNegativeStock">Permitir vender sin stock</Label>
            <p className="text-xs text-muted-foreground">
              Si está apagado, la caja no deja vender más de lo que hay. Si lo prendés, el stock
              puede quedar negativo hasta que cargues la compra.
            </p>
          </div>
        </div>
        <div className="flex max-w-xs flex-col gap-2">
          <Label htmlFor="maxSellerDiscountPercent">Tope de descuento del vendedor (%)</Label>
          <Input
            id="maxSellerDiscountPercent"
            name="maxSellerDiscountPercent"
            type="number"
            min={0}
            max={100}
            step={1}
            defaultValue={props.maxSellerDiscountPercent}
            required
          />
          <p className="text-xs text-muted-foreground">
            Máximo que un vendedor puede descontar en una venta, sobre el total sin descuentos. El
            administrador no tiene tope.
          </p>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-3 text-sm font-semibold tracking-wide text-muted-foreground uppercase">
          Ticket
        </legend>
        <div className="flex flex-col gap-2">
          <Label htmlFor="ticketHeader">Encabezado</Label>
          <textarea
            id="ticketHeader"
            name="ticketHeader"
            maxLength={500}
            defaultValue={props.ticketHeader}
            className={textareaClass}
            placeholder="Dirección, teléfono, CUIT…"
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="ticketFooter">Pie</Label>
          <textarea
            id="ticketFooter"
            name="ticketFooter"
            maxLength={500}
            defaultValue={props.ticketFooter}
            className={textareaClass}
            placeholder="¡Gracias por tu compra!"
          />
          <p className="text-xs text-muted-foreground">
            El ticket siempre lleva la leyenda “Comprobante no válido como factura”.
          </p>
        </div>
      </fieldset>

      <div className="flex flex-col gap-3">
        <FormMessage result={result} />
        <div>
          <Button type="submit" disabled={pending}>
            {pending ? "Guardando…" : "Guardar configuración"}
          </Button>
        </div>
      </div>
    </form>
  );
}
