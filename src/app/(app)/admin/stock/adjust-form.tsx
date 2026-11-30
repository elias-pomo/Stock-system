"use client";

import { useActionState, useEffect, useRef, useState } from "react";

import { FormMessage } from "@/components/form-message";
import { NativeSelect } from "@/components/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { initialActionResult } from "@/lib/action-result";

import { adjustStockAction } from "./actions";

const REASONS = [
  ["COUNT_DIFFERENCE", "Diferencia de conteo"],
  ["BREAKAGE", "Rotura"],
  ["EXPIRED", "Vencido"],
  ["THEFT", "Robo o faltante"],
  ["OTHER", "Otro (explicalo en la nota)"],
] as const;

export function AdjustStockForm({
  productId,
  productName,
}: {
  productId: string;
  productName: string;
}) {
  const [open, setOpen] = useState(false);
  const [result, action, pending] = useActionState(adjustStockAction, initialActionResult);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (result.ok && result.message) formRef.current?.reset();
  }, [result]);

  if (!open) {
    return (
      <div className="flex flex-col items-end gap-1">
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
          Ajustar
        </Button>
        <FormMessage result={result} />
      </div>
    );
  }

  const id = (name: string) => `${name}-${productId}`;
  return (
    <form
      ref={formRef}
      action={action}
      aria-label={`Ajustar stock de ${productName}`}
      className="flex w-72 flex-col gap-2 text-left"
    >
      <input type="hidden" name="productId" value={productId} />
      <div className="grid grid-cols-2 gap-2">
        <div className="flex flex-col gap-1">
          <Label htmlFor={id("direction")}>Tipo</Label>
          <NativeSelect id={id("direction")} name="direction" defaultValue="in">
            <option value="in">Sumar</option>
            <option value="out">Restar</option>
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor={id("amount")}>Cantidad</Label>
          <Input id={id("amount")} name="amount" inputMode="numeric" required />
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={id("reason")}>Motivo</Label>
        <NativeSelect id={id("reason")} name="reason" defaultValue="" required>
          <option value="" disabled>
            Elegí el motivo
          </option>
          {REASONS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={id("note")}>Nota</Label>
        <Input id={id("note")} name="note" placeholder="Opcional, salvo en Otro" />
      </div>
      <FormMessage result={result} />
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Guardando…" : "Guardar ajuste"}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Cerrar
        </Button>
      </div>
    </form>
  );
}
