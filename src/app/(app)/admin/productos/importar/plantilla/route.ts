import { can } from "@/server/auth/permissions";
import { getSessionState } from "@/server/auth/session";
import { buildProductTemplate } from "@/server/import/template";

export async function GET() {
  const state = await getSessionState();
  if (state.status !== "active" || !can(state.user, "product.import")) {
    return new Response("No tenés permiso para descargar la plantilla.", { status: 403 });
  }
  const file = await buildProductTemplate();
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="plantilla-productos.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
