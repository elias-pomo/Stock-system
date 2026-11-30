import { Badge } from "@/components/ui/badge";

/** Insignia de stock: normal, bajo (en el mínimo o debajo) o sin stock. */
export function StockBadge({ stock, minStock }: { stock: number; minStock: number }) {
  if (stock <= 0) return <Badge variant="destructive">Sin stock · {stock}</Badge>;
  if (stock <= minStock) return <Badge variant="outline">Bajo · {stock}</Badge>;
  return <Badge variant="secondary">{stock}</Badge>;
}
