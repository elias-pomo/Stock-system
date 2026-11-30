"use client";

import { createAuthClient } from "better-auth/react";

/** Cliente de Better Auth para el navegador: solo ingreso. Todo lo demás pasa por el servidor. */
export const authClient = createAuthClient();
