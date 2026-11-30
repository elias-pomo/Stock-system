"use client";

import { useActionState, useEffect, useRef, useState } from "react";

import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { initialActionResult } from "@/lib/action-result";

import { createSupplierAction, setSupplierActiveAction, updateSupplierAction } from "./actions";

type Supplier = {
  id: string;
  name: string;
  phone: string | null;
  taxId: string | null;
  notes: string | null;
  active: boolean;
};

function SupplierFields({ idPrefix, initial }: { idPrefix: string; initial?: Supplier }) {
  const id = (name: string) => `${idPrefix}-${name}`;
  return (
    <>
      <div className="flex flex-col gap-1">
        <Label htmlFor={id("name")}>Nombre</Label>
        <Input
          id={id("name")}
          name="name"
          defaultValue={initial?.name}
          required
          autoComplete="off"
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={id("phone")}>Teléfono</Label>
        <Input id={id("phone")} name="phone" defaultValue={initial?.phone ?? ""} inputMode="tel" />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={id("taxId")}>CUIT</Label>
        <Input
          id={id("taxId")}
          name="taxId"
          defaultValue={initial?.taxId ?? ""}
          placeholder="Opcional, 11 números"
          inputMode="numeric"
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={id("notes")}>Notas</Label>
        <Input id={id("notes")} name="notes" defaultValue={initial?.notes ?? ""} />
      </div>
    </>
  );
}

export function CreateSupplierForm() {
  const [result, action, pending] = useActionState(createSupplierAction, initialActionResult);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (result.ok && result.message) formRef.current?.reset();
  }, [result]);

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-3">
      <SupplierFields idPrefix="new-supplier" />
      <FormMessage result={result} />
      <Button type="submit" disabled={pending}>
        {pending ? "Creando…" : "Crear proveedor"}
      </Button>
    </form>
  );
}

export function SupplierRowActions({ supplier }: { supplier: Supplier }) {
  const [editing, setEditing] = useState(false);
  const [editResult, editAction, editPending] = useActionState(
    updateSupplierAction,
    initialActionResult,
  );
  const [toggleResult, toggleAction, togglePending] = useActionState(
    setSupplierActiveAction,
    initialActionResult,
  );

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={() => setEditing((v) => !v)}>
          Editar
        </Button>
        <form action={toggleAction}>
          <input type="hidden" name="id" value={supplier.id} />
          <input type="hidden" name="active" value={String(!supplier.active)} />
          <Button type="submit" size="sm" variant="outline" disabled={togglePending}>
            {supplier.active ? "Desactivar" : "Reactivar"}
          </Button>
        </form>
      </div>
      {editing && (
        <form action={editAction} className="flex w-72 flex-col gap-2 text-left">
          <input type="hidden" name="supplierId" value={supplier.id} />
          <SupplierFields idPrefix={`edit-${supplier.id}`} initial={supplier} />
          <Button type="submit" size="sm" disabled={editPending}>
            Guardar
          </Button>
        </form>
      )}
      <FormMessage result={editResult} />
      {!toggleResult.ok && <FormMessage result={toggleResult} />}
    </div>
  );
}
