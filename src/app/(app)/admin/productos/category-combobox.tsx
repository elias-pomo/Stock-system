"use client";

import { useId, useState, useTransition, type KeyboardEvent } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { createCategoryInlineAction } from "./actions";

type Category = { id: string; name: string };

type Option =
  | { kind: "none"; label: string }
  | { kind: "category"; category: Category }
  | { kind: "create"; name: string };

/** Sin mayúsculas ni tildes, para que "bebida" encuentre "Bebidas" y "lacteos" a "Lácteos". */
function normalize(text: string) {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

const NO_CATEGORY = "Sin categoría";

/**
 * Categoría con búsqueda: escribís y filtra; si no existe, ofrece crearla ahí mismo.
 * Manda el id elegido en un campo oculto `categoryId`.
 */
export function CategoryCombobox({
  categories: initialCategories,
  defaultCategoryId = "",
}: {
  categories: Category[];
  defaultCategoryId?: string;
}) {
  const id = useId();
  const listId = `${id}-list`;
  const [categories, setCategories] = useState(initialCategories);
  const [selectedId, setSelectedId] = useState(defaultCategoryId);
  const selected = categories.find((c) => c.id === selectedId) ?? null;
  const [query, setQuery] = useState(selected?.name ?? "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [creating, startCreating] = useTransition();

  const typed = query.trim();
  const isShowingSelection = typed === (selected?.name ?? "");
  const matches = isShowingSelection
    ? categories
    : categories.filter((c) => normalize(c.name).includes(normalize(typed)));
  const exactMatch = categories.some((c) => normalize(c.name) === normalize(typed));
  const options: Option[] = [
    { kind: "none", label: NO_CATEGORY },
    ...matches.map((category) => ({ kind: "category" as const, category })),
    ...(typed && !exactMatch && !isShowingSelection
      ? [{ kind: "create" as const, name: typed }]
      : []),
  ];

  function select(category: Category | null) {
    setSelectedId(category?.id ?? "");
    setQuery(category?.name ?? "");
    setOpen(false);
    setError(null);
  }

  function create(name: string) {
    startCreating(async () => {
      const result = await createCategoryInlineAction(name);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setCategories((current) =>
        [...current, result.category].sort((a, b) => a.name.localeCompare(b.name, "es")),
      );
      select(result.category);
    });
  }

  function choose(option: Option) {
    if (option.kind === "none") select(null);
    else if (option.kind === "category") select(option.category);
    else create(option.name);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) => (current + step + options.length) % options.length);
    } else if (event.key === "Enter" && open) {
      // Elige la opción resaltada y no deja que el Enter pase al formulario.
      event.preventDefault();
      const option = options[active];
      if (option) choose(option);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
      setQuery(selected?.name ?? "");
    }
  }

  return (
    <div className="relative flex flex-col gap-2">
      <Label htmlFor={id}>Categoría</Label>
      <input type="hidden" name="categoryId" value={selectedId} />
      <Input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open ? `${id}-opt-${active}` : undefined}
        autoComplete="off"
        placeholder="Buscá o creá una categoría"
        value={query}
        disabled={creating}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
          setActive(0);
          setError(null);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          // Si quedó texto sin elegir, vuelve a la categoría elegida.
          setQuery(selected?.name ?? "");
        }}
        onKeyDown={handleKeyDown}
      />
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Categorías"
          className="absolute top-full z-20 mt-1 max-h-64 w-full overflow-auto rounded-lg border bg-popover p-1 text-sm shadow-lg"
        >
          {options.map((option, index) => (
            <li
              key={option.kind === "category" ? option.category.id : option.kind}
              id={`${id}-opt-${index}`}
              role="option"
              aria-selected={index === active}
              // mouseDown en vez de click: así el campo no pierde el foco antes de elegir.
              onMouseDown={(event) => {
                event.preventDefault();
                choose(option);
              }}
              onMouseEnter={() => setActive(index)}
              className={`cursor-pointer rounded-md px-2 py-1.5 ${
                index === active ? "bg-accent text-accent-foreground" : ""
              } ${option.kind === "none" ? "text-muted-foreground" : ""}`}
            >
              {option.kind === "none" && option.label}
              {option.kind === "category" && option.category.name}
              {option.kind === "create" && (
                <span className="font-medium text-primary">Crear «{option.name}»</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {creating && <p className="text-xs text-muted-foreground">Creando categoría…</p>}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
