"use client";

import { useActionState } from "react";

import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { initialActionResult } from "@/lib/action-result";

import { setProductActiveAction } from "./actions";

export function ProductActiveToggle({
  id,
  name,
  active,
}: {
  id: string;
  name: string;
  active: boolean;
}) {
  const [result, action, pending] = useActionState(setProductActiveAction, initialActionResult);
  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (active && !window.confirm(`¿Desactivar "${name}"? Deja de aparecer para vender.`)) {
          event.preventDefault();
        }
      }}
      className="flex flex-col items-end gap-1"
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="active" value={String(!active)} />
      <Button type="submit" variant={active ? "destructive" : "outline"} disabled={pending}>
        {active ? "Desactivar" : "Reactivar"}
      </Button>
      {!result.ok && <FormMessage result={result} />}
    </form>
  );
}
