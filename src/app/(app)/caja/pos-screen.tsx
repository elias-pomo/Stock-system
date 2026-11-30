"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";

import { TicketView, type TicketData } from "@/components/sales/ticket-view";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { centsToInput, formatCents, parseMoneyToCents } from "@/lib/money";
import {
  PAYMENT_METHOD_LABEL,
  SALE_PAYMENT_METHODS,
  type SalePaymentMethod,
} from "@/lib/payment-methods";
import { cn } from "@/lib/utils";
import { computeSaleTotals, exceedsDiscountCap, type DiscountInput } from "@/server/sales/pricing";

import {
  findProductByCodeAction,
  refreshCartAction,
  registerSaleAction,
  searchProductsAction,
} from "./actions";

type Product = {
  id: string;
  name: string;
  barcode: string | null;
  sku: string | null;
  priceCents: number;
  stock: number;
};

type Discount = { type: "percent" | "amount"; value: number } | null;

type CartLine = {
  productId: string;
  name: string;
  priceCents: number;
  stock: number;
  quantity: number;
  discount: Discount;
};

type PaymentRow = { method: SalePaymentMethod; amount: string; received: string };

type Panel = null | "pay" | "discount" | "ticket" | "help";

type Props = {
  userId: string;
  userName: string;
  role: "ADMIN" | "SELLER";
  openedAtLabel: string;
  maxDiscountPercent: number;
  allowNegativeStock: boolean;
};

const REFRESH_MS = 30_000;

// ─── Conexión ────────────────────────────────────────────────────────────────

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function useOnline() {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

// ─── Carrito guardado en el navegador ────────────────────────────────────────

type SavedCart = { cart: CartLine[]; saleDiscount: Discount };

function readSavedCart(key: string): SavedCart {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return { cart: [], saleDiscount: null };
    const parsed = JSON.parse(raw) as SavedCart;
    return {
      cart: Array.isArray(parsed.cart) ? parsed.cart : [],
      saleDiscount: parsed.saleDiscount ?? null,
    };
  } catch {
    return { cart: [], saleDiscount: null };
  }
}

function newRequestId() {
  return crypto.randomUUID();
}

/** "10" o "10,5" en % → número; en $ → centavos. null si no es válido. */
function parseDiscount(type: "percent" | "amount", text: string): Discount {
  if (text.trim() === "") return null;
  if (type === "amount") {
    const cents = parseMoneyToCents(text);
    return cents === null ? null : { type, value: cents };
  }
  const value = Number(text.replace(",", "."));
  return Number.isFinite(value) && value >= 0 && value <= 100 ? { type, value } : null;
}

function discountLabel(discount: Discount) {
  if (!discount || discount.value <= 0) return "";
  return discount.type === "percent"
    ? `−${discount.value.toLocaleString("es-AR")}%`
    : `−${formatCents(discount.value)}`;
}

// ─── Pantalla ────────────────────────────────────────────────────────────────

export function PosScreen(props: Props) {
  const storageKey = `pos-cart:${props.userId}`;
  const online = useOnline();
  const searchRef = useRef<HTMLInputElement>(null);

  const [cart, setCart] = useState<CartLine[]>([]);
  const [saleDiscount, setSaleDiscount] = useState<Discount>(null);
  const [loaded, setLoaded] = useState(false);
  const [selected, setSelected] = useState(0);
  const [query, setQuery] = useState("");
  const [searchResults, setResults] = useState<{ query: string; items: Product[] }>({
    query: "",
    items: [],
  });
  // Solo valen los resultados del texto que está escrito ahora.
  const results = searchResults.query === query.trim() ? searchResults.items : [];
  const [activeResult, setActiveResult] = useState(-1);
  const [notice, setNotice] = useState<{ kind: "error" | "info"; text: string } | null>(null);
  const [badProductId, setBadProductId] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [ticket, setTicket] = useState<TicketData | null>(null);
  const [narrowTicket, setNarrowTicket] = useState(false);
  const [requestId, setRequestId] = useState(newRequestId);
  // Estado propio del cobro: no se mezcla con las búsquedas.
  const [busy, setBusy] = useState(false);

  // Recupera el carrito guardado (por si se cortó internet o se recargó la página).
  useEffect(() => {
    const saved = readSavedCart(storageKey);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- se lee del navegador una sola vez al montar
    setCart(saved.cart);
    setSaleDiscount(saved.saleDiscount);
    try {
      setNarrowTicket(window.localStorage.getItem("pos-ticket-narrow") === "1");
    } catch {
      // sin acceso al almacenamiento: queda en A4
    }
    setLoaded(true);
    // Al entrar a la caja, el cursor queda en el buscador (aunque se llegue navegando).
    const timer = window.setTimeout(() => searchRef.current?.focus(), 50);
    return () => window.clearTimeout(timer);
  }, [storageKey]);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({ cart, saleDiscount }));
    } catch {
      // sin acceso al almacenamiento: el carrito vive solo en memoria
    }
  }, [cart, saleDiscount, loaded, storageKey]);

  const focusSearch = useCallback(() => {
    requestAnimationFrame(() => searchRef.current?.focus());
  }, []);

  // Cada 30 segundos trae el precio y el stock actuales de lo que hay en el carrito.
  const cartIds = cart.map((line) => line.productId).join(",");
  useEffect(() => {
    if (!cartIds || !online) return;
    const timer = window.setInterval(async () => {
      try {
        const fresh = await refreshCartAction(cartIds.split(","));
        const byId = new Map(fresh.map((p) => [p.id, p]));
        const changed: string[] = [];
        setCart((current) =>
          current.map((line) => {
            const product = byId.get(line.productId);
            if (!product) return line;
            if (product.priceCents !== line.priceCents) changed.push(product.name);
            return {
              ...line,
              name: product.name,
              priceCents: product.priceCents,
              stock: product.stock,
            };
          }),
        );
        if (changed.length > 0) {
          setNotice({ kind: "info", text: `Se actualizó el precio de ${changed.join(", ")}.` });
        }
      } catch {
        // sin conexión: se reintenta en la próxima vuelta
      }
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [cartIds, online]);

  // Búsqueda por nombre o código mientras se escribe. Cada resultado queda atado al texto que
  // lo pidió: una respuesta atrasada de otra búsqueda se descarta.
  useEffect(() => {
    const text = query.trim();
    if (text.length < 2) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const items = await searchProductsAction(text);
        if (cancelled) return;
        setResults({ query: text, items });
        setActiveResult(-1);
      } catch {
        if (!cancelled) setResults({ query: text, items: [] });
      }
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  // ─── Carrito ───────────────────────────────────────────────────────────────

  const totals =
    cart.length > 0
      ? computeSaleTotals(
          cart.map((line) => ({
            productId: line.productId,
            quantity: line.quantity,
            unitPriceCents: line.priceCents,
            discount: line.discount as DiscountInput,
          })),
          saleDiscount as DiscountInput,
        )
      : null;
  const totalCents = totals?.totalCents ?? 0;
  const overCap =
    props.role === "SELLER" &&
    totals !== null &&
    exceedsDiscountCap(totals, props.maxDiscountPercent);

  function addProduct(product: Product) {
    setNotice(null);
    setBadProductId(null);
    const index = cart.findIndex((line) => line.productId === product.id);
    const current = index >= 0 ? cart[index]!.quantity : 0;
    if (!props.allowNegativeStock && current + 1 > product.stock) {
      setNotice({
        kind: "error",
        text:
          product.stock <= 0
            ? `${product.name} no tiene stock.`
            : `No hay más stock de ${product.name}: quedan ${product.stock}.`,
      });
      return;
    }
    if (index >= 0) {
      setCart(
        cart.map((line, i) =>
          i === index ? { ...line, quantity: line.quantity + 1, stock: product.stock } : line,
        ),
      );
      setSelected(index);
    } else {
      setCart([
        ...cart,
        {
          productId: product.id,
          name: product.name,
          priceCents: product.priceCents,
          stock: product.stock,
          quantity: 1,
          discount: null,
        },
      ]);
      setSelected(cart.length);
    }
  }

  function changeQuantity(index: number, delta: number) {
    const line = cart[index];
    if (!line) return;
    const quantity = line.quantity + delta;
    if (quantity <= 0) {
      removeLine(index);
      return;
    }
    if (delta > 0 && !props.allowNegativeStock && quantity > line.stock) {
      setNotice({ kind: "error", text: `No hay más stock de ${line.name}: quedan ${line.stock}.` });
      return;
    }
    setNotice(null);
    setCart(cart.map((l, i) => (i === index ? { ...l, quantity } : l)));
  }

  function setQuantity(index: number, text: string) {
    const quantity = Number(text);
    const line = cart[index];
    if (!line || !Number.isInteger(quantity) || quantity < 1) return;
    if (!props.allowNegativeStock && quantity > line.stock) {
      setNotice({
        kind: "error",
        text: `No hay tanto stock de ${line.name}: quedan ${line.stock}.`,
      });
      return;
    }
    setCart(cart.map((l, i) => (i === index ? { ...l, quantity } : l)));
  }

  function removeLine(index: number) {
    const next = cart.filter((_, i) => i !== index);
    setCart(next);
    setSelected(Math.max(0, Math.min(index, next.length - 1)));
  }

  function setLineDiscount(index: number, discount: Discount) {
    setCart(cart.map((l, i) => (i === index ? { ...l, discount } : l)));
  }

  function clearSale() {
    setCart([]);
    setSaleDiscount(null);
    setSelected(0);
    setBadProductId(null);
    setRequestId(newRequestId());
  }

  // ─── Buscador ──────────────────────────────────────────────────────────────

  function clearSearch() {
    setQuery("");
    setResults({ query: "", items: [] });
    setActiveResult(-1);
  }

  function submitSearch() {
    const text = query.trim();
    if (!text) return;
    const chosen = activeResult >= 0 ? results[activeResult] : undefined;
    if (chosen) {
      addProduct(chosen);
      clearSearch();
      return;
    }
    void (async () => {
      try {
        const product = await findProductByCodeAction(text);
        if (product) {
          addProduct(product);
          clearSearch();
        } else if (results.length === 1) {
          addProduct(results[0]!);
          clearSearch();
        } else {
          setNotice({
            kind: "error",
            text:
              results.length > 1
                ? `Hay varios productos con "${text}". Elegí uno con las flechas.`
                : `No encontramos un producto con el código o nombre "${text}".`,
          });
        }
      } catch {
        setNotice({ kind: "error", text: "Sin conexión: no pudimos buscar el producto." });
      }
      focusSearch();
    })();
  }

  function handleSearchKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    const showingResults = query.trim().length >= 2 && results.length > 0;
    if (event.key === "Enter") {
      event.preventDefault();
      submitSearch();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      if (showingResults) {
        setActiveResult((i) => Math.max(-1, Math.min(results.length - 1, i + step)));
      } else if (cart.length > 0) {
        setSelected((i) => Math.max(0, Math.min(cart.length - 1, i + step)));
      }
    } else if (query === "" && (event.key === "+" || event.key === "-")) {
      // Con el buscador vacío, + y − cambian la cantidad del ítem elegido.
      event.preventDefault();
      changeQuantity(selected, event.key === "+" ? 1 : -1);
    } else if (query === "" && event.key === "Delete") {
      event.preventDefault();
      removeLine(selected);
    } else if (event.key === "Escape" && query) {
      event.preventDefault();
      clearSearch();
    }
  }

  // ─── Atajos de toda la pantalla ────────────────────────────────────────────

  const openPay = useCallback(() => {
    if (cart.length === 0) {
      setNotice({ kind: "error", text: "Agregá productos antes de cobrar." });
      return;
    }
    if (!online) return;
    setPanel("pay");
  }, [cart.length, online]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "F2") {
        event.preventDefault();
        if (panel !== "ticket") setPanel(null);
        focusSearch();
      } else if (event.key === "F8") {
        event.preventDefault();
        if (cart.length > 0 && panel === null) setPanel("discount");
      } else if (event.key === "F9") {
        event.preventDefault();
        if (panel === null) openPay();
      } else if (event.key === "Escape" && panel) {
        event.preventDefault();
        if (panel === "ticket") setTicket(null);
        setPanel(null);
        focusSearch();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [panel, cart.length, openPay, focusSearch]);

  // ─── Cobro ─────────────────────────────────────────────────────────────────

  function confirmSale(
    payments: { method: SalePaymentMethod; amountCents: number; receivedCents: number | null }[],
  ) {
    if (busy) return;
    setBusy(true);
    void (async () => {
      try {
        const result = await registerSaleAction({
          clientRequestId: requestId,
          items: cart.map((line) => ({
            productId: line.productId,
            quantity: line.quantity,
            discount: line.discount,
          })),
          saleDiscount,
          payments,
        });
        if (!result.ok) {
          setPanel(null);
          setNotice({ kind: "error", text: result.error });
          if (result.productId) {
            setBadProductId(result.productId);
            const index = cart.findIndex((line) => line.productId === result.productId);
            if (index >= 0) setSelected(index);
          }
          // Un nuevo intento es otro cobro: si este falló, no quedó ninguna venta.
          setRequestId(newRequestId());
          focusSearch();
          return;
        }
        setTicket(result.ticket);
        setPanel("ticket");
        clearSale();
        setNotice(null);
      } catch {
        // No sabemos si llegó: se conserva el mismo id, así reintentar no duplica la venta.
        setNotice({
          kind: "error",
          text: "No hubo respuesta del servidor. Revisá la conexión y volvé a cobrar: no se va a cobrar dos veces.",
        });
        setPanel(null);
      } finally {
        setBusy(false);
      }
    })();
  }

  function closeTicket() {
    setPanel(null);
    setTicket(null);
    focusSearch();
  }

  function toggleNarrow(value: boolean) {
    setNarrowTicket(value);
    try {
      window.localStorage.setItem("pos-ticket-narrow", value ? "1" : "0");
    } catch {
      // sin acceso al almacenamiento
    }
  }

  // ─── Vista ─────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col gap-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-2 text-sm">
        <p>
          <span className="font-medium">{props.userName}</span>
          <span className="text-muted-foreground"> · Caja abierta desde {props.openedAtLabel}</span>
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href="/caja/ventas" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            Ventas del día
          </Link>
          <Link
            href="/caja/movimientos"
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            Ingreso o retiro
          </Link>
          <Link href="/caja/cerrar" className={buttonVariants({ variant: "outline", size: "sm" })}>
            Cerrar caja
          </Link>
        </div>
      </div>

      {!online && (
        <p
          role="alert"
          className="no-print rounded-lg bg-destructive/10 px-4 py-2 text-sm font-medium text-destructive"
        >
          Sin conexión. El carrito queda guardado; vas a poder cobrar cuando vuelva internet.
        </p>
      )}

      <div className="no-print grid gap-4 lg:grid-cols-[3fr_2fr]">
        {/* Izquierda: buscador y carrito */}
        <section aria-label="Carrito" className="flex flex-col gap-3">
          <div className="relative">
            <Label htmlFor="pos-search" className="sr-only">
              Buscar producto
            </Label>
            <Input
              id="pos-search"
              ref={searchRef}
              role="combobox"
              aria-expanded={query.trim().length >= 2 && results.length > 0}
              aria-controls="pos-results"
              aria-activedescendant={activeResult >= 0 ? `pos-result-${activeResult}` : undefined}
              autoFocus
              autoComplete="off"
              placeholder="Escaneá o buscá por nombre o código (F2)"
              className="h-12 text-lg"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActiveResult(-1);
              }}
              onKeyDown={handleSearchKeyDown}
            />
            {query.trim().length >= 2 && results.length > 0 && (
              <ul
                id="pos-results"
                role="listbox"
                aria-label="Productos encontrados"
                className="absolute top-full z-20 mt-1 w-full overflow-hidden rounded-lg border bg-popover shadow-lg"
              >
                {results.map((product, index) => (
                  <li
                    key={product.id}
                    id={`pos-result-${index}`}
                    role="option"
                    aria-selected={index === activeResult}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      addProduct(product);
                      clearSearch();
                    }}
                    className={cn(
                      "flex cursor-pointer items-center justify-between gap-3 px-3 py-2",
                      index === activeResult && "bg-accent text-accent-foreground",
                    )}
                  >
                    <span>
                      {product.name}
                      <span className="ml-2 text-xs text-muted-foreground">
                        {product.barcode ?? product.sku ?? ""}
                      </span>
                    </span>
                    <span className="flex items-center gap-3 text-sm">
                      <span
                        className={cn(
                          "text-xs",
                          product.stock <= 0 ? "text-destructive" : "text-muted-foreground",
                        )}
                      >
                        Stock {product.stock}
                      </span>
                      <span className="font-mono">{formatCents(product.priceCents)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {notice && (
            <p
              role={notice.kind === "error" ? "alert" : "status"}
              className={cn(
                "rounded-lg px-3 py-2 text-sm",
                notice.kind === "error"
                  ? "bg-destructive/10 text-destructive"
                  : "bg-muted text-foreground",
              )}
            >
              {notice.text}
            </p>
          )}

          <div className="overflow-hidden rounded-xl border bg-card">
            {cart.length === 0 ? (
              <p className="px-4 py-12 text-center text-muted-foreground">
                El carrito está vacío. Escaneá un producto para empezar.
              </p>
            ) : (
              <ul aria-label="Ítems del carrito" className="divide-y">
                {cart.map((line, index) => {
                  const lineTotals = totals?.lines[index];
                  return (
                    <li
                      key={line.productId}
                      aria-current={index === selected ? "true" : undefined}
                      onClick={() => setSelected(index)}
                      className={cn(
                        "flex flex-wrap items-center gap-3 px-4 py-2",
                        index === selected && "bg-accent/50",
                        badProductId === line.productId && "bg-destructive/10",
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{line.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatCents(line.priceCents)} c/u
                          {line.discount && line.discount.value > 0 && (
                            <span className="ml-2 text-primary">
                              {discountLabel(line.discount)}
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-sm"
                          aria-label={`Restar uno de ${line.name}`}
                          onClick={() => changeQuantity(index, -1)}
                        >
                          −
                        </Button>
                        <Input
                          aria-label={`Cantidad de ${line.name}`}
                          inputMode="numeric"
                          className="h-8 w-14 text-center"
                          value={line.quantity}
                          onChange={(event) => setQuantity(index, event.target.value)}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-sm"
                          aria-label={`Sumar uno de ${line.name}`}
                          onClick={() => changeQuantity(index, 1)}
                        >
                          +
                        </Button>
                      </div>
                      <LineDiscountEditor
                        name={line.name}
                        discount={line.discount}
                        onChange={(discount) => setLineDiscount(index, discount)}
                      />
                      <p className="w-28 text-right font-mono font-medium">
                        {formatCents(lineTotals?.totalCents ?? 0)}
                      </p>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Quitar ${line.name}`}
                        onClick={() => removeLine(index)}
                      >
                        ✕
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {/* Derecha: total y cobro */}
        <aside aria-label="Total y cobro" className="flex flex-col gap-4">
          <div className="rounded-xl border bg-card p-5">
            <p className="text-sm text-muted-foreground">Total</p>
            <p aria-live="polite" className="font-heading text-5xl font-semibold tabular-nums">
              {formatCents(totalCents)}
            </p>
            {totals && totals.totalDiscountCents > 0 && (
              <p className="mt-1 text-sm text-muted-foreground">
                Descuentos: −{formatCents(totals.totalDiscountCents)}
                {saleDiscount &&
                  saleDiscount.value > 0 &&
                  ` (a la venta ${discountLabel(saleDiscount)})`}
              </p>
            )}
            {overCap && (
              <p role="alert" className="mt-2 text-sm text-destructive">
                El descuento supera tu tope del {props.maxDiscountPercent}%.
              </p>
            )}
            <div className="mt-4 flex flex-col gap-2">
              <Button
                type="button"
                size="lg"
                className="h-12 text-base"
                disabled={!online || cart.length === 0 || overCap || busy}
                onClick={openPay}
              >
                Cobrar (F9)
              </Button>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  disabled={cart.length === 0}
                  onClick={() => setPanel("discount")}
                >
                  Descuento (F8)
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="flex-1"
                  disabled={cart.length === 0}
                  onClick={() => {
                    clearSale();
                    focusSearch();
                  }}
                >
                  Vaciar
                </Button>
              </div>
            </div>
          </div>
          <ShortcutHelp />
        </aside>
      </div>

      {panel === "discount" && (
        <Dialog
          title="Descuento a toda la venta"
          onClose={() => {
            setPanel(null);
            focusSearch();
          }}
        >
          <SaleDiscountForm
            current={saleDiscount}
            maxPercent={props.role === "SELLER" ? props.maxDiscountPercent : null}
            onApply={(discount) => {
              setSaleDiscount(discount);
              setPanel(null);
              focusSearch();
            }}
          />
        </Dialog>
      )}

      {panel === "pay" && (
        <Dialog
          title="Cobrar"
          onClose={() => {
            setPanel(null);
            focusSearch();
          }}
        >
          <PaymentForm
            totalCents={totalCents}
            online={online}
            busy={busy}
            onConfirm={confirmSale}
          />
        </Dialog>
      )}

      {panel === "ticket" && ticket && (
        <Dialog title="Venta registrada" onClose={closeTicket}>
          <div className="flex flex-col gap-4">
            <TicketView ticket={ticket} narrow={narrowTicket} />
            <div className="no-print flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={narrowTicket}
                  onChange={(event) => toggleNarrow(event.target.checked)}
                  className="size-4 accent-primary"
                />
                Papel angosto (80 mm)
              </label>
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => window.print()}>
                  Imprimir
                </Button>
                <Button type="button" autoFocus onClick={closeTicket}>
                  Nueva venta (Enter)
                </Button>
              </div>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}

// ─── Partes de la pantalla ───────────────────────────────────────────────────

function ShortcutHelp() {
  const shortcuts = [
    ["F2", "Buscador"],
    ["F8", "Descuento a la venta"],
    ["F9", "Cobrar"],
    ["Esc", "Cerrar panel"],
    ["+ / −", "Cantidad del ítem elegido"],
    ["↑ / ↓", "Elegir ítem"],
    ["Supr", "Quitar ítem elegido"],
  ];
  return (
    <section aria-label="Atajos de teclado" className="rounded-xl border bg-card p-4 text-sm">
      <p className="mb-2 font-medium">Atajos de teclado</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        {shortcuts.map(([key, label]) => (
          <div key={key} className="contents">
            <dt>
              <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-xs">{key}</kbd>
            </dt>
            <dd className="text-muted-foreground">{label}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:items-center"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-lg rounded-xl border bg-background p-5 shadow-2xl"
      >
        <div className="no-print mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Cerrar"
            onClick={onClose}
          >
            ✕
          </Button>
        </div>
        {children}
      </div>
    </div>
  );
}

function LineDiscountEditor({
  name,
  discount,
  onChange,
}: {
  name: string;
  discount: Discount;
  onChange: (discount: Discount) => void;
}) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<"percent" | "amount">(discount?.type ?? "percent");
  const [text, setText] = useState(
    discount
      ? discount.type === "amount"
        ? centsToInput(discount.value)
        : String(discount.value)
      : "",
  );
  if (!open) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={`Descuento de ${name}`}
        onClick={() => setOpen(true)}
      >
        {discount && discount.value > 0 ? discountLabel(discount) : "Desc."}
      </Button>
    );
  }
  function apply() {
    onChange(parseDiscount(type, text));
    setOpen(false);
  }
  return (
    <div className="flex items-center gap-1">
      <select
        aria-label={`Tipo de descuento de ${name}`}
        value={type}
        onChange={(event) => setType(event.target.value as "percent" | "amount")}
        className="h-8 rounded-md border bg-transparent px-1 text-sm"
      >
        <option value="percent">%</option>
        <option value="amount">$</option>
      </select>
      <Input
        aria-label={`Valor del descuento de ${name}`}
        autoFocus
        inputMode="decimal"
        className="h-8 w-20"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            apply();
          } else if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
          }
        }}
      />
      <Button type="button" size="sm" variant="outline" onClick={apply}>
        OK
      </Button>
    </div>
  );
}

function SaleDiscountForm({
  current,
  maxPercent,
  onApply,
}: {
  current: Discount;
  maxPercent: number | null;
  onApply: (discount: Discount) => void;
}) {
  const [type, setType] = useState<"percent" | "amount">(current?.type ?? "percent");
  const [text, setText] = useState(
    current
      ? current.type === "amount"
        ? centsToInput(current.value)
        : String(current.value)
      : "",
  );
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        onApply(parseDiscount(type, text));
      }}
    >
      <div className="flex gap-2">
        {(["percent", "amount"] as const).map((option) => (
          <Button
            key={option}
            type="button"
            variant={type === option ? "default" : "outline"}
            onClick={() => setType(option)}
          >
            {option === "percent" ? "Porcentaje (%)" : "Monto ($)"}
          </Button>
        ))}
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="sale-discount">
          {type === "percent" ? "Descuento (%)" : "Descuento ($)"}
        </Label>
        <Input
          id="sale-discount"
          autoFocus
          inputMode="decimal"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        {maxPercent !== null && (
          <p className="text-xs text-muted-foreground">
            Tu tope es {maxPercent}% sobre el total sin descuentos.
          </p>
        )}
      </div>
      <div className="flex gap-2">
        <Button type="submit">Aplicar</Button>
        <Button type="button" variant="ghost" onClick={() => onApply(null)}>
          Quitar descuento
        </Button>
      </div>
    </form>
  );
}

function PaymentForm({
  totalCents,
  online,
  busy,
  onConfirm,
}: {
  totalCents: number;
  online: boolean;
  busy: boolean;
  onConfirm: (
    payments: { method: SalePaymentMethod; amountCents: number; receivedCents: number | null }[],
  ) => void;
}) {
  const [rows, setRows] = useState<PaymentRow[]>([
    { method: "CASH", amount: centsToInput(totalCents), received: "" },
  ]);

  const parsed = rows.map((row) => ({
    method: row.method,
    amountCents: parseMoneyToCents(row.amount),
    receivedCents:
      row.method === "CASH" && row.received.trim() ? parseMoneyToCents(row.received) : null,
  }));
  const paidCents = parsed.reduce((sum, row) => sum + (row.amountCents ?? 0), 0);
  const remaining = totalCents - paidCents;
  const cash = parsed.find((row) => row.method === "CASH");
  const changeCents =
    cash && cash.amountCents !== null && cash.receivedCents !== null
      ? cash.receivedCents - cash.amountCents
      : 0;
  const invalid =
    parsed.some((row) => row.amountCents === null || row.amountCents <= 0) ||
    remaining !== 0 ||
    changeCents < 0 ||
    rows.filter((row) => row.method === "CASH").length > 1;

  function update(index: number, patch: Partial<PaymentRow>) {
    setRows(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  function submit() {
    if (invalid || !online || busy) return;
    onConfirm(
      parsed.map((row) => ({
        method: row.method,
        amountCents: row.amountCents!,
        receivedCents: row.method === "CASH" ? (row.receivedCents ?? row.amountCents) : null,
      })),
    );
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <p className="font-heading text-4xl font-semibold tabular-nums">{formatCents(totalCents)}</p>
      {rows.map((row, index) => (
        <div key={index} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_1fr]">
          <div className="flex flex-col gap-1">
            <Label htmlFor={`pay-method-${index}`}>Medio de pago</Label>
            <select
              id={`pay-method-${index}`}
              value={row.method}
              onChange={(event) =>
                update(index, { method: event.target.value as SalePaymentMethod })
              }
              className="h-9 rounded-lg border bg-transparent px-2 text-sm"
            >
              {SALE_PAYMENT_METHODS.map((method) => (
                <option key={method} value={method}>
                  {PAYMENT_METHOD_LABEL[method]}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor={`pay-amount-${index}`}>Monto ($)</Label>
            <Input
              id={`pay-amount-${index}`}
              inputMode="decimal"
              value={row.amount}
              onChange={(event) => update(index, { amount: event.target.value })}
            />
          </div>
          {row.method === "CASH" && (
            <div className="flex flex-col gap-1 sm:col-span-2">
              <Label htmlFor={`pay-received-${index}`}>Con cuánto paga ($)</Label>
              <Input
                id={`pay-received-${index}`}
                inputMode="decimal"
                autoFocus={index === 0}
                placeholder="Dejalo vacío si paga justo"
                value={row.received}
                onChange={(event) => update(index, { received: event.target.value })}
              />
            </div>
          )}
          {rows.length > 1 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="justify-self-start"
              onClick={() => setRows(rows.filter((_, i) => i !== index))}
            >
              Quitar este pago
            </Button>
          )}
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        disabled={rows.length >= 5}
        onClick={() =>
          setRows([
            ...rows,
            {
              method: rows.some((row) => row.method === "CASH") ? "DEBIT" : "CASH",
              amount: remaining > 0 ? centsToInput(remaining) : "",
              received: "",
            },
          ])
        }
      >
        Agregar otro medio de pago
      </Button>
      <div className="flex flex-col gap-1 text-sm" aria-live="polite">
        {remaining > 0 && (
          <p className="text-destructive">Falta cubrir {formatCents(remaining)}.</p>
        )}
        {remaining < 0 && (
          <p className="text-destructive">
            Los pagos superan el total por {formatCents(-remaining)}.
          </p>
        )}
        {changeCents < 0 && <p className="text-destructive">Con cuánto paga no alcanza.</p>}
        {changeCents > 0 && (
          <p className="text-2xl font-semibold">
            Vuelto: <span className="tabular-nums">{formatCents(changeCents)}</span>
          </p>
        )}
      </div>
      <Button
        type="submit"
        size="lg"
        className="h-12 text-base"
        disabled={invalid || !online || busy}
      >
        {busy ? "Registrando…" : "Confirmar cobro (Enter)"}
      </Button>
    </form>
  );
}
