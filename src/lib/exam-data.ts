import { queryOptions, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import sampleCards from "@/data/sample-cards.json";
import sampleQuestions from "@/data/sample-questions.json";
import sampleNotes from "@/data/sample-notes.txt?raw";
import { schedule, type Grade, type ReviewState } from "./srs";
import { lessonPlan, pace, type Pace, type Plan } from "./pacing";
import { useSettings } from "./settings";

export type Card = Pick<Tables<"cards">, "id" | "exam_id" | "section_id" | "position" | "q" | "a" | "source">;
export type Question = Pick<Tables<"questions">, "id" | "exam_id" | "section_id" | "position" | "q" | "a"> & { wrong_answers?: string[] | null };
export type Section = Tables<"sections">;
export type Podcast = Tables<"podcasts">;
export type Material = Tables<"materials">;

export type ExamBundle = {
  exam: Tables<"exams"> & { course: { title: string; color: string } | null };
  sections: Section[];
  cards: Card[];
  questions: Question[];
  podcasts: Podcast[];
  materials: Material[];
  states: Map<string, ReviewState>;
  today: number;
  plan: Plan;
  pace: Pace;
};

const must = <T>(r: { data: T | null; error: unknown }) => {
  if (r.error) throw r.error;
  return r.data as T;
};

export const examQuery = (examId: string) =>
  queryOptions({
    queryKey: ["exam", examId],
    queryFn: async (): Promise<ExamBundle> => {
      const exam = must(
        await supabase.from("exams").select("*, course:courses(title,color)").eq("id", examId).single(),
      ) as ExamBundle["exam"];
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const [sections, podcasts, materials, rs, ev, cards, questions, plan] = await Promise.all([
        supabase.from("sections").select("*").eq("exam_id", examId).order("position").then(must),
        supabase.from("podcasts").select("*").eq("exam_id", examId).order("position").then(must),
        exam.is_sample
          ? Promise.resolve<Material[]>([
              {
                id: "sample-notes",
                exam_id: examId,
                name: "Exam 2 guide + class notes",
                mime: "text/plain",
                storage_path: null,
                file_hash: null,
                organized_hash: null,
                read_path: null,
                pdf_pages: null,
                extracted_text: sampleNotes,
                created_at: exam.created_at,
              },
            ])
          : supabase.from("materials").select("*").eq("exam_id", examId).order("created_at").then(must),
        supabase.from("review_state").select("*").eq("exam_id", examId).then(must),
        supabase
          .from("study_events")
          .select("id", { count: "exact", head: true })
          .eq("kind", "review")
          .gte("created_at", start.toISOString()),
        exam.is_sample
          ? Promise.resolve(sampleCards as Card[])
          : supabase.from("cards").select("*").eq("exam_id", examId).order("position").then(must),
        exam.is_sample
          ? Promise.resolve(sampleQuestions as Question[])
          : supabase.from("questions").select("*").eq("exam_id", examId).order("position").then(must),
        supabase.from("exam_plans").select("kind,due_date").eq("exam_id", examId).maybeSingle().then(must),
      ]);
      const states = new Map((rs as ReviewState[]).map((r) => [r.item_id, r]));
      const p = (plan as Plan | null) ?? { kind: "exam", due_date: exam.exam_date };
      const newCount = (cards as Card[]).filter((c) => !states.has(c.id)).length;
      return {
        exam,
        sections: sections as Section[],
        podcasts: podcasts as Podcast[],
        materials: materials as Material[],
        cards: cards as Card[],
        questions: questions as Question[],
        states,
        today: ev.count ?? 0,
        plan: p,
        pace: pace(p.due_date, newCount, new Date(), p.kind),
      };
    },
  });

/** Record a review: updates spaced repetition and today's progress. */
export function useGrade(examId: string) {
  const qc = useQueryClient();
  return async (itemId: string, kind: "card" | "question" | "memorize", grade: Grade) => {
    const key = examQuery(examId).queryKey;
    const b = qc.getQueryData<ExamBundle>(key);
    const next = { ...schedule(b?.states.get(itemId), itemId, grade), updated_at: new Date().toISOString() };
    if (b) {
      const states = new Map(b.states);
      states.set(itemId, next);
      qc.setQueryData(key, { ...b, states, today: b.today + 1 });
    }
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return;
    await Promise.all([
      supabase.from("review_state").upsert({
        ...next,
        user_id: u.user.id,
        exam_id: examId,
        kind,
      }),
      supabase.from("study_events").insert({ user_id: u.user.id, exam_id: examId, kind: "review", value: grade }),
    ]);
  };
}

export async function logEvent(examId: string, kind: string, value: string) {
  const { data: u } = await supabase.auth.getUser();
  if (u.user) await supabase.from("study_events").insert({ user_id: u.user.id, exam_id: examId, kind, value });
}

/** The class's lesson plan for a set of cards or questions, shaped by due date, kind and the daily card count. */
export function useLessonPlan<T extends { id: string }>(data: ExamBundle, items: T[]) {
  const { s } = useSettings();
  return lessonPlan(items, data.states, data.plan, s.dailyGoal, data.today);
}

/** The latest build for a study set; checks every few seconds only while one is running. */
export const buildQuery = (examId: string) =>
  queryOptions({
    queryKey: ["build", examId],
    queryFn: async () =>
      (await supabase.from("study_builds").select("id,status,phase,expected_seconds,created_at").eq("exam_id", examId).order("created_at", { ascending: false }).limit(1).maybeSingle()).data,
    staleTime: 0,
    refetchInterval: (q) => (q.state.data?.status === "running" ? 3000 : false),
  });

/** The student's unfinished practice test for a study set, if any. */
export const practiceRunQuery = (examId: string) =>
  queryOptions({
    queryKey: ["practice-run", examId],
    queryFn: async (): Promise<unknown> =>
      (await supabase.from("practice_runs").select("state").eq("exam_id", examId).maybeSingle()).data?.state ?? null,
  });

/** Save (or clear, with null) the student's place in a practice test. */
export async function savePracticeRun(examId: string, state: unknown) {
  // The local session is enough here: the database checks the owner itself, and saving must be quick.
  const userId = (await supabase.auth.getSession()).data.session?.user.id;
  if (!userId) return;
  const r = state === null
    ? await supabase.from("practice_runs").delete().eq("exam_id", examId).eq("user_id", userId)
    : await supabase.from("practice_runs").upsert({ user_id: userId, exam_id: examId, state: state as never, updated_at: new Date().toISOString() });
  if (r.error) throw r.error;
}
