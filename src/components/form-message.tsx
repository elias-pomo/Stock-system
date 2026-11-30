import type { ActionResult } from "@/lib/action-result";

type FormMessageProps = { result: ActionResult };

/** Muestra el resultado de una acción: error en rojo o confirmación en verde. */
export function FormMessage({ result }: FormMessageProps) {
  if (!result.ok) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {result.error}
      </p>
    );
  }
  if (result.message) {
    return (
      <p role="status" className="text-sm text-success">
        {result.message}
      </p>
    );
  }
  return null;
}
