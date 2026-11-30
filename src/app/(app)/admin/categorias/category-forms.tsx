"use client";

import { useActionState, useEffect, useRef, useState } from "react";

import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { initialActionResult } from "@/lib/action-result";

import { createCategoryAction, renameCategoryAction, setCategoryActiveAction } from "./actions";

export function CreateCategoryForm() {
  const [result, action, pending] = useActionState(createCategoryAction, initialActionResult);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (result.ok && result.message) formRef.current?.reset();
  }, [result]);

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <Label htmlFor="category-name">Nombre</Label>
        <Input id="category-name" name="name" required autoComplete="off" />
      </div>
      <FormMessage result={result} />
      <Button type="submit" disabled={pending}>
        {pending ? "Creando…" : "Crear categoría"}
      </Button>
    </form>
  );
}

export function CategoryRowActions({
  id,
  name,
  active,
}: {
  id: string;
  name: string;
  active: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [renameResult, renameAction, renamePending] = useActionState(
    renameCategoryAction,
    initialActionResult,
  );
  const [toggleResult, toggleAction, togglePending] = useActionState(
    setCategoryActiveAction,
    initialActionResult,
  );

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={() => setEditing((v) => !v)}>
          Renombrar
        </Button>
        <form action={toggleAction}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="active" value={String(!active)} />
          <Button type="submit" size="sm" variant="outline" disabled={togglePending}>
            {active ? "Desactivar" : "Reactivar"}
          </Button>
        </form>
      </div>
      {editing && (
        <form action={renameAction} className="flex items-center gap-2">
          <input type="hidden" name="categoryId" value={id} />
          <Input
            name="name"
            defaultValue={name}
            aria-label={`Nuevo nombre para ${name}`}
            required
            className="w-48"
          />
          <Button type="submit" size="sm" disabled={renamePending}>
            Guardar
          </Button>
        </form>
      )}
      <FormMessage result={renameResult} />
      {!toggleResult.ok && <FormMessage result={toggleResult} />}
    </div>
  );
}
