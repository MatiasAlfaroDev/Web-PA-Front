import { Form, Link } from "react-router";
import { AlertTriangle, ArrowLeft, Clock, Download, RotateCcw, ShieldCheck } from "lucide-react";
import type { Route } from "./+types/exam-session";
import { api, apiResult } from "~/lib/api";
import { getTokenOrRedirect } from "~/lib/auth";
import { formatClock, formatDateTime, hasCodeFence, type ExamTranscript } from "~/lib/exam";
import { BackLink, PageHeader, Prose } from "~/components/bits";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "~/components/ui/dialog";

export function meta() {
  return [{ title: "Historial de examen · Programación Avanzada" }];
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const token = await getTokenOrRedirect(request);
  const transcript = await api<ExamTranscript>(`/teacher/exam-codes/${params.codeId}`, { token });
  return { transcript };
}

export async function action({ request, params }: Route.ActionArgs) {
  const token = await getTokenOrRedirect(request);
  const form = await request.formData();

  if (String(form.get("intent")) === "reset") {
    const res = await apiResult(`/teacher/exam-codes/${params.codeId}/reset`, {
      method: "POST",
      token,
    });
    return res.ok
      ? { ok: true }
      : { error: res.data.message ?? "No se pudo reiniciar la sesión." };
  }

  return { error: "Acción desconocida." };
}

export default function ExamSession({ loaderData, actionData }: Route.ComponentProps) {
  const { transcript } = loaderData;
  const { exam, session, messages, submission } = transcript;
  const flagged = messages.filter((m) => m.flagged).length;

  return (
    <main className="mx-auto max-w-[1400px] px-8 py-10 pb-20">
      <BackLink to={`/admin/exams/${exam.id}`}>{exam.title}</BackLink>

      <PageHeader
        title={session.student_name}
        lead={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="num">{session.code}</span>
            <span>Inicio: {formatDateTime(session.started_at)}</span>
            <span>Fin: {formatDateTime(session.finished_at)}</span>
            <span>Entrega: {formatDateTime(session.submitted_at)}</span>
          </span>
        }
      >
        {flagged > 0 && (
          <Badge variant="destructive" className="rounded-md">
            <AlertTriangle /> {flagged} {flagged === 1 ? "posible pedido" : "posibles pedidos"} de
            explicación
          </Badge>
        )}
        <Button variant="outline" size="sm" asChild>
          <a href={`/admin/exams/${exam.id}/export`}>
            <Download /> Exportar historial
          </a>
        </Button>
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm">
              <RotateCcw /> Reiniciar sesión
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>¿Reiniciar la sesión de {session.student_name}?</DialogTitle>
              <DialogDescription>
                Se borra el token y los horarios para que pueda volver a entrar con el mismo
                código. El historial de mensajes y la entrega se conservan.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Form method="post">
                <input type="hidden" name="intent" value="reset" />
                <Button type="submit" variant="destructive">
                  Reiniciar
                </Button>
              </Form>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </PageHeader>

      {actionData?.ok && (
        <p className="mb-4 rounded-md bg-success-soft px-3 py-2 text-sm text-success-soft-foreground">
          Sesión reiniciada. El alumno puede volver a ingresar con su código.
        </p>
      )}
      {actionData?.error && (
        <p className="mb-4 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {actionData.error}
        </p>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <span className="num flex items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">
          <Clock className="size-3.5" />
          {session.remaining_seconds == null
            ? "sin límite"
            : session.finished_at
              ? "finalizado"
              : formatClock(session.remaining_seconds)}
        </span>
        <span className="num rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">
          {messages.filter((m) => m.role === "user").length} pedidos · {messages.length} mensajes
        </span>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section className="space-y-3">
          {messages.length === 0 && (
            <div className="rounded-xl border bg-card px-5 py-10 text-center text-sm text-muted-foreground">
              Todavía no hay mensajes en esta sesión.
            </div>
          )}

          {messages.map((message) => (
            <div
              key={message.id}
              className={
                message.flagged
                  ? "rounded-xl border border-destructive/40 bg-destructive/5 p-4"
                  : "rounded-xl border bg-card p-4"
              }
            >
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <Badge variant={message.role === "user" ? "secondary" : "outline"} className="rounded-md">
                  {message.role === "user" ? "Alumno" : "Asistente"}
                </Badge>
                <span className="num text-[11px] text-muted-foreground">
                  {formatDateTime(message.created_at)}
                </span>
                {message.flagged && (
                  <Badge variant="destructive" className="rounded-md">
                    <AlertTriangle /> posible pedido de explicación
                  </Badge>
                )}
                {message.model && (
                  <span className="num ml-auto text-[11px] text-muted-foreground">
                    {message.model} · {message.tokens_in ?? 0}↑ {message.tokens_out ?? 0}↓
                  </span>
                )}
              </div>

              {message.role === "assistant" ? (
                hasCodeFence(message.content) ? (
                  <Prose text={message.content} className="text-[13px]" />
                ) : (
                  <pre className="overflow-x-auto rounded-md bg-muted p-3 font-mono text-[12.5px] leading-relaxed whitespace-pre-wrap">
                    {message.content}
                  </pre>
                )
              ) : (
                <p className="text-sm whitespace-pre-wrap">{message.content}</p>
              )}
            </div>
          ))}
        </section>

        <aside className="space-y-4">
          <section className="rounded-xl border bg-card p-5">
            <div className="mb-3 flex items-center gap-2">
              <ShieldCheck className="size-4 text-muted-foreground" />
              <h2 className="section-title">Entrega</h2>
            </div>

            {submission ? (
              <>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <Badge variant="outline" className="rounded-md">
                    {submission.language}
                  </Badge>
                  <span className="num text-[11px] text-muted-foreground">
                    {formatDateTime(submission.updated_at)}
                  </span>
                </div>
                <pre className="max-h-[60vh] overflow-auto rounded-md bg-muted p-3 font-mono text-[12.5px] leading-relaxed whitespace-pre-wrap">
                  {submission.code}
                </pre>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Sin entrega de código.</p>
            )}
          </section>

          <section className="rounded-xl border bg-card p-5">
            <h2 className="section-title mb-3">Propuesta</h2>
            <div className="max-h-[50vh] overflow-y-auto">
              <Prose text={exam.statement} className="text-[13px]" />
            </div>
          </section>

          <Link
            to={`/admin/exams/${exam.id}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" /> Volver al examen
          </Link>
        </aside>
      </div>
    </main>
  );
}
