import type { Metadata } from "next";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Ingresar · [NOMBRE]" };

export default function LoginPage() {
  return (
    <Card className="w-full max-w-sm bg-card/80 backdrop-blur">
      <CardHeader>
        <CardTitle className="text-xl">
          <h1>Ingresar</h1>
        </CardTitle>
        <CardDescription>Usá el email y la contraseña que te dio tu negocio.</CardDescription>
      </CardHeader>
      <CardContent>
        <LoginForm />
      </CardContent>
    </Card>
  );
}
