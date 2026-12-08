import { createCookie, redirect } from "react-router";
import { api } from "./api";

// The exam room is anonymous by design: the student only proves access with
// the code the teacher handed out. Once the code is exchanged for a session,
// the backend returns a random token that we keep in an httpOnly cookie — same
// pattern as the account token in lib/auth.ts.
export const examTokenCookie = createCookie("exam_token", {
  httpOnly: true,
  sameSite: "lax",
  path: "/",
  maxAge: 60 * 60 * 24,
  secure: process.env.NODE_ENV === "production",
});

export async function getExamToken(request: Request): Promise<string | null> {
  return (await examTokenCookie.parse(request.headers.get("Cookie"))) ?? null;
}

export async function clearExamCookie(): Promise<string> {
  return examTokenCookie.serialize("", { maxAge: 0 });
}

export type ExamStatus = "draft" | "open" | "closed";
export type ExamRole = "user" | "assistant";

export interface ExamInfo {
  id: number;
  title: string;
  statement: string;
  duration_minutes: number | null;
  max_messages: number;
}

export interface ExamMessage {
  id: number;
  role: ExamRole;
  content: string;
  flagged: boolean;
  created_at: string | null;
  model?: string | null;
  tokens_in?: number | null;
  tokens_out?: number | null;
}

export interface ExamSessionState {
  started_at: string | null;
  ends_at: string | null;
  finished_at: string | null;
  submitted_at: string | null;
  remaining_seconds: number | null;
  messages_used: number;
  messages_left: number;
  closed_for_chat: boolean;
  closed_for_submit: boolean;
}

export interface ExamSubmission {
  language: string;
  code: string;
  updated_at: string | null;
}

export interface ExamPayload {
  exam: ExamInfo;
  student: { name: string };
  session: ExamSessionState;
  messages: ExamMessage[];
  submission: ExamSubmission | null;
}

export interface ExamJoinResult extends ExamPayload {
  token: string;
}

// Loader guard for /examen/sala: no cookie (or a dead one) goes back to the
// code screen, clearing the stale cookie on the way out.
export async function loadExamRoom(request: Request): Promise<{ token: string; payload: ExamPayload }> {
  const token = await getExamToken(request);

  if (!token) throw redirect("/examen");

  try {
    const payload = await api<ExamPayload>("/exam/session", { token });
    return { token, payload };
  } catch {
    throw redirect("/examen", { headers: { "Set-Cookie": await clearExamCookie() } });
  }
}

// --- Admin side ---

export interface ExamAdminRow {
  id: number;
  title: string;
  status: ExamStatus;
  duration_minutes: number | null;
  max_messages: number;
  max_output_tokens: number;
  codes_count: number;
  started_count: number;
  finished_count: number;
  created_at: string;
}

export interface ExamCodeRow {
  id: number;
  exam_id: number;
  student_name: string;
  code: string;
  started_at: string | null;
  last_seen_at: string | null;
  finished_at: string | null;
  submitted_at: string | null;
  messages_count?: number;
  flagged_count?: number;
  remaining_seconds?: number | null;
}

export interface ExamAdminDetail {
  id: number;
  title: string;
  statement: string;
  status: ExamStatus;
  duration_minutes: number | null;
  max_messages: number;
  max_output_tokens: number;
  created_at: string;
  codes: ExamCodeRow[];
}

export interface ExamTranscript {
  exam: {
    id: number;
    title: string;
    statement: string;
    duration_minutes: number | null;
  };
  session: {
    id: number;
    student_name: string;
    code: string;
    started_at: string | null;
    finished_at: string | null;
    submitted_at: string | null;
    remaining_seconds: number | null;
  };
  messages: ExamMessage[];
  submission: ExamSubmission | null;
}

// --- Formatting helpers ---

export function formatClock(totalSeconds: number | null): string {
  if (totalSeconds == null) return "sin límite";
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return [h, m, sec].map((n) => String(n).padStart(2, "0")).join(":");
}

export function formatDateTime(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleString("es-UY", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Assistant answers are supposed to be a single fenced block. If the model
// misbehaves we still pull out whatever is inside the fences, and fall back to
// the raw body so the student can copy it.
export function codeFromMessage(content: string): string {
  const match = content.match(/```[^\n]*\n([\s\S]*?)```/);
  return (match?.[1] ?? content).trim();
}

export function hasCodeFence(content: string): boolean {
  return /```[^\n]*\n[\s\S]*?```/.test(content);
}
