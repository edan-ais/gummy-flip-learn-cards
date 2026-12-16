import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { AlertCircle, Check, Loader2, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { coursesQuery } from "@/lib/courses";
import { Button } from "@/components/ui/button";
import { DeleteDialog } from "@/components/study/DeleteDialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

/** Everything a student can change about a class, shown inside the class: its exams, new exam, rename and delete. */
export function ClassManager({ courseId, examId }: { courseId: string; examId?: string }) {
  const { data } = useQuery(coursesQuery);
  const qc = useQueryClient();
  const nav = useNavigate();
  const [deleting, setDeleting] = useState<{ id: string; kind: "class" | "exam" } | null>(null);
  const c = data?.find((x) => x.id === courseId);
  if (!c || (c.is_sample && c.exams.length < 2)) return null;

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ["courses"] });
    if (examId) await qc.invalidateQueries({ queryKey: ["exam", examId] });
  };
  const rename = async (table: "courses" | "exams", id: string, current: string) => {
    const next = window.prompt(table === "courses" ? "Rename class" : "Rename exam", current)?.trim();
    if (!next || next === current) return;
    const { error } = await supabase.from(table).update({ title: next }).eq("id", id);
    if (error) return void toast.error("Couldn't rename it. Please try again.");
    await refresh();
  };
  const remove = async () => {
    if (!deleting) return;
    const { error } = await supabase.from(deleting.kind === "class" ? "courses" : "exams").delete().eq("id", deleting.id);
    if (error) return void toast.error("Couldn't delete it. Please try again.");
    toast.success(deleting.kind === "class" ? "Class deleted." : "Exam deleted.");
    const gone = deleting.kind === "class" || deleting.id === examId;
    const other = deleting.kind === "exam" ? c.exams.find((e) => e.id !== deleting.id) : undefined;
    if (gone && other) await nav({ to: "/exam/$examId", params: { examId: other.id }, replace: true });
    else if (gone) await nav({ to: "/courses", replace: true });
    await qc.invalidateQueries({ queryKey: ["courses"] });
  };

  return (
    <section className="gummy-card class-manager mt-4 p-4" aria-label={`${c.title} class`}>
      {deleting && <DeleteDialog title={`Delete this ${deleting.kind}?`}
        description={deleting.kind === "class" ? "This also removes its exams and study materials. This can't be undone." : "This removes the exam and its study materials. This can't be undone."}
        onClose={() => setDeleting(null)} onConfirm={remove} />}
      <div className="class-manager-head">
        <div className="min-w-0"><p className="caption">Class</p><h2>{c.title}</h2></div>
        {!c.is_sample && <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Class actions for ${c.title}`} title="Class actions"><MoreHorizontal /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => rename("courses", c.id, c.title)}><Pencil /> Rename class</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setDeleting({ id: c.id, kind: "class" })}><Trash2 /> Delete class</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>}
      </div>
      {c.exams.length > 0 && <ul className="class-exams">
        {c.exams.map((e) => <li key={e.id}>
          <Link to="/exam/$examId" params={{ examId: e.id }} className="class-exam-link" aria-current={e.id === examId ? "page" : undefined}><span>{e.title}</span>
            {e.status === "processing" && <Loader2 size={18} className="animate-spin" aria-label="Still building" />}
            {e.status === "failed" && <AlertCircle size={18} className="text-destructive" aria-label="Needs another try" />}
            {e.id === examId && <Check size={18} aria-label="Open now" />}
          </Link>
          {!e.is_sample && <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Exam actions for ${e.title}`} title="Exam actions"><MoreHorizontal /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => rename("exams", e.id, e.title)}><Pencil /> Rename exam</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setDeleting({ id: e.id, kind: "exam" })}><Trash2 /> Delete exam</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>}
        </li>)}
      </ul>}
      {!c.is_sample && <Button asChild variant="link" className="class-manager-add"><Link to="/exams/new" search={{ courseId: c.id }}><Plus /> New exam</Link></Button>}
    </section>
  );
}
