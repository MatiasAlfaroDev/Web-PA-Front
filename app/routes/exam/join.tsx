import { Form, redirect } from "react-router";
import { KeyRound } from "lucide-react";
import type { Route } from "./+types/join";
import { api, apiResult } from "~/lib/api";
import { examTokenCookie, getExamToken, type ExamJoinResult } from "~/lib/exam";
import { AuthShell } from "~/components/auth-shell";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";

export function meta() {
  return [{ title: "Examen · Programación Avanzada" }];
}

// A live exam cookie skips the code screen.
export async function loader({ request }: Route.LoaderArgs) {
  const token = await getExamToken(request);
  if (!token) return null;

  try {
    await api("/exam/session", { token });
    return redirect("/examen/sala");
  } catch {
    // Dead token: stay here; the action overwrites it on the next join.
    return null;
  }
}

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const code = String(form.get("code") ?? "").trim();

  if (!code) return { error: "Ingresá el código que te dio el docente." };

  const res = await apiResult<ExamJoinResult>("/exam/join", {
    method: "POST",
    body: JSON.stringify({ code }),
  });

  if (!res.ok) {
    return { error: res.data.message ?? "No se pudo ingresar. Revisá el código." };
  }

  return redirect("/examen/sala", {
    headers: { "Set-Cookie": await examTokenCookie.serialize(res.data.token) },
  });
}

export default function ExamJoin({ actionData }: Route.ComponentProps) {
  return (
    <AuthShell>
      <Form method="post" className="w-full max-w-[400px] space-y-7">
        <div className="flex size-11 items-center justify-center rounded-xl bg-success-soft text-success-ink">
          <KeyRound className="size-5" />
        </div>

        <div className="space-y-1.5">
          <h2 className="page-title">Examen</h2>
          <p className="text-sm text-muted-foreground">
            Ingresá el código que te proporcionó el docente. Cada código es personal.
          </p>
        </div>

        {actionData?.error && (
          <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {actionData.error}
          </p>
        )}

        <div className="space-y-2">
          <Label htmlFor="code">Código de acceso</Label>
          <Input
            id="code"
            name="code"
            placeholder="PA-XXXX-XXXX"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            className="num h-12 text-center text-lg tracking-[0.25em] uppercase"
            aria-invalid={actionData?.error ? true : undefined}
            required
          />
          <p className="text-xs text-muted-foreground">
            Podés escribirlo con o sin guiones. Al comenzar, el cronómetro del examen arranca.
          </p>
        </div>

        <Button type="submit" className="h-11 w-full">
          Comenzar examen
        </Button>

        <p className="text-center text-xs text-muted-foreground">
          Este espacio usa un asistente que solo devuelve código. Todas las conversaciones quedan
          registradas para revisión.
        </p>
      </Form>
    </AuthShell>
  );
}
