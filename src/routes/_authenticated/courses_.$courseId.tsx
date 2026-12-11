import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { AlertCircle, ArrowLeft, Camera, ChevronRight, Ellipsis, FileText, FolderOpen, GraduationCap, Layers, LayoutGrid, Loader2, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ClassArtwork } from "@/components/study/ClassArtwork";
import { DeleteDialog } from "@/components/study/DeleteDialog";
import { supabase } from "@/integrations/supabase/client";
import { coursesQuery, type Course } from "@/lib/courses-data";
import { SCRIPT_MIME } from "@/lib/scripts";

const materialsQuery = (courseId: string, examIds: string[], userId: string) => queryOptions({
  queryKey: ["class-materials", courseId, userId, examIds],
  queryFn: async () => {
    if (!examIds.length) return { files: [], notes: [] };
    const [files, notes] = await Promise.all([
      supabase.from("materials").select("id, exam_id, name, mime").in("exam_id", examIds).order("created_at", { ascending: false }),
      supabase.from("personal_notes").select("id, exam_id").in("exam_id", examIds).eq("user_id", userId).order("created_at", { ascending: false }),
    ]);
    if (files.error) throw files.error;
    if (notes.error) throw notes.error;
    return { files: files.data, notes: notes.data };
  },
});

const sections = [
  { id: "overview", label: "Overview", icon: LayoutGrid },
  { id: "sets", label: "Study sets", icon: Layers },
  { id: "materials", label: "Materials", icon: FolderOpen },
] as const;
type Section = (typeof sections)[number]["id"];
type AddKind = "photo" | "note" | "set";
type Target = { id: string; title: string; kind: "class" | "exam" };

export const Route = createFileRoute("/_authenticated/courses_/$courseId")({
  validateSearch: (s: Record<string, unknown>): { section?: Section } => ({
    section: s.section === "sets" || s.section === "materials" ? s.section : undefined,
  }),
  loader: async ({ params: { courseId }, context: { queryClient, user } }) => {
    const courses = await queryClient.ensureQueryData(coursesQuery);
    const course = courses.find((c) => c.id === courseId);
    if (!course) throw notFound();
    await queryClient.ensureQueryData(materialsQuery(courseId, course.exams.map((e) => e.id), user.id));
  },
  component: ClassRoute,
});

function ClassRoute() {
  const { courseId } = Route.useParams();
  const { data: courses } = useSuspenseQuery(coursesQuery);
  const course = courses.find((c) => c.id === courseId);
  if (!course) return <main className="page"><Link to="/courses">Back to classes</Link></main>;
  return <ClassHub key={courseId} course={course} />;
}

function ClassHub({ course }: { course: Course }) {
  const courseId = course.id;
  const { user } = Route.useRouteContext();
  const { section = "overview" } = Route.useSearch();
  const qc = useQueryClient();
  const nav = useNavigate();
  const [last, setLast] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<AddKind>("set");
  const [destination, setDestination] = useState("new");
  const [deleting, setDeleting] = useState<Target | null>(null);
  const [renaming, setRenaming] = useState<Target | null>(null);
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    try { setLast(localStorage.getItem(`studylamb.continue.${user.id}`)); } catch { /* optional storage */ }
  }, [user.id]);
  const { data: { files, notes } } = useSuspenseQuery(materialsQuery(courseId, course.exams.map((exam) => exam.id), user.id));
  const ordered = [...course.exams].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const ready = ordered.filter((exam) => exam.status === "ready");
  const resume = ready.find((exam) => exam.id === last) ?? ready[0];
  const scripts = new Set(files.filter((f) => f.mime === SCRIPT_MIME).map((f) => f.exam_id));
  const destinations = ordered.filter((exam) => !exam.is_sample && !scripts.has(exam.id) && exam.status === "ready");
  const byId = new Map(ordered.map((exam) => [exam.id, exam.title]));
  const materials = files.filter((file) => file.mime !== SCRIPT_MIME);
  const noteSets = [...new Set(notes.map((note) => note.exam_id))];
  const count = materials.length + notes.length;
  if (course.is_sample && !count && ready.length) {
    materials.push({ id: "sample-notes", exam_id: ready[0].id, name: "Sample class notes", mime: "text/plain" });
  }

  const goToAdd = (action: AddKind, target?: string) => {
    setAdding(false);
    if (action === "note" && target) {
      void nav({ to: "/exam/$examId", params: { examId: target }, search: { notes: true }, hash: "study-materials" });
      return;
    }
    void nav({ to: "/exams/new", search: { courseId, examId: target, source: action === "set" ? undefined : action, fromClass: true } });
  };
  const choose = (action: AddKind) => {
    if (action === "set" || !destinations.length) return goToAdd(action);
    setKind(action);
    setDestination(destinations.length === 1 ? destinations[0].id : "");
  };
  const changeName = (target: Target) => { setTitle(target.title); setRenaming(target); };
  const rename = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!renaming || !title.trim() || saving) return;
    setSaving(true);
    const { error } = await supabase.from(renaming.kind === "class" ? "courses" : "exams").update({ title: title.trim() }).eq("id", renaming.id);
    setSaving(false);
    if (error) return toast.error("Couldn't rename it. Please try again.");
    setRenaming(null);
    await Promise.all([qc.invalidateQueries({ queryKey: ["courses"] }), qc.invalidateQueries({ queryKey: ["exam"] })]);
  };
  const menu = (target: Target) => {
    const label = target.kind === "class" ? "class" : "study set";
    return <DropdownMenu>
      <DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="icon" className="hub-menu" aria-label={`Actions for ${target.title}`}><Ellipsis /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => changeName(target)}><Pencil /> Rename {label}</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setDeleting(target)}><Trash2 /> Delete {label}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>;
  };
  const navItems = <>
    <Link to="/courses" activeOptions={{ exact: true }} className="hub-nav-link"><GraduationCap size={20} /><span>Classes</span></Link>
    {sections.map(({ id, label, icon: Icon }) => <Link key={id} to="/courses/$courseId" params={{ courseId }} search={{ section: id === "overview" ? undefined : id }} className="hub-nav-link" activeOptions={{ exact: true, includeSearch: true, explicitUndefined: true }} aria-current={section === id ? "page" : undefined} data-selected={section === id}><Icon size={20} /><span>{label}</span></Link>)}
  </>;

  return <div className="class-hub">
    <nav className="hub-nav" aria-label="Class navigation">{navItems}</nav>
    <main className="hub-main" aria-label={course.title}>
      <Link className="hub-back" to="/courses"><ArrowLeft size={17} /> All classes</Link>
      <header className="hub-header">
        <div className="hub-class"><span className="hub-art"><ClassArtwork title={course.title} sample={course.is_sample} /></span><div><h1>{course.title}</h1><p>{course.is_sample ? "Sample class" : `${ordered.length} study ${ordered.length === 1 ? "set" : "sets"} · ${count} ${count === 1 ? "material" : "materials"}`}</p></div></div>
        {!course.is_sample && <div className="hub-header-actions">
          <Dialog open={adding} onOpenChange={(open) => { setAdding(open); if (open) setKind("set"); }}>
            <DialogTrigger asChild><Button className="hub-add"><Plus size={19} /> Add to class</Button></DialogTrigger>
            <DialogContent className="hub-dialog">
              <DialogTitle>{kind === "set" ? "Add to class" : kind === "photo" ? "Add a photo" : "Add notes"}</DialogTitle>
              <DialogDescription>{course.title}{kind !== "set" ? " · Choose a study set" : ""}</DialogDescription>
              {kind === "set" ? <div className="hub-add-choices">
                <Button variant="outline" onClick={() => choose("photo")}><Camera /> Photo or file</Button>
                <Button variant="outline" onClick={() => choose("note")}><FileText /> Add notes</Button>
                <Button variant="outline" onClick={() => choose("set")}><Layers /> New study set</Button>
              </div> : <>
                <label className="sr-only" htmlFor="hub-destination">Study set</label>
                <select id="hub-destination" className="gummy-input" value={destination} onChange={(event) => setDestination(event.target.value)}>
                  <option value="" disabled>Choose a study set</option>
                  {destinations.map((exam) => <option key={exam.id} value={exam.id}>{exam.title}</option>)}
                  <option value="new">Create a new study set</option>
                </select>
                <div className="flex justify-between gap-2"><Button variant="ghost" onClick={() => setKind("set")}>Back</Button><Button disabled={!destination} onClick={() => goToAdd(kind, destination === "new" ? undefined : destination)}>Continue</Button></div>
              </>}
            </DialogContent>
          </Dialog>
          {menu({ id: courseId, title: course.title, kind: "class" })}
        </div>}
      </header>
      {section === "overview" && resume && <section className="hub-resume" aria-label="Continue studying"><div><p>Continue studying</p><h2>{resume.title}</h2></div><Button asChild variant="outline"><Link to="/exam/$examId" params={{ examId: resume.id }}><Play size={16} /> Resume</Link></Button></section>}
      {section !== "materials" && <section className="hub-group" aria-labelledby="hub-sets">
        <h2 id="hub-sets">Study sets</h2>
        {ordered.length ? <ul className="hub-rows">{ordered.map((exam) => <li key={exam.id} className="hub-row">
          <Link to="/exam/$examId" params={{ examId: exam.id }}><span className="hub-row-icon"><Layers size={18} /></span><strong>{exam.title}</strong>
            {exam.status === "processing" && <span className="hub-row-meta"><Loader2 size={16} className="animate-spin" /> Building</span>}
            {exam.status === "failed" && <span className="hub-row-meta"><AlertCircle size={16} /> Needs attention</span>}
            <ChevronRight size={17} />
          </Link>
          {!exam.is_sample && menu({ id: exam.id, title: exam.title, kind: "exam" })}
        </li>)}</ul> : <div className="hub-empty"><Layers size={22} /><div><strong>No study sets yet</strong><p>Add a photo or some notes to get started.</p></div></div>}
      </section>}
      {section !== "sets" && <section className="hub-group" aria-labelledby="hub-materials">
        <div className="hub-group-title"><h2 id="hub-materials">Materials</h2>{section === "overview" && materials.length + noteSets.length > 3 && <Link to="/courses/$courseId" params={{ courseId }} search={{ section: "materials" }}>View all</Link>}</div>
        {materials.length || noteSets.length ? <ul className="hub-rows">
          {materials.slice(0, section === "overview" ? 3 : undefined).map((file) => <li key={file.id} className="hub-row"><Link to="/exam/$examId" params={{ examId: file.exam_id }} search={{ material: file.id }} hash="study-materials"><span className="hub-row-icon"><FileText size={18} /></span><strong>{file.name}</strong><span className="hub-row-meta">{byId.get(file.exam_id)}</span><ChevronRight size={17} /></Link></li>)}
          {noteSets.slice(0, section === "overview" ? Math.max(0, 3 - materials.length) : undefined).map((id) => <li key={id} className="hub-row"><Link to="/exam/$examId" params={{ examId: id }} search={{ notes: true }} hash="study-materials"><span className="hub-row-icon"><FileText size={18} /></span><strong>My notes</strong><span className="hub-row-meta">{byId.get(id)}</span><ChevronRight size={17} /></Link></li>)}
        </ul> : <div className="hub-empty"><FolderOpen size={22} /><div><strong>No materials yet</strong><p>Photos, files and notes will show up here.</p></div></div>}
      </section>}
    </main>
    <Dialog open={!!renaming} onOpenChange={(open) => { if (!open) setRenaming(null); }}>
      <DialogContent className="hub-dialog"><DialogTitle>Rename {renaming?.kind === "class" ? "class" : "study set"}</DialogTitle><DialogDescription className="sr-only">Enter the new name.</DialogDescription>
        <form onSubmit={rename} className="grid gap-3"><input className="gummy-input" aria-label="New name" value={title} onChange={(event) => setTitle(event.target.value)} /><Button type="submit" disabled={saving || !title.trim()}>Save</Button></form>
      </DialogContent>
    </Dialog>
    {deleting && <DeleteDialog title={`Delete this ${deleting.kind === "class" ? "class" : "study set"}?`} description={deleting.kind === "class" ? "This also removes its study sets and materials. This can't be undone." : "This removes the study set and its materials. This can't be undone."} onClose={() => setDeleting(null)} onConfirm={async () => {
      const { error } = await supabase.from(deleting.kind === "class" ? "courses" : "exams").delete().eq("id", deleting.id);
      if (error) { toast.error("Couldn't delete it. Please try again."); return; }
      if (deleting.kind === "class") await nav({ to: "/courses" });
      await Promise.all([qc.invalidateQueries({ queryKey: ["courses"] }), qc.invalidateQueries({ queryKey: ["class-materials", courseId] })]);
      toast.success(deleting.kind === "class" ? "Class deleted." : "Study set deleted.");
    }} />}
  </div>;
}
