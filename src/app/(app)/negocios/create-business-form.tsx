"use client";

import { useActionState, useEffect, useRef } from "react";

import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { initialActionResult } from "@/lib/action-result";

import { createBusinessAction } from "./actions";

export function CreateBusinessForm() {
  const [result, action, pending] = useActionState(createBusinessAction, initialActionResult);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (result.ok && result.message) formRef.current?.reset();
  }, [result]);

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-4">
      <Field label="Nombre del negocio" name="name" placeholder="Kiosco Centro" />
      <Field
        label="Identificador"
        name="slug"
        placeholder="kiosco-centro"
        hint="Minúsculas, números y guiones."
      />
      <div className="mt-2 border-t border-border pt-4">
        <p className="mb-3 text-sm font-medium">Primer administrador</p>
        <div className="flex flex-col gap-4">
          <Field label="Nombre" name="adminName" />
          <Field label="Email" name="adminEmail" type="email" />
          <Field
            label="Contraseña inicial"
            name="adminPassword"
            type="password"
            hint="Mínimo 8 caracteres. Pasásela al admin por un canal privado."
          />
        </div>
      </div>
      <FormMessage result={result} />
      <Button type="submit" disabled={pending}>
        {pending ? "Creando…" : "Crear negocio"}
      </Button>
    </form>
  );
}

function Field({
  label,
  name,
  type = "text",
  placeholder,
  hint,
}: {
  label: string;
  name: string;
  type?: string;
  placeholder?: string;
  hint?: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={name}>{label}</Label>
      <Input
        id={name}
        name={name}
        type={type}
        placeholder={placeholder}
        required
        autoComplete="off"
      />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
