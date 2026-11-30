"use client";

import Link from "next/link";
import { startTransition, useActionState, type FormEvent } from "react";

import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCents } from "@/lib/money";

import { importAction, type ImportState } from "./actions";

const initialState: ImportState = { step: "idle" };

export function ImportForm() {
  const [state, action, pending] = useActionState(importAction, initialState);

  // Se envía a mano (en vez de <form action>) para que React no vacíe el campo del archivo:
  // así se puede confirmar la importación con el mismo archivo de la vista previa.
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const formData = new FormData(event.currentTarget, submitter);
    startTransition(() => action(formData));
  }

  const summary = state.step === "preview" || state.step === "done" ? state.summary : null;

  return (
    <div className="flex flex-col gap-6">
      <a
        href="/admin/productos/importar/plantilla"
        className={buttonVariants({ variant: "outline", className: "w-fit" })}
        download
      >
        Descargar plantilla .xlsx
      </a>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3 border-t border-border pt-6">
        <h2 className="font-heading text-base font-medium">2. Subí el archivo completo</h2>
        <div className="flex flex-col gap-2">
          <Label htmlFor="file">Archivo .xlsx</Label>
          <Input
            id="file"
            name="file"
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            required
          />
        </div>

        {state.step === "error" && (
          <p role="alert" className="text-sm text-destructive">
            {state.error}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            variant={state.step === "preview" ? "outline" : "default"}
            disabled={pending}
            name="mode"
            value="preview"
          >
            {pending ? "Procesando…" : "Ver vista previa"}
          </Button>
          {state.step === "preview" && state.summary.validCount > 0 && (
            <Button type="submit" disabled={pending} name="mode" value="confirm">
              Importar {state.summary.validCount}{" "}
              {state.summary.validCount === 1 ? "producto" : "productos"}
            </Button>
          )}
        </div>
      </form>

      {state.step === "done" && (
        <div role="status" className="rounded-lg border border-border bg-accent p-4 text-sm">
          <p className="font-medium text-accent-foreground">
            Listo: se importaron {state.imported} {state.imported === 1 ? "producto" : "productos"}.
          </p>
          <Link href="/admin/productos" className="underline">
            Ver la lista de productos
          </Link>
        </div>
      )}

      {summary && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2 text-sm">
            <Badge variant="secondary">{summary.validCount} filas correctas</Badge>
            <Badge variant={summary.errors.length > 0 ? "destructive" : "outline"}>
              {summary.errors.length} filas con error
            </Badge>
            {summary.newCategories.length > 0 && (
              <Badge variant="outline">Categorías nuevas: {summary.newCategories.join(", ")}</Badge>
            )}
          </div>

          {summary.errors.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-medium">
                Filas con error{" "}
                {state.step === "preview" ? "(no se van a importar)" : "(no se importaron)"}
              </h3>
              <Table aria-label="Filas con error">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-20">Fila</TableHead>
                    <TableHead>Qué corregir</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {summary.errors.slice(0, 200).map((error) => (
                    <TableRow key={error.rowNumber}>
                      <TableCell className="font-mono">{error.rowNumber}</TableCell>
                      <TableCell className="whitespace-normal">
                        {error.messages.join(" ")}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {summary.errors.length > 200 && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Se muestran las primeras 200 filas con error de {summary.errors.length}.
                </p>
              )}
            </div>
          )}

          {state.step === "preview" && summary.preview.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-medium">
                Primeras filas correctas
                {summary.validCount > 10 ? " (de " + summary.validCount + ")" : ""}
              </h3>
              <Table aria-label="Vista previa">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-20">Fila</TableHead>
                    <TableHead>Producto</TableHead>
                    <TableHead>Categoría</TableHead>
                    <TableHead className="text-right">Precio</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {summary.preview.map((row) => (
                    <TableRow key={row.rowNumber}>
                      <TableCell className="font-mono">{row.rowNumber}</TableCell>
                      <TableCell>
                        {row.name}
                        {row.barcode && (
                          <span className="ml-2 font-mono text-xs text-muted-foreground">
                            {row.barcode}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>{row.categoryName ?? "—"}</TableCell>
                      <TableCell className="text-right font-mono">
                        {formatCents(row.priceCents)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
