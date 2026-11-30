"use client";

import { useActionState } from "react";

import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { initialActionResult } from "@/lib/action-result";

import { cashMovementAction, closeCashAction, openCashAction, voidSaleAction } from "./actions";

export function OpenCashForm() {
  const [result, action, pending] = useActionState(openCashAction, initialActionResult);
  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="opening">Monto inicial ($)</Label>
        <Input
          id="opening"
          name="opening"
          inputMode="decimal"
          defaultValue="0"
          autoFocus
          required
        />
      </div>
      <FormMessage result={result} />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Abriendo…" : "Abrir caja"}
      </Button>
    </form>
  );
}

export function CashMovementForm() {
  const [result, action, pending] = useActionState(cashMovementAction, initialActionResult);
  return (
    <form action={action} className="flex flex-col gap-4">
      <fieldset className="flex gap-4">
        <legend className="mb-2 text-sm font-medium">Tipo</legend>
        <label className="flex items-center gap-2 text-sm">
          <input type="radio" name="type" value="OUT" defaultChecked className="accent-primary" />
          Retiro
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="radio" name="type" value="IN" className="accent-primary" />
          Ingreso
        </label>
      </fieldset>
      <div className="flex flex-col gap-2">
        <Label htmlFor="amount">Monto ($)</Label>
        <Input id="amount" name="amount" inputMode="decimal" required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="reason">Motivo</Label>
        <Input id="reason" name="reason" placeholder="Ej: pago al proveedor de pan" required />
      </div>
      <FormMessage result={result} />
      <Button type="submit" disabled={pending}>
        {pending ? "Guardando…" : "Registrar"}
      </Button>
    </form>
  );
}

/** Arqueo ciego: primero se informa lo contado; lo esperado se ve después de cerrar. */
export function CloseCashForm() {
  const [result, action, pending] = useActionState(closeCashAction, initialActionResult);
  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="counted">Efectivo contado ($)</Label>
        <Input id="counted" name="counted" inputMode="decimal" autoFocus required />
        <p className="text-xs text-muted-foreground">
          Contá todo el efectivo de la caja. Lo esperado se muestra después de cerrar.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="note">Nota (opcional)</Label>
        <Input id="note" name="note" placeholder="Ej: faltó cambio" />
      </div>
      <FormMessage result={result} />
      <Button type="submit" disabled={pending}>
        {pending ? "Cerrando…" : "Cerrar caja"}
      </Button>
    </form>
  );
}

export function VoidSaleForm({ saleId }: { saleId: string }) {
  const [result, action, pending] = useActionState(voidSaleAction, initialActionResult);
  if (result.ok && result.message) {
    return (
      <p role="status" className="text-sm text-success">
        {result.message}
      </p>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="saleId" value={saleId} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="void-reason">Motivo de la anulación</Label>
        <Input
          id="void-reason"
          name="reason"
          required
          placeholder="Ej: el cliente devolvió el producto"
        />
      </div>
      <FormMessage result={result} />
      <Button type="submit" variant="destructive" disabled={pending}>
        {pending ? "Anulando…" : "Anular venta"}
      </Button>
    </form>
  );
}
