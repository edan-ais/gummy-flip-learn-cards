import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const coursesQuery = queryOptions({
  queryKey: ["courses"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("courses")
      .select("id,title,color,is_sample,created_at, exams(id,title,status,created_at,is_sample)")
      .order("is_sample", { ascending: false })
      .order("created_at");
    if (error) throw error;
    return data;
  },
});

type CourseWithExams = {
  id: string;
  title: string;
  is_sample: boolean;
  exams: { id: string; title: string; status: string }[];
};

/** The class and exam the Classes screen features, so their screen can be warmed before the tap. */
export function pickContinueExam<T extends CourseWithExams>(data: T[], lastExam: string | null): { course: T; exam: T["exams"][number] } | undefined {
  const own = data.filter((c) => !c.is_sample);
  const course =
    data.find((c) => c.exams.some((e) => e.id === lastExam)) ??
    own.find((c) => c.exams.some((e) => e.status === "ready")) ??
    own.find((c) => c.exams.length > 0) ??
    data.find((c) => c.exams.length > 0);
  const exam = course?.exams.find((e) => e.id === lastExam) ?? course?.exams.find((e) => e.status === "ready") ?? course?.exams[0];
  return course && exam ? { course, exam } : undefined;
}
