import { createFileRoute, Outlet, useLocation } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { examQuery } from "@/lib/exam-data";
import { AppTopBar, ExamTabBar } from "@/components/study/Shell";
import { GoalCelebration } from "@/components/study/GoalCelebration";
import { isScript } from "@/lib/scripts";
import { useEffect } from "react";

export const Route = createFileRoute("/_authenticated/exam/$examId")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(examQuery(params.examId)),
  head: () => ({
    meta: [
      { title: "Exam · StudyLamb" },
      { name: "description", content: "Flashcards, memory drills, podcasts, practice and notes for this exam." },
      { property: "og:title", content: "Exam · StudyLamb" },
      { property: "og:description", content: "Study this exam your way." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ExamLayout,
});

function ExamLayout() {
  const { examId } = Route.useParams();
  const { data } = useSuspenseQuery(examQuery(examId));
  const { user } = Route.useRouteContext();
  const { pathname } = useLocation();
  useEffect(() => {
    try { localStorage.setItem(`studylamb.continue.${user.id}`, examId); } catch { /* Storage can be disabled. */ }
  }, [examId, user.id]);
  const home = pathname.replace(/\/$/, "").endsWith(examId);
  return (
    <>
    <AppTopBar name={String(user.user_metadata?.name ?? user.email ?? "")} today={data.today} />
    <div className="exam-layout" data-home={home}>
      <Outlet />
      <ExamTabBar examId={examId} title={data.exam.title} courseId={data.exam.course_id ?? undefined} script={isScript(data.materials)} />
      <GoalCelebration today={data.today} userId={user.id} />
    </div>
    </>
  );
}
