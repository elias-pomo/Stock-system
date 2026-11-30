/** Resultado de una acción del servidor, para mostrar en el formulario. */
export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

export const initialActionResult: ActionResult = { ok: true };
