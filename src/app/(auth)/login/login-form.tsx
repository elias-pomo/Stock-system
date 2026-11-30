"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";

const LOGIN_TIMEOUT_MS = 20_000;

function loginErrorMessage(status: number, message: string | undefined): string {
  // Sin código: no hubo respuesta (se cortó la conexión o se agotó el tiempo).
  if (!status) return "El servidor no respondió. Revisá tu conexión y probá de nuevo.";
  if (status === 401) return "El email o la contraseña no son correctos.";
  // El límite por IP de Better Auth responde en inglés; el bloqueo por cuenta ya viene en español.
  if (status === 429 && (!message || message.startsWith("Too many"))) {
    return "Demasiados intentos desde esta conexión. Esperá un minuto y probá de nuevo.";
  }
  return message ?? "No pudimos ingresar. Probá de nuevo.";
}

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);

    try {
      const { error: signInError } = await authClient.signIn.email(
        {
          email: String(form.get("email") ?? ""),
          password: String(form.get("password") ?? ""),
        },
        // Si el servidor no responde, se corta y se avisa en vez de quedar "Ingresando…".
        { signal: AbortSignal.timeout(LOGIN_TIMEOUT_MS) },
      );
      if (signInError) {
        setPending(false);
        setError(loginErrorMessage(signInError.status, signInError.message));
        return;
      }
    } catch {
      setPending(false);
      setError("El servidor no respondió. Revisá tu conexión y probá de nuevo.");
      return;
    }
    router.replace("/inicio");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required autoFocus />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">Contraseña</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Ingresando…" : "Ingresar"}
      </Button>
    </form>
  );
}
