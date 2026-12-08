import { useEffect, useRef, useState } from "react";
import {
  Check,
  ClipboardCopy,
  Clock,
  EyeOff,
  KeyRound,
  MessageSquareText,
  Send,
  ShieldCheck,
} from "lucide-react";
import { redirect, useFetcher, useRevalidator } from "react-router";
import type { Route } from "./+types/room";
import { apiResult } from "~/lib/api";
import {
  clearExamCookie,
  codeFromMessage,
  formatClock,
  formatDateTime,
  getExamToken,
  hasCodeFence,
  loadExamRoom,
  type ExamMessage,
} from "~/lib/exam";
import { Prose, SiteLogo } from "~/components/bits";
import { Button } from "~/components/ui/button";
import { Textarea } from "~/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { Badge } from "~/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "~/components/ui/dialog";
import { cn } from "~/lib/utils";

export function meta() {
  return [{ title: "Sala de examen · Programación Avanzada" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const { payload } = await loadExamRoom(request);
  return payload;
}

type ActionResult = { intent: string; ok?: boolean; error?: string };

const LANGUAGES = ["html", "css", "js", "java", "python", "php", "sql", "otro"];

export async function action({ request }: Route.ActionArgs): Promise<ActionResult | Response> {
  const token = await getExamToken(request);
  if (!token) throw redirect("/examen");

  const form = await request.formData();
  const intent = String(form.get("intent"));

  if (intent === "leave") {
    return redirect("/examen", { headers: { "Set-Cookie": await clearExamCookie() } });
  }

  if (intent === "chat") {
    const res = await apiResult("/exam/chat", {
      method: "POST",
      token,
      body: JSON.stringify({ message: form.get("message") }),
    });
    if (!res.ok) {
      return { intent, error: res.data.message ?? "El asistente no pudo responder. Probá de nuevo." };
    }
    return { intent, ok: true };
  }

  if (intent === "submit") {
    const res = await apiResult("/exam/submit", {
      method: "POST",
      token,
      body: JSON.stringify({
        code: form.get("code"),
        language: form.get("language") || "html",
      }),
    });
    if (!res.ok) {
      return { intent, error: res.data.message ?? "No se pudo guardar tu entrega." };
    }
    return { intent, ok: true };
  }

  if (intent === "finish") {
    const res = await apiResult("/exam/finish", { method: "POST", token });
    if (!res.ok) {
      return { intent, error: res.data.message ?? "No se pudo finalizar el examen." };
    }
    return { intent, ok: true };
  }

  return { intent, error: "Acción desconocida." };
}

// Client-only ticking countdown. Starts as null so server and client render
// the same placeholder, then the effect fills it in and revalidates once at 0.
function useCountdown(endsAt: string | null) {
  const [remaining, setRemaining] = useState<number | null>(null);
  const revalidator = useRevalidator();
  const fired = useRef(false);

  useEffect(() => {
    if (!endsAt) {
      setRemaining(null);
      return;
    }

    fired.current = false;

    const tick = () => {
      const next = Math.max(0, Math.floor((new Date(endsAt).getTime() - Date.now()) / 1000));
      setRemaining(next);
      if (next === 0 && !fired.current) {
        fired.current = true;
        revalidator.revalidate();
      }
    };

    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endsAt]);

  return remaining;
}

// Best-effort deterrents — same spirit as the challenge room: they raise the
// friction of casual copying, not a security boundary.
const blockClipboard = (e: { preventDefault: () => void }) => e.preventDefault();

function Watermark({ label }: { label: string }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden select-none">
      <div
        className="grid -rotate-[20deg] grid-cols-3 gap-16 p-8 opacity-[0.06]"
        style={{ width: "140%", height: "140%" }}
      >
        {Array.from({ length: 24 }).map((_, i) => (
          <span key={i} className="whitespace-nowrap text-sm font-semibold">
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}

function useTabFocusGuard() {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const update = () => setHidden(document.hidden || !document.hasFocus());
    document.addEventListener("visibilitychange", update);
    window.addEventListener("blur", update);
    window.addEventListener("focus", update);
    return () => {
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("blur", update);
      window.removeEventListener("focus", update);
    };
  }, []);

  return hidden;
}

export default function ExamRoom({ loaderData }: Route.ComponentProps) {
  const { exam, student, session, messages, submission } = loaderData;
  const remaining = useCountdown(session.ends_at);
  const tabHidden = useTabFocusGuard();

  const [text, setText] = useState("");
  const [pendingText, setPendingText] = useState<string | null>(null);
  const [delivery, setDelivery] = useState(submission?.code ?? "");
  const [language, setLanguage] = useState(submission?.language ?? "html");
  const [justSaved, setJustSaved] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);

  const chat = useFetcher<ActionResult>();
  const submitFetcher = useFetcher<ActionResult>();
  const finishFetcher = useFetcher<ActionResult>();

  const endRef = useRef<HTMLDivElement>(null);
  const lastChat = useRef<ActionResult | null>(null);

  const finished = session.finished_at != null;
  const expired = session.closed_for_chat || (remaining !== null && remaining <= 0);
  const canChat = !finished && !expired && session.messages_left > 0 && chat.state === "idle";
  const canSubmit = !session.closed_for_submit && submitFetcher.state === "idle";

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, chat.state, pendingText]);

  // Clear the composer only after the turn really succeeded; errors keep the
  // text so the student can retry.
  useEffect(() => {
    if (chat.state !== "idle" || !chat.data || chat.data === lastChat.current) return;
    lastChat.current = chat.data;
    setPendingText(null);
    if (!chat.data.error) setText("");
  }, [chat.state, chat.data]);

  function send() {
    const value = text.trim();
    if (!value || !canChat) return;
    setPendingText(value);
    chat.submit({ intent: "chat", message: value }, { method: "post" });
  }

  function saveDelivery() {
    if (!canSubmit || !delivery.trim()) return;
    setJustSaved(false);
    submitFetcher.submit({ intent: "submit", code: delivery, language }, { method: "post" });
  }

  useEffect(() => {
    if (submitFetcher.state === "idle" && submitFetcher.data?.ok) setJustSaved(true);
  }, [submitFetcher.state, submitFetcher.data]);

  const chatError = chat.data?.error;
  const submitError = submitFetcher.data?.error;
  const submitSaved = justSaved;

  return (
    <div className="flex h-svh flex-col">
      <header className="flex h-14 shrink-0 items-center gap-4 border-b bg-background/90 px-5 backdrop-blur">
        <SiteLogo />
        <div className="flex min-w-0 items-baseline gap-3">
          <span className="truncate text-sm font-semibold">{exam.title}</span>
          <span className="hidden truncate text-xs text-muted-foreground sm:inline">
            {student.name}
          </span>
        </div>

        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <span
            className={cn(
              "num flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium",
              remaining !== null && remaining < 300
                ? "bg-danger-soft text-danger-soft-foreground"
                : "bg-muted text-muted-foreground",
            )}
            title="Tiempo restante"
          >
            <Clock className="size-3.5" />
            {session.ends_at ? (remaining == null ? "--:--:--" : formatClock(remaining)) : "sin límite"}
          </span>

          <span className="num hidden items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground sm:flex">
            <MessageSquareText className="size-3.5" />
            {session.messages_left} mensajes
          </span>

          {!finished && (
            <Dialog open={finishOpen} onOpenChange={setFinishOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" size="sm">
                  Finalizar
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>¿Finalizar el examen?</DialogTitle>
                  <DialogDescription>
                    Se cierra el chat y ya no vas a poder seguir trabajando. Si ya guardaste tu
                    entrega, queda registrada.
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setFinishOpen(false)}>
                    Cancelar
                  </Button>
                  <Button
                    variant="destructive"
                    onClick={() => {
                      setFinishOpen(false);
                      finishFetcher.submit({ intent: "finish" }, { method: "post" });
                    }}
                  >
                    Finalizar examen
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </header>

      {expired && !finished && (
        <div className="flex shrink-0 items-center gap-2 border-b bg-warning-soft px-5 py-2 text-sm text-warning-soft-foreground">
          <Clock className="size-4 shrink-0" />
          El tiempo terminó. Todavía podés guardar tu entrega durante un par de minutos.
        </div>
      )}

      <div className="relative grid min-h-0 flex-1 grid-rows-[minmax(0,45%)_minmax(0,1fr)] lg:grid-cols-[minmax(0,44%)_minmax(0,1fr)] lg:grid-rows-1">
        {/* Left: proposal + delivery */}
        <section className="flex min-h-0 flex-col border-b lg:border-r lg:border-b-0">
          <Tabs defaultValue="statement" className="flex min-h-0 flex-1 flex-col gap-0">
            <TabsList variant="line" className="shrink-0 gap-4 border-b px-5 py-2">
              <TabsTrigger value="statement">
                <KeyRound className="size-3.5" /> Propuesta
              </TabsTrigger>
              <TabsTrigger value="delivery">
                <ShieldCheck className="size-3.5" /> Mi entrega
              </TabsTrigger>
            </TabsList>

            <TabsContent
              value="statement"
              className="relative min-h-0 flex-1 overflow-y-auto px-5 py-6 select-none"
              onCopy={blockClipboard}
              onCut={blockClipboard}
              onPaste={blockClipboard}
              onContextMenu={blockClipboard}
            >
              <Watermark label={`${student.name} · Examen`} />
              <Prose text={exam.statement} />
            </TabsContent>

            <TabsContent value="delivery" className="flex min-h-0 flex-1 flex-col gap-3 px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium">Entregá el código de tu aplicación</p>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </div>

              <Textarea
                value={delivery}
                onChange={(e) => {
                  setDelivery(e.target.value);
                  setJustSaved(false);
                }}
                placeholder="Pegá acá el código final de tu aplicación…"
                spellCheck={false}
                className="min-h-0 flex-1 resize-none font-mono text-[13px] leading-relaxed"
                disabled={session.closed_for_submit}
              />

              <div className="flex flex-wrap items-center gap-3">
                <Button onClick={saveDelivery} disabled={!canSubmit || !delivery.trim()}>
                  {submitFetcher.state !== "idle" ? "Guardando…" : "Guardar entrega"}
                </Button>
                {submission?.updated_at && (
                  <span className="num text-xs text-muted-foreground">
                    Última entrega: {formatDateTime(submission.updated_at)}
                  </span>
                )}
                {submitSaved && (
                  <span className="flex items-center gap-1 text-xs font-medium text-success-ink">
                    <Check className="size-3.5" /> Guardado
                  </span>
                )}
                {submitError && <span className="text-xs text-destructive">{submitError}</span>}
              </div>
            </TabsContent>
          </Tabs>
        </section>

        {/* Right: code-only chatbot */}
        <section className="flex min-h-0 flex-col">
          <div className="flex shrink-0 items-center gap-2 border-b px-5 py-2.5">
            <span className="text-sm font-semibold">Asistente de código</span>
            <Badge variant="outline" className="rounded-md text-[10px]">
              solo código
            </Badge>
            <span className="ml-auto text-xs text-muted-foreground">
              Lo que pidas queda registrado
            </span>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
            {messages.length === 0 && !pendingText && (
              <div className="mx-auto mt-10 max-w-sm text-center text-sm text-muted-foreground">
                <MessageSquareText className="mx-auto mb-3 size-6" />
                <p className="font-medium text-foreground">Pedile código para la propuesta</p>
                <p className="mt-1">
                  El asistente devuelve solamente código, sin explicaciones. Copialo y armá tu
                  aplicación.
                </p>
              </div>
            )}

            <div className="space-y-3">
              {messages.map((message) =>
                message.role === "user" ? (
                  <UserBubble key={message.id} content={message.content} />
                ) : (
                  <AssistantBubble key={message.id} content={message.content} />
                ),
              )}

              {pendingText && <UserBubble content={pendingText} />}
              {chat.state !== "idle" && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <span className="size-2 animate-pulse rounded-full bg-muted-foreground" />
                  Generando código…
                </div>
              )}
            </div>

            {chatError && (
              <p className="mt-3 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {chatError}
              </p>
            )}
            <div ref={endRef} />
          </div>

          <div className="shrink-0 border-t bg-background p-3">
            <div className="flex items-end gap-2">
              <Textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send();
                  }
                }}
                placeholder={
                  finished
                    ? "Examen finalizado"
                    : expired
                      ? "El tiempo terminó"
                      : session.messages_left === 0
                        ? "Alcanzaste el límite de mensajes"
                        : "Pedí el código que necesites… (Enter para enviar)"
                }
                disabled={!canChat}
                rows={2}
                className="max-h-40 min-h-[44px] resize-none"
              />
              <Button onClick={send} disabled={!canChat || !text.trim()} size="icon" aria-label="Enviar">
                <Send />
              </Button>
            </div>
            {chat.state === "idle" && !expired && !finished && (
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                Este asistente solo responde con código. No pidas explicaciones: no las va a dar.
              </p>
            )}
          </div>
        </section>

        {tabHidden && !finished && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-background/90 px-8 text-center backdrop-blur-md">
            <EyeOff className="size-6 text-muted-foreground" />
            <p className="text-sm font-medium text-muted-foreground">
              El examen se pausó. Volvé a esta pestaña para continuar.
            </p>
          </div>
        )}
      </div>

      {finished && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-background/95 p-8 text-center backdrop-blur">
          <ShieldCheck className="size-10 text-success-ink" />
          <h2 className="page-title">Examen finalizado</h2>
          <p className="max-w-md text-sm text-muted-foreground">
            {submission
              ? "Tu entrega quedó guardada. Ya podés cerrar esta pestaña."
              : "No registramos una entrega de código. Si querías entregar, avisale al docente."}
          </p>
          <Button
            variant="outline"
            onClick={() => finishFetcher.submit({ intent: "leave" }, { method: "post" })}
          >
            Salir
          </Button>
        </div>
      )}
    </div>
  );
}

function UserBubble({ content }: { content: string }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[88%] rounded-xl rounded-br-sm bg-primary px-3.5 py-2.5 text-sm whitespace-pre-wrap text-primary-foreground">
        {content}
      </div>
    </div>
  );
}

function AssistantBubble({ content }: { content: string }) {
  const code = codeFromMessage(content);

  return (
    <div className="max-w-[94%] rounded-xl rounded-bl-sm border bg-muted/40 px-3.5 py-3">
      <div className="mb-2 flex items-center justify-between gap-3">
        <span className="eyebrow">Asistente</span>
        <CopyCodeButton code={code} />
      </div>
      {hasCodeFence(content) ? (
        <Prose text={content} className="text-[13px]" />
      ) : (
        <pre className="overflow-x-auto rounded-md bg-muted p-2.5 font-mono text-[12.5px] leading-relaxed">
          {content}
        </pre>
      )}
    </div>
  );
}

function CopyCodeButton({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard can be blocked by the browser; the code is still on screen.
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      {copied ? <Check className="size-3" /> : <ClipboardCopy className="size-3" />}
      {copied ? "Copiado" : "Copiar código"}
    </button>
  );
}
