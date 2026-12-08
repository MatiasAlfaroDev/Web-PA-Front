import type { Route } from "./+types/exam-export";
import { BASE_URL } from "~/lib/api";
import { getTokenOrRedirect, requireUser } from "~/lib/auth";

// Loader-only resource route: the teacher's Bearer token lives in an httpOnly
// cookie, so the browser cannot hit the API directly. We fetch the CSV here and
// hand it back as a download.
export async function loader({ request, params }: Route.LoaderArgs) {
  await requireUser(request, "teacher");
  const token = await getTokenOrRedirect(request);

  const res = await fetch(`${BASE_URL}/teacher/exams/${params.examId}/export`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "text/csv",
    },
  });

  if (!res.ok) {
    throw new Response(await res.text(), { status: res.status });
  }

  return new Response(await res.text(), {
    headers: {
      "Content-Type": "text/csv; charset=UTF-8",
      "Content-Disposition": `attachment; filename="examen-${params.examId}-historial.csv"`,
    },
  });
}
