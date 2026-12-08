import { useState } from "react";
import { Check, ClipboardCopy, Download, ExternalLink, KeyRound, Users } from "lucide-react";
import { Form, Link, useNavigation } from "react-router";
import type { Route } from "./+types/exam-detail";
import { api, apiResult } from "~/lib/api";
import { getTokenOrRedirect } from "~/lib/auth";
import {
  formatClock,
  formatDateTime,
  type ExamAdminDetail,
  type ExamCodeRow,
  type ExamStatus,
} from "~/lib/exam";
import { BackLink, PageHeader } from "~/components/bits";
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
  return [{ title: "Examen · Programación Avanzada" }];
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const token = await getTokenOrRedirect(request);
  const exam = await api<ExamAdminDetail>(`/teacher/exams/${params.examId}`, { token });
  return { exam };
}

export async function action({ request, params }: Route.ActionArgs) {
  const token = await getTokenOrRedirect(request);
  const form = await request.formData();
  const intent = String(form.get("intent"));

  if (intent === "update") {
    const duration = String(form.get("duration_minutes") ?? "").trim();
    const res = await apiResult(`/teacher/exams/${params.examId}`, {
      method: "PATCH",
      token,
      body: JSON.stringify({
        title: form.get("title"),
        statement: form.get("statement"),
        duration_minutes: duration ? Number(duration) : null,
        max_messages: Number(form.get("max_messages")),
        max_output_tokens: Number(form.get("max_output_tokens")),
        status: form.get("status"),
      }),
    });
    return res.ok
      ? { intent, ok: true }
      : { intent, error: res.data.message ?? "No se pudo guardar el examen." };
  }

  if (intent === "codes") {
    const names = String(form.get("names") ?? "")
      .split(/\r?\n/)
      .map((line) => line.split(",")[0].trim())
      .filter(Boolean);

    if (names.length === 0) {
      return { intent, error: "Escribí al menos un nombre, uno por línea." };
    }

    const res = await apiResult<{ codes: ExamCodeRow[] }>(
      `/teacher/exams/${params.examId}/codes`,
      { method: "POST", token, body: JSON.stringify({ names }) },
    );
    return res.ok
      ? { intent, ok: true, created: res.data.codes.length }
      : { intent, error: res.data.message ?? "No se pudieron generar los códigos." };
  }

  return { intent, error: "Acción desconocida." };
}

const statusLabel: Record<ExamStatus, string> = {
  draft: "Borrador",
  open: "Abierto",
  closed: "Cerrado",
};

const selectClass =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

function CopyButton({ value, label = "Copiar" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      {copied ? <Check className="size-3" /> : <ClipboardCopy className="size-3" />}
      {copied ? "Copiado" : label}
    </button>
  );
}

function downloadCodes(exam: ExamAdminDetail) {
  const header = ["alumno", "codigo", "iniciado", "finalizado", "entregado", "mensajes", "marcados"];
  const lines = exam.codes.map((code) =>
    [
      code.student_name,
      code.code,
      code.started_at ?? "",
      code.finished_at ?? "",
      code.submitted_at ?? "",
      code.messages_count ?? 0,
      code.flagged_count ?? 0,
    ]
      .map((cell) => `"${String(cell).replaceAll('"', '""')}"`)
      .join(","),
  );
  const csv = "\uFEFF" + [header.join(","), ...lines].join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `codigos-examen-${exam.id}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function ExamDetail({ loaderData, actionData }: Route.ComponentProps) {
  const { exam } = loaderData;
  const navigation = useNavigation();
  const saving = navigation.state !== "idle";
  const usedCodes = exam.codes.filter((c) => c.started_at != null);

  return (
    <main className="mx-auto max-w-[1400px] px-8 py-10 pb-20">
      <BackLink to="/admin/exams">Exámenes</BackLink>

      <PageHeader
        title={exam.title}
        lead={`${exam.codes.length} códigos · ${usedCodes.length} sesiones iniciadas`}
      >
        <Badge variant="outline" className="rounded-md">
          {statusLabel[exam.status]}
        </Badge>
        <Button variant="outline" size="sm" asChild>
          <Link to="/examen" target="_blank">
            <ExternalLink /> Página de ingreso
          </Link>
        </Button>
      </PageHeader>

      {actionData?.error && (
        <p className="mb-4 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {actionData.error}
        </p>
      )}
      {actionData?.ok && actionData.intent === "codes" && (
        <p className="mb-4 rounded-md bg-success-soft px-3 py-2 text-sm text-success-soft-foreground">
          Se generaron {actionData.created} códigos.
        </p>
      )}

      <div className="mb-10 grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section className="rounded-xl border bg-card p-6">
          <h2 className="section-title mb-5">Configuración</h2>

          <Form method="post" className="space-y-4">
            <input type="hidden" name="intent" value="update" />

            <div className="space-y-2">
              <Label htmlFor="title">Título</Label>
              <Input id="title" name="title" defaultValue={exam.title} required />
            </div>

            <div className="space-y-2">
              <Label htmlFor="statement">Propuesta (markdown)</Label>
              <Textarea
                id="statement"
                name="statement"
                defaultValue={exam.statement}
                className="min-h-56 font-mono text-[13px]"
                required
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="duration_minutes">Duración (minutos)</Label>
                <Input
                  id="duration_minutes"
                  name="duration_minutes"
                  type="number"
                  min={1}
                  max={1000}
                  defaultValue={exam.duration_minutes ?? ""}
                  placeholder="sin límite"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="status">Estado</Label>
                <select id="status" name="status" defaultValue={exam.status} className={selectClass}>
                  <option value="draft">Borrador</option>
                  <option value="open">Abierto</option>
                  <option value="closed">Cerrado</option>
                </select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="max_messages">Máximo de mensajes</Label>
                <Input
                  id="max_messages"
                  name="max_messages"
                  type="number"
                  min={1}
                  max={500}
                  defaultValue={exam.max_messages}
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
                  defaultValue={exam.max_output_tokens}
                />
              </div>
            </div>

            <Button type="submit" disabled={saving}>
              {saving ? "Guardando…" : "Guardar cambios"}
            </Button>
          </Form>
        </section>

        <section className="rounded-xl border bg-card p-6">
          <div className="mb-2 flex items-center gap-2">
            <KeyRound className="size-4 text-muted-foreground" />
            <h2 className="section-title">Generar códigos</h2>
          </div>
          <p className="mb-4 text-sm text-muted-foreground">
            Un nombre por línea. Cada alumno recibe un código único con su nombre asociado.
          </p>

          <Form method="post" className="space-y-3">
            <input type="hidden" name="intent" value="codes" />
            <Textarea
              name="names"
              placeholder={"Ana Pérez\nBruno Díaz\nCarla Gómez"}
              className="min-h-40 text-sm"
              required
            />
            <Button type="submit" disabled={saving} className="w-full">
              <Users /> Generar códigos
            </Button>
          </Form>

          <p className="mt-4 text-xs text-muted-foreground">
            Los códigos se pueden reutilizar si el alumno pierde la sesión; volver a ingresar rota
            el acceso anterior.
          </p>
        </section>
      </div>

      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="section-title">Alumnos y sesiones</h2>
          <p className="text-sm text-muted-foreground">
            Entrá a cada fila para leer el historial completo y ver si pidió explicaciones.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void navigator.clipboard
                ?.writeText(exam.codes.map((c) => c.code).join("\n"))
                .catch(() => {});
            }}
          >
            <ClipboardCopy /> Copiar códigos
          </Button>
          <Button variant="outline" size="sm" onClick={() => downloadCodes(exam)}>
            <Download /> Descargar CSV
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40 [&>th]:text-xs [&>th]:font-semibold [&>th]:tracking-wide [&>th]:text-muted-foreground [&>th]:uppercase">
              <TableHead className="pl-4">Alumno</TableHead>
              <TableHead>Código</TableHead>
              <TableHead>Inicio</TableHead>
              <TableHead>Fin</TableHead>
              <TableHead>Entrega</TableHead>
              <TableHead>Mensajes</TableHead>
              <TableHead>Marcados</TableHead>
              <TableHead>Restante</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {exam.codes.length === 0 && (
              <TableRow>
                <TableCell colSpan={8} className="py-8 text-center text-sm text-muted-foreground">
                  Todavía no generaste códigos para este examen.
                </TableCell>
              </TableRow>
            )}
            {exam.codes.map((code) => (
              <TableRow key={code.id}>
                <TableCell className="pl-4">
                  <Link
                    prefetch="intent"
                    to={`/admin/exams/${exam.id}/sessions/${code.id}`}
                    className="font-semibold hover:underline"
                  >
                    {code.student_name}
                  </Link>
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-1">
                    <span className="num text-xs">{code.code}</span>
                    <CopyButton value={code.code} />
                  </div>
                </TableCell>
                <TableCell className="num text-xs">{formatDateTime(code.started_at)}</TableCell>
                <TableCell className="num text-xs">{formatDateTime(code.finished_at)}</TableCell>
                <TableCell className="num text-xs">{formatDateTime(code.submitted_at)}</TableCell>
                <TableCell className="num text-sm">{code.messages_count ?? 0}</TableCell>
                <TableCell>
                  {(code.flagged_count ?? 0) > 0 ? (
                    <Badge variant="destructive" className="rounded-md">
                      {code.flagged_count}
                    </Badge>
                  ) : (
                    <span className="num text-sm text-muted-foreground">0</span>
                  )}
                </TableCell>
                <TableCell className="num text-xs text-muted-foreground">
                  {code.started_at == null
                    ? "sin iniciar"
                    : code.finished_at
                      ? "finalizado"
                      : code.remaining_seconds != null
                        ? formatClock(code.remaining_seconds)
                        : "sin límite"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </main>
  );
}
