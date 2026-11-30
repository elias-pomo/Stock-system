"use client";

import { useActionState, useEffect, useRef } from "react";

import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { initialActionResult } from "@/lib/action-result";

import { createSellerAction } from "./actions";

export function CreateSellerForm() {
  const [result, action, pending] = useActionState(createSellerAction, initialActionResult);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (result.ok && result.message) formRef.current?.reset();
  }, [result]);

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="seller-name">Nombre</Label>
        <Input id="seller-name" name="name" required autoComplete="off" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="seller-email">Email</Label>
        <Input id="seller-email" name="email" type="email" required autoComplete="off" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="seller-password">Contraseña inicial</Label>
        <Input
          id="seller-password"
          name="password"
          type="password"
          required
          autoComplete="new-password"
        />
        <p className="text-xs text-muted-foreground">Mínimo 8 caracteres.</p>
      </div>
      <FormMessage result={result} />
      <Button type="submit" disabled={pending}>
        {pending ? "Creando…" : "Crear vendedor"}
      </Button>
    </form>
  );
}
