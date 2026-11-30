"use client";

import Link from "next/link";
import {
  startTransition,
  useActionState,
  useEffect,
  useState,
  useTransition,
  type FormEvent,
} from "react";

import { FormMessage } from "@/components/form-message";
import { NativeSelect } from "@/components/native-select";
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
import { initialActionResult } from "@/lib/action-result";
import { centsToInput, formatCents, parseMoneyToCents } from "@/lib/money";

import { createPurchaseAction, searchProductsForPurchase, type ProductOption } from "./actions";

type Line = { productId: string; name: string; quantity: string; unitCost: string };

export function PurchaseForm({
  suppliers,
  today,
}: {
  suppliers: { id: string; name: string }[];
  today: string;
}) {
  const [result, action, pending] = useActionState(createPurchaseAction, initialActionResult);
  const [lines, setLines] = useState<Line[]>([]);
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<ProductOption[]>([]);
  const [searching, startSearch] = useTransition();

  useEffect(() => {
    const text = query.trim();
    if (text.length < 2) return; // con menos de 2 letras la lista no se muestra
    const timer = setTimeout(() => {
      startSearch(async () => setOptions(await searchProductsForPurchase(text)));
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  function addProduct(product: ProductOption) {
    setLines((current) =>
      current.some((line) => line.productId === product.id)
        ? current
        : [
            ...current,
            {
              productId: product.id,
              name: product.name,
              quantity: "1",
              unitCost: product.costCents > 0 ? centsToInput(product.costCents) : "",
            },
          ],
    );
    setQuery("");
    setOptions([]);
  }

  function updateLine(productId: string, patch: Partial<Line>) {
    setLines((current) =>
      current.map((line) => (line.productId === productId ? { ...line, ...patch } : line)),
    );
  }

  // Total orientativo en pantalla; el que vale es el que calcula el servidor al guardar.
  const total = lines.reduce((sum, line) => {
    const cents = parseMoneyToCents(line.unitCost);
    const quantity = Number(line.quantity);
    return cents !== null && Number.isInteger(quantity) ? sum + cents * quantity : sum;
  }, 0);

  return (
    <form
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        // Envío manual: si el servidor devuelve un error, React no vacía proveedor ni fecha.
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(() => action(formData));
      }}
      className="flex flex-col gap-6"
    >
      <input
        type="hidden"
        name="items"
        value={JSON.stringify(
          lines.map((line) => ({
            productId: line.productId,
            quantity: line.quantity,
            unitCost: line.unitCost,
          })),
        )}
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor="supplierId">Proveedor</Label>
          <NativeSelect id="supplierId" name="supplierId" defaultValue="" required>
            <option value="" disabled>
              Elegí el proveedor
            </option>
            {suppliers.map((supplier) => (
              <option key={supplier.id} value={supplier.id}>
                {supplier.name}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="date">Fecha de la factura</Label>
          <Input id="date" name="date" type="date" defaultValue={today} max={today} required />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="invoiceNumber">N.º de factura</Label>
          <Input id="invoiceNumber" name="invoiceNumber" placeholder="Opcional" />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="product-search">Agregar producto</Label>
        <Input
          id="product-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              if (options[0]) addProduct(options[0]);
            }
          }}
          placeholder="Escribí el nombre o escaneá el código de barras"
          autoComplete="off"
        />
        {query.trim().length >= 2 && (
          <ul
            aria-label="Productos encontrados"
            className="max-h-60 overflow-auto rounded-lg border border-border"
          >
            {options.length === 0 ? (
              <li className="px-3 py-2 text-sm text-muted-foreground">
                {searching ? "Buscando…" : "No encontramos productos activos con ese texto."}
              </li>
            ) : (
              options.map((product) => (
                <li key={product.id}>
                  <button
                    type="button"
                    onClick={() => addProduct(product)}
                    className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                  >
                    <span>{product.name}</span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {product.barcode ?? ""}
                    </span>
                  </button>
                </li>
              ))
            )}
          </ul>
        )}
      </div>

      {lines.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Todavía no agregaste productos.
        </p>
      ) : (
        <Table aria-label="Productos de la compra">
          <TableHeader>
            <TableRow>
              <TableHead>Producto</TableHead>
              <TableHead className="w-28">Cantidad</TableHead>
              <TableHead className="w-36">Costo unitario ($)</TableHead>
              <TableHead className="text-right">Subtotal</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.map((line) => {
              const cents = parseMoneyToCents(line.unitCost);
              const quantity = Number(line.quantity);
              const subtotal =
                cents !== null && Number.isInteger(quantity) ? formatCents(cents * quantity) : "—";
              return (
                <TableRow key={line.productId}>
                  <TableCell className="whitespace-normal">{line.name}</TableCell>
                  <TableCell>
                    <Input
                      aria-label={`Cantidad de ${line.name}`}
                      value={line.quantity}
                      inputMode="numeric"
                      onChange={(event) =>
                        updateLine(line.productId, { quantity: event.target.value })
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      aria-label={`Costo unitario de ${line.name}`}
                      value={line.unitCost}
                      inputMode="decimal"
                      onChange={(event) =>
                        updateLine(line.productId, { unitCost: event.target.value })
                      }
                    />
                  </TableCell>
                  <TableCell className="text-right font-mono">{subtotal}</TableCell>
                  <TableCell className="text-right">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setLines((current) => current.filter((l) => l.productId !== line.productId))
                      }
                      aria-label={`Quitar ${line.name}`}
                    >
                      Quitar
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
        <p className="text-lg">
          Total: <span className="font-mono font-semibold">{formatCents(total)}</span>
        </p>
        <div className="flex gap-2">
          <Link href="/admin/compras" className={buttonVariants({ variant: "ghost" })}>
            Cancelar
          </Link>
          <Button type="submit" disabled={pending || lines.length === 0}>
            {pending ? "Guardando…" : "Confirmar compra"}
          </Button>
        </div>
      </div>
      <FormMessage result={result} />
    </form>
  );
}
