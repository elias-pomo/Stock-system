import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

type PaginationProps = {
  page: number;
  pageSize: number;
  total: number;
  /** Arma la URL de una página conservando los filtros actuales. */
  hrefForPage: (page: number) => string;
};

export function Pagination({ page, pageSize, total, hrefForPage }: PaginationProps) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <nav aria-label="Paginación" className="flex items-center justify-between gap-4 pt-4">
      <p className="text-sm text-muted-foreground">
        {from}–{to} de {total}
      </p>
      <div className="flex gap-2">
        {page > 1 ? (
          <Link
            href={hrefForPage(page - 1)}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Anterior
          </Link>
        ) : null}
        {page < pages ? (
          <Link
            href={hrefForPage(page + 1)}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Siguiente
          </Link>
        ) : null}
      </div>
    </nav>
  );
}
