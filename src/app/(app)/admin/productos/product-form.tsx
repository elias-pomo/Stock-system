"use client";

import Link from "next/link";
import { useRef, useState, useTransition, type FormEvent, type KeyboardEvent } from "react";

import { FormMessage } from "@/components/form-message";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { initialActionResult, type ActionResult } from "@/lib/action-result";
import { centsToInput, formatCents, parseMoneyToCents } from "@/lib/money";

import {
  createProductAction,
  getProductHintsAction,
  updateProductAction,
  type ProductHints,
} from "./actions";
import { CategoryCombobox } from "./category-combobox";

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
  /** Solo en el alta: el siguiente código interno libre. */
  suggestedSku?: string | null;
};

const NO_HINTS: ProductHints = { barcodeOwner: null, sameName: null };

/** "35" o "35,5" → 35.5; null si no es un porcentaje válido. */
function parsePercent(text: string): number | null {
  const value = Number(text.trim().replace(",", "."));
  return text.trim() !== "" && Number.isFinite(value) && value >= 0 && value <= 10_000
    ? value
    : null;
}

function formatPercent(value: number) {
  return (Math.round(value * 10) / 10).toLocaleString("es-AR");
}

export function ProductForm({ categories, initial, suggestedSku = null }: Props) {
  const isEdit = Boolean(initial?.productId);
  const nameRef = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<ActionResult>(initialActionResult);
  const [pending, startTransition] = useTransition();

  const [suggestion, setSuggestion] = useState(suggestedSku);
  const [sku, setSku] = useState(initial?.sku ?? suggestedSku ?? "");
  const [cost, setCost] = useState(initial?.cost ?? "");
  const [price, setPrice] = useState(initial?.price ?? "");
  const [markupDraft, setMarkupDraft] = useState<string | null>(null);
  const [hints, setHints] = useState<ProductHints>(NO_HINTS);

  const costCents = parseMoneyToCents(cost);
  const priceCents = parseMoneyToCents(price);
  const hasMargin = costCents !== null && costCents > 0 && priceCents !== null;
  const profitCents = hasMargin ? priceCents - costCents : null;
  const derivedMarkup = hasMargin
    ? formatPercent(((priceCents - costCents) / costCents) * 100)
    : "";

  function changeMarkup(text: string) {
    setMarkupDraft(text);
    const percent = parsePercent(text);
    if (percent !== null && costCents !== null && costCents > 0) {
      setPrice(centsToInput(Math.round((costCents * (100 + percent)) / 100)));
    }
  }

  async function refreshHints(field: "name" | "barcode", value: string) {
    const found = await getProductHintsAction({
      [field]: value,
      productId: initial?.productId,
    });
    setHints((current) =>
      field === "name"
        ? { ...current, sameName: found.sameName }
        : { ...current, barcodeOwner: found.barcodeOwner },
    );
  }

  /** El lector de códigos manda Enter al final: en vez de guardar, pasa al campo siguiente. */
  function handleKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key !== "Enter" || event.defaultPrevented) return;
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    event.preventDefault();
    const fields = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(
        "input:not([type=hidden]):not([disabled]), button[type=submit]",
      ),
    );
    fields[fields.indexOf(target) + 1]?.focus();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    if (submitter instanceof HTMLButtonElement && submitter.name) {
      formData.set(submitter.name, submitter.value);
    }
    startTransition(async () => {
      if (isEdit) {
        setResult(await updateProductAction(formData));
        return;
      }
      const created = await createProductAction(formData);
      setResult(created);
      if (created.ok && formData.get("intent") === "another") {
        // Limpia todo menos la categoría y deja el cursor en el nombre.
        form.reset();
        setSuggestion(created.nextSku ?? null);
        setSku(created.nextSku ?? "");
        setCost("");
        setPrice("");
        setMarkupDraft(null);
        setHints(NO_HINTS);
        nameRef.current?.focus();
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} onKeyDown={handleKeyDown} className="flex flex-col gap-8">
      {initial?.productId && <input type="hidden" name="productId" value={initial.productId} />}
      {!isEdit && <input type="hidden" name="suggestedSku" value={suggestion ?? ""} />}

      <Section title="Identificación">
        <Field
          ref={nameRef}
          label="Nombre"
          name="name"
          defaultValue={initial?.name}
          required
          autoFocus={!isEdit}
          className="sm:col-span-2"
          onBlur={(event) => void refreshHints("name", event.target.value)}
          warning={hints.sameName ? `Ya tenés un producto llamado "${hints.sameName}".` : undefined}
        />
        <Field
          label="Código de barras"
          name="barcode"
          defaultValue={initial?.barcode}
          hint="Opcional. Escanealo con el lector: pasa solo al campo siguiente."
          inputMode="numeric"
          onBlur={(event) => void refreshHints("barcode", event.target.value)}
          error={
            hints.barcodeOwner
              ? `Este código ya es de "${hints.barcodeOwner}". Usá otro.`
              : undefined
          }
        />
        <Field
          label="Código interno"
          name="sku"
          value={sku}
          onChange={(event) => setSku(event.target.value)}
          hint={
            isEdit
              ? "Si lo dejás vacío, se asigna el siguiente libre."
              : sku === suggestion && suggestion
                ? "Se asigna solo. Si otro producto lo toma antes, se usa el siguiente."
                : "Podés escribir el tuyo o dejarlo vacío para que se asigne solo."
          }
        />
        <div className="sm:col-span-2">
          <CategoryCombobox categories={categories} defaultCategoryId={initial?.categoryId} />
        </div>
      </Section>

      <Section title="Precio">
        <Field
          label="Costo ($)"
          name="cost"
          value={cost}
          onChange={(event) => {
            setCost(event.target.value);
            setMarkupDraft(null);
          }}
          inputMode="decimal"
          hint="Opcional. Solo lo ve el administrador."
        />
        <Field
          label="Ganancia (%)"
          name="markup"
          value={markupDraft ?? derivedMarkup}
          onChange={(event) => changeMarkup(event.target.value)}
          onBlur={() => setMarkupDraft(null)}
          inputMode="decimal"
          disabled={costCents === null || costCents === 0}
          hint={
            costCents === null || costCents === 0
              ? "Cargá el costo para calcular el precio con un %."
              : "Escribí un % y el precio se calcula solo."
          }
        />
        <Field
          label="Precio de venta ($)"
          name="price"
          value={price}
          onChange={(event) => {
            setPrice(event.target.value);
            setMarkupDraft(null);
          }}
          required
          inputMode="decimal"
          hint="Final, con IVA incluido. Ej: 1234,50"
        />
        <div
          aria-live="polite"
          className="flex flex-col justify-center rounded-lg bg-muted/50 px-3 py-2 text-sm"
        >
          {profitCents === null ? (
            <span className="text-muted-foreground">
              Con costo y precio te mostramos la ganancia.
            </span>
          ) : profitCents < 0 ? (
            <span className="font-medium text-destructive">
              Vendés por debajo del costo: perdés {formatCents(-profitCents)} por unidad.
            </span>
          ) : (
            <span>
              Ganás <strong>{formatCents(profitCents)}</strong> por unidad ({derivedMarkup}% sobre
              el costo).
            </span>
          )}
        </div>
      </Section>

      <Section title="Stock">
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
          label="Stock mínimo"
          name="minStock"
          defaultValue={initial?.minStock ?? "0"}
          inputMode="numeric"
          hint="Avisa cuando el stock llega a este número."
        />
      </Section>

      <div className="flex flex-col gap-3">
        <FormMessage result={result} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending}>
            {pending ? "Guardando…" : isEdit ? "Guardar cambios" : "Crear producto"}
          </Button>
          {!isEdit && (
            <Button
              type="submit"
              name="intent"
              value="another"
              variant="outline"
              disabled={pending}
            >
              Crear y cargar otro
            </Button>
          )}
          <Link href="/admin/productos" className={buttonVariants({ variant: "ghost" })}>
            Volver a la lista
          </Link>
        </div>
      </div>
    </form>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="grid gap-4 sm:grid-cols-2">
      <legend className="mb-3 text-sm font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
      </legend>
      {children}
    </fieldset>
  );
}

function Field({
  label,
  name,
  hint,
  warning,
  error,
  className,
  ...props
}: {
  label: string;
  name: string;
  hint?: string;
  warning?: string;
  error?: string;
  className?: string;
} & React.ComponentProps<"input">) {
  const messageId = `${name}-message`;
  return (
    <div className={`flex flex-col gap-2 ${className ?? ""}`}>
      <Label htmlFor={name}>{label}</Label>
      <Input
        id={name}
        name={name}
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        aria-describedby={messageId}
        {...props}
      />
      <div id={messageId}>
        {error ? (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        ) : warning ? (
          <p role="status" className="text-xs text-warning">
            {warning}
          </p>
        ) : (
          hint && <p className="text-xs text-muted-foreground">{hint}</p>
        )}
      </div>
    </div>
  );
}
