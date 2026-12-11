import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

async function getCourses() {
  const { data, error } = await supabase
    .from("courses")
    .select("id,title,color,is_sample,created_at, exams(id,title,status,created_at,is_sample)")
    .order("is_sample", { ascending: false })
    .order("created_at");
  if (error) throw error;
  return data;
}

export type Course = Awaited<ReturnType<typeof getCourses>>[number];
export const coursesQuery = queryOptions({ queryKey: ["courses"], queryFn: getCourses });
