"use client";

import Link from "next/link";
import { useActionState } from "react";

import { FormMessage } from "@/components/form-message";
import { NativeSelect } from "@/components/native-select";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { initialActionResult } from "@/lib/action-result";

import { createProductAction, updateProductAction } from "./actions";

export type ProductFormValues = {
  productId?: string;
  name: string;
  barcode: string;
  sku: string;
  categoryId: string;
  price: string;
  cost: string;
  minStock: string;
};

type Props = {
  categories: { id: string; name: string }[];
  initial?: ProductFormValues;
};

export function ProductForm({ categories, initial }: Props) {
  const isEdit = Boolean(initial?.productId);
  const [result, action, pending] = useActionState(
    isEdit ? updateProductAction : createProductAction,
    initialActionResult,
  );

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      {initial?.productId && <input type="hidden" name="productId" value={initial.productId} />}
      <Field
        label="Nombre"
        name="name"
        defaultValue={initial?.name}
        required
        className="sm:col-span-2"
      />
      <Field
        label="Código de barras"
        name="barcode"
        defaultValue={initial?.barcode}
        hint="Opcional. Podés escanearlo con el lector."
        inputMode="numeric"
      />
      <Field label="Código interno (SKU)" name="sku" defaultValue={initial?.sku} hint="Opcional." />
      <div className="flex flex-col gap-2">
        <Label htmlFor="categoryId">Categoría</Label>
        <NativeSelect id="categoryId" name="categoryId" defaultValue={initial?.categoryId ?? ""}>
          <option value="">Sin categoría</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </NativeSelect>
      </div>
      <Field
        label="Stock mínimo"
        name="minStock"
        defaultValue={initial?.minStock ?? "0"}
        inputMode="numeric"
        hint="Avisa cuando el stock llega a este número."
      />
      {!isEdit && (
        <Field
          label="Stock inicial"
          name="initialStock"
          defaultValue="0"
          inputMode="numeric"
          hint="Cantidad que tenés hoy. Después se cambia con compras o ajustes."
        />
      )}
      <Field
        label="Precio de venta ($)"
        name="price"
        defaultValue={initial?.price}
        required
        inputMode="decimal"
        hint="Final, con IVA incluido. Ej: 1234,50"
      />
      <Field
        label="Costo ($)"
        name="cost"
        defaultValue={initial?.cost}
        inputMode="decimal"
        hint="Opcional. Solo lo ve el administrador."
      />
      <div className="flex flex-col gap-3 sm:col-span-2">
        <FormMessage result={result} />
        <div className="flex gap-2">
          <Button type="submit" disabled={pending}>
            {pending ? "Guardando…" : isEdit ? "Guardar cambios" : "Crear producto"}
          </Button>
          <Link href="/admin/productos" className={buttonVariants({ variant: "ghost" })}>
            Volver a la lista
          </Link>
        </div>
      </div>
    </form>
  );
}

function Field({
  label,
  name,
  hint,
  className,
  ...props
}: {
  label: string;
  name: string;
  hint?: string;
  className?: string;
} & React.ComponentProps<"input">) {
  return (
    <div className={`flex flex-col gap-2 ${className ?? ""}`}>
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} autoComplete="off" {...props} />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
