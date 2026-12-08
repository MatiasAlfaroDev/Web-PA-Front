import { Form, Link, redirect } from "react-router";
import { Plus } from "lucide-react";
import type { Route } from "./+types/exams";
import { api, apiResult } from "~/lib/api";
import { getTokenOrRedirect } from "~/lib/auth";
import type { ExamAdminRow, ExamStatus } from "~/lib/exam";
import { PageHeader } from "~/components/bits";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Textarea } from "~/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";

export function meta() {
  return [{ title: "Exámenes · Programación Avanzada" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const token = await getTokenOrRedirect(request);
  const exams = await api<ExamAdminRow[]>("/teacher/exams", { token });
  return { exams };
}

export async function action({ request }: Route.ActionArgs) {
  const token = await getTokenOrRedirect(request);
  const form = await request.formData();
  const duration = String(form.get("duration_minutes") ?? "").trim();

  const res = await apiResult<{ id: number }>("/teacher/exams", {
    method: "POST",
    token,
    body: JSON.stringify({
      title: form.get("title"),
      statement: form.get("statement"),
      duration_minutes: duration ? Number(duration) : null,
      max_messages: Number(form.get("max_messages") ?? 40),
      max_output_tokens: Number(form.get("max_output_tokens") ?? 700),
      status: form.get("status") ?? "draft",
    }),
  });

  if (!res.ok) return { error: res.data.message ?? "No se pudo crear el examen." };
  return redirect(`/admin/exams/${res.data.id}`);
}

const statusLabel: Record<ExamStatus, string> = {
  draft: "Borrador",
  open: "Abierto",
  closed: "Cerrado",
};

function StatusBadge({ status }: { status: ExamStatus }) {
  const variant = status === "open" ? "default" : status === "closed" ? "destructive" : "outline";
  return (
    <Badge variant={variant} className="rounded-md">
      {statusLabel[status]}
    </Badge>
  );
}

export default function Exams({ loaderData, actionData }: Route.ComponentProps) {
  const { exams } = loaderData;

  return (
    <main className="mx-auto max-w-[1400px] px-8 py-10 pb-20">
      <PageHeader
        title="Exámenes"
        lead="Creá un examen, generá un código por alumno y revisá después todo lo que le pidieron al asistente."
      />

      {actionData?.error && (
        <p className="mb-4 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {actionData.error}
        </p>
      )}

      <section className="mb-10 rounded-xl border bg-card p-6">
        <div className="mb-5 flex items-center gap-2">
          <Plus className="size-4 text-muted-foreground" />
          <h2 className="section-title">Nuevo examen</h2>
        </div>

        <Form method="post" className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="title">Título</Label>
              <Input id="title" name="title" placeholder="Examen final · Aplicación web" required />
            </div>

            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="statement">Propuesta (markdown)</Label>
              <Textarea
                id="statement"
                name="statement"
                placeholder={"# Consigna\n\nArmá una aplicación que…\n\n## Requisitos\n\n- …"}
                className="min-h-40 font-mono text-[13px]"
                required
              />
              <p className="text-xs text-muted-foreground">
                Es lo que ve el alumno en la columna izquierda. Podés usar títulos, listas y bloques
                de código.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="duration_minutes">Duración (minutos)</Label>
              <Input
                id="duration_minutes"
                name="duration_minutes"
                type="number"
                min={1}
                max={1000}
                defaultValue={120}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="status">Estado</Label>
              <select
                id="status"
                name="status"
                defaultValue="draft"
                className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <option value="draft">Borrador (nadie puede entrar)</option>
                <option value="open">Abierto</option>
                <option value="closed">Cerrado</option>
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="max_messages">Máximo de mensajes por alumno</Label>
              <Input
                id="max_messages"
                name="max_messages"
                type="number"
                min={1}
                max={500}
                defaultValue={40}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="max_output_tokens">Máximo de tokens por respuesta</Label>
              <Input
                id="max_output_tokens"
                name="max_output_tokens"
                type="number"
                min={100}
                max={4000}
                defaultValue={700}
              />
            </div>
          </div>

          <Button type="submit">Crear examen</Button>
        </Form>
      </section>

      <div className="overflow-hidden rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40 [&>th]:text-xs [&>th]:font-semibold [&>th]:tracking-wide [&>th]:text-muted-foreground [&>th]:uppercase">
              <TableHead className="pl-4">Examen</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Duración</TableHead>
              <TableHead>Códigos</TableHead>
              <TableHead>Iniciados</TableHead>
              <TableHead>Finalizados</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {exams.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                  Todavía no hay exámenes. Creá el primero arriba.
                </TableCell>
              </TableRow>
            )}
            {exams.map((exam) => (
              <TableRow key={exam.id}>
                <TableCell className="pl-4">
                  <Link
                    prefetch="intent"
                    to={`/admin/exams/${exam.id}`}
                    className="font-semibold hover:underline"
                  >
                    {exam.title}
                  </Link>
                </TableCell>
                <TableCell>
                  <StatusBadge status={exam.status} />
                </TableCell>
                <TableCell className="num text-sm">
                  {exam.duration_minutes ? `${exam.duration_minutes} min` : "sin límite"}
                </TableCell>
                <TableCell className="num text-sm">{exam.codes_count}</TableCell>
                <TableCell className="num text-sm">{exam.started_count}</TableCell>
                <TableCell className="num text-sm">{exam.finished_count}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </main>
  );
}
