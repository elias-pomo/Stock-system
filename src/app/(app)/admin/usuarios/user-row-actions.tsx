"use client";

import { useActionState, useState } from "react";

import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { initialActionResult } from "@/lib/action-result";

import { changePasswordAction, setUserActiveAction } from "./actions";

export function UserRowActions({
  userId,
  userName,
  active,
  canToggle,
}: {
  userId: string;
  userName: string;
  active: boolean;
  canToggle: boolean;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [toggleResult, toggleAction, togglePending] = useActionState(
    setUserActiveAction,
    initialActionResult,
  );
  const [passwordResult, passwordAction, passwordPending] = useActionState(
    changePasswordAction,
    initialActionResult,
  );

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setShowPassword((open) => !open)}
        >
          Cambiar clave
        </Button>
        {canToggle && (
          <form
            action={toggleAction}
            onSubmit={(event) => {
              if (active && !window.confirm(`¿Desactivar a ${userName}? No va a poder ingresar.`)) {
                event.preventDefault();
              }
            }}
          >
            <input type="hidden" name="userId" value={userId} />
            <input type="hidden" name="active" value={String(!active)} />
            <Button
              type="submit"
              size="sm"
              variant={active ? "destructive" : "outline"}
              disabled={togglePending}
            >
              {active ? "Desactivar" : "Reactivar"}
            </Button>
          </form>
        )}
      </div>
      {showPassword && (
        <form action={passwordAction} className="flex w-64 flex-col gap-2">
          <input type="hidden" name="userId" value={userId} />
          <Input
            name="password"
            type="password"
            placeholder="Nueva contraseña"
            aria-label={`Nueva contraseña para ${userName}`}
            required
            autoComplete="new-password"
          />
          <Button type="submit" size="sm" disabled={passwordPending}>
            Guardar
          </Button>
          <FormMessage result={passwordResult} />
        </form>
      )}
      {!toggleResult.ok && <FormMessage result={toggleResult} />}
    </div>
  );
}
