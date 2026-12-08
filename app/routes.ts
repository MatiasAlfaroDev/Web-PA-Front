import {
  type RouteConfig,
  index,
  route,
  layout,
  prefix,
} from "@react-router/dev/routes";

export default [
  index("routes/index.tsx"),

  // La portada del teórico sigue disponible, ya no es la raíz.
  route("inicio", "routes/home.tsx"),

  // Modo vitrina: el teórico de Minecraft, público y sin backend (ver home.tsx)
  route("teorico/:slug", "routes/teorico.tsx"),
  route("equipos", "routes/equipos.tsx"),

  // Examen: público, se entra con el código que entrega el docente (sin cuenta)
  route("examen", "routes/exam/join.tsx"),
  route("examen/sala", "routes/exam/room.tsx"),

  // Auth
  route("login", "routes/login.tsx"),
  route("register", "routes/register.tsx"),
  route("verify-email", "routes/verify-email.tsx"),
  route("forgot-password", "routes/forgot-password.tsx"),
  route("reset-password", "routes/reset-password.tsx"),
  route("logout", "routes/logout.tsx"),

  // Loader-only resource routes (outside layouts to avoid re-running guards)
  route("app/submissions/:submissionId", "routes/submission-status.tsx"),
  route("app/live", "routes/live.tsx"),
  route("admin/challenges/:challengeId", "routes/admin/challenge-data.tsx"),
  route("admin/lessons/:lessonId", "routes/admin/lesson-data.tsx"),
  route("admin/exams/:examId/export", "routes/admin/exam-export.tsx"),

  // Student area
  layout("routes/student/layout.tsx", [
    ...prefix("app", [
      route("courses", "routes/student/courses.tsx"),
      route("courses/:courseId", "routes/student/course-detail.tsx"),
      route("courses/:courseId/challenges/:challengeId", "routes/student/challenge.tsx"),
      route("theory", "routes/student/theory.tsx"),
      route("theory/:courseId", "routes/student/theory-course.tsx"),
      route("theory/:courseId/lessons/:lessonId", "routes/student/lesson.tsx"),
      route("theory/:courseId/lessons/:lessonId/slides", "routes/student/lesson-slides.tsx"),
      route("profile", "routes/student/profile.tsx"),
      route("leaderboard", "routes/student/leaderboard.tsx"),
    ]),
  ]),

  // Teacher / admin area
  layout("routes/admin/layout.tsx", [
    ...prefix("admin", [
      route("courses", "routes/admin/courses.tsx"),
      route("courses/new", "routes/admin/course-new.tsx"),
      route("courses/:courseId", "routes/admin/course-edit.tsx"),
      route("theory", "routes/admin/theory.tsx"),
      route("theory/:courseId", "routes/admin/theory-course.tsx"),
      route("theory/:courseId/lessons/:lessonId/present", "routes/admin/present.tsx"),
      route("settings", "routes/admin/settings.tsx"),
      route("students", "routes/admin/students.tsx"),
      route("students/:studentId", "routes/admin/student-detail.tsx"),
      route("exams", "routes/admin/exams.tsx"),
      route("exams/:examId", "routes/admin/exam-detail.tsx"),
      route("exams/:examId/sessions/:codeId", "routes/admin/exam-session.tsx"),
    ]),
  ]),
] satisfies RouteConfig;
