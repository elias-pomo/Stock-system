"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { initialActionResult } from "@/lib/action-result";

import { setBusinessSuspendedAction } from "./actions";

export function BusinessStatusButton({
  businessId,
  businessName,
  suspended,
}: {
  businessId: string;
  businessName: string;
  suspended: boolean;
}) {
  const [result, action, pending] = useActionState(setBusinessSuspendedAction, initialActionResult);

  return (
    <form
      action={action}
      onSubmit={(event) => {
        const question = suspended
          ? `¿Reactivar "${businessName}"? Sus usuarios van a poder ingresar de nuevo.`
          : `¿Suspender "${businessName}"? Sus usuarios no van a poder ingresar y se cierran sus sesiones.`;
        if (!window.confirm(question)) event.preventDefault();
      }}
      className="flex flex-col items-end gap-1"
    >
      <input type="hidden" name="businessId" value={businessId} />
      <input type="hidden" name="suspend" value={String(!suspended)} />
      <Button
        type="submit"
        size="sm"
        variant={suspended ? "outline" : "destructive"}
        disabled={pending}
      >
        {suspended ? "Reactivar" : "Suspender"}
      </Button>
      {!result.ok && <p className="text-xs text-destructive">{result.error}</p>}
    </form>
  );
}
