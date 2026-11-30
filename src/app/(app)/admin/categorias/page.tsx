import type { Metadata } from "next";
import { Suspense } from "react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requirePageUser, requireSession } from "@/server/auth/session";
import { listCategories } from "@/server/services/catalog";

import { CategoryRowActions, CreateCategoryForm } from "./category-forms";

export const metadata: Metadata = { title: "Categorías · [NOMBRE]" };

export default function CategoriesPage() {
  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-3xl font-semibold">Categorías</h1>
        <p className="text-muted-foreground">Agrupan tus productos para buscarlos y filtrarlos.</p>
      </div>
      <Suspense fallback={<p className="text-muted-foreground">Cargando categorías…</p>}>
        <CategoriesContent />
      </Suspense>
    </div>
  );
}

async function CategoriesContent() {
  await requirePageUser(["ADMIN"]);
  const categories = await listCategories(await requireSession(), { includeInactive: true });

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
      <Card>
        <CardHeader>
          <CardTitle>Tus categorías</CardTitle>
          <CardDescription>
            {categories.length === 0
              ? "Todavía no hay categorías. Creá la primera o se crean solas al importar."
              : "Las categorías no se borran: se desactivan."}
          </CardDescription>
        </CardHeader>
        {categories.length > 0 && (
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead className="text-right">Productos activos</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {categories.map((category) => (
                  <TableRow key={category.id}>
                    <TableCell className="font-medium">{category.name}</TableCell>
                    <TableCell className="text-right font-mono">{category.productCount}</TableCell>
                    <TableCell>
                      {category.active ? (
                        <Badge variant="secondary">Activa</Badge>
                      ) : (
                        <Badge variant="outline">Desactivada</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <CategoryRowActions
                        id={category.id}
                        name={category.name}
                        active={category.active}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        )}
      </Card>
      <Card className="h-fit">
        <CardHeader>
          <CardTitle>Nueva categoría</CardTitle>
        </CardHeader>
        <CardContent>
          <CreateCategoryForm />
        </CardContent>
      </Card>
    </div>
  );
}
