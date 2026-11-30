"use client";

import { useActionState } from "react";

import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { initialActionResult } from "@/lib/action-result";

import { voidPurchaseAction } from "./actions";

export function VoidPurchaseForm({ purchaseId }: { purchaseId: string }) {
  const [result, action, pending] = useActionState(voidPurchaseAction, initialActionResult);
  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (!window.confirm("¿Anular esta compra? Se resta el stock que sumó.")) {
          event.preventDefault();
        }
      }}
      className="flex flex-col gap-3"
    >
      <input type="hidden" name="purchaseId" value={purchaseId} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="void-reason">Motivo de la anulación</Label>
        <Input
          id="void-reason"
          name="reason"
          required
          placeholder="Ej: factura cargada dos veces"
        />
      </div>
      <FormMessage result={result} />
      <Button type="submit" variant="destructive" disabled={pending} className="w-fit">
        {pending ? "Anulando…" : "Anular compra"}
      </Button>
    </form>
  );
}
