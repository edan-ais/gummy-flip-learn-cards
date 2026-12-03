import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { actionError, useSpendGuard } from "@/lib/gems-client";
import { GEM_COST, filesCost } from "@/lib/gems";
import { Plus, ChevronRight, Loader2, AlertCircle, Trash2, Pencil, FileUp, Check, GraduationCap, MoreHorizontal, ScrollText } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { ClassArtwork } from "@/components/study/ClassArtwork";
import { buildFinalReview, processSyllabus } from "@/lib/study.functions";
import { Button } from "@/components/ui/button";
import { DeleteDialog } from "@/components/study/DeleteDialog";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";

const COLORS = ["coral", "mint", "sky", "sun", "grape"] as const;

const coursesQuery = queryOptions({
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

export const Route = createFileRoute("/_authenticated/courses")({
  head: () => ({
    meta: [
      { title: "Your classes · StudyLamb" },
      { name: "description", content: "Open a class and exam, or create new ones from your study materials." },
      { property: "og:title", content: "Your classes · StudyLamb" },
      { property: "og:description", content: "Your classes and exams in one place." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(coursesQuery),
  component: Courses,
});

function Courses() {
  const { data } = useSuspenseQuery(coursesQuery);
  const qc = useQueryClient();
  const nav = useNavigate();
  const { user } = Route.useRouteContext();
  const [adding, setAdding] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [lastExam, setLastExam] = useState<string | null>(null);
  useEffect(() => {
    try { setLastExam(localStorage.getItem(`studylamb.continue.${user.id}`)); } catch { /* Storage can be disabled. */ }
  }, [user.id]);
  const [title, setTitle] = useState("");
  const [color, setColor] = useState<string>("mint");
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [buildingFinal, setBuildingFinal] = useState(false);
  const [deleting, setDeleting] = useState<{ id: string; kind: "class" | "exam" } | null>(null);
  const buildFinal = useServerFn(buildFinalReview);

  const refresh = () => qc.invalidateQueries({ queryKey: ["courses"] });

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const { data: c, error } = await supabase.from("courses").insert({ title: title.trim(), color, owner_id: user.id }).select("id").single();
    if (error) return toast.error(error.message);
    setTitle("");
    setAdding(false);
    await refresh();
    nav({ to: "/exams/new", search: { courseId: c.id } });
  };

  const renameCourse = async (id: string, current: string) => {
    const next = prompt("Rename class", current)?.trim();
    if (!next || next === current) return;
    const { error } = await supabase.from("courses").update({ title: next }).eq("id", id);
    if (error) return toast.error(error.message);
    refresh();
  };

  const removeCourse = async (id: string) => {
    setDeleting({ id, kind: "class" });
  };

  const renameExam = async (id: string, current: string) => {
    const next = prompt("Rename exam", current)?.trim();
    if (!next || next === current) return;
    const { error } = await supabase.from("exams").update({ title: next }).eq("id", id);
    if (error) return toast.error(error.message);
    refresh();
  };

  const removeExam = async (id: string) => {
    setDeleting({ id, kind: "exam" });
  };

  const togglePick = (id: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const makeFinal = async () => {
    if (!picked.size) return;
    setBuildingFinal(true);
    try {
      const { examId } = await buildFinal({ data: { courseIds: [...picked] } });
      await qc.invalidateQueries();
      toast.success("Your final review is ready — everything from the classes you picked.");
      nav({ to: "/exam/$examId", params: { examId } });
    } catch (e) {
      actionError(e, "Couldn't build the final review.");
    } finally {
      setBuildingFinal(false);
    }
  };

  const ownCourses = data.filter((c) => !c.is_sample);
  const featured = data.find((c) => c.exams.some((e) => e.id === lastExam))
    ?? ownCourses.find((c) => c.exams.some((e) => e.status === "ready"))
    ?? data.find((c) => c.exams.length > 0);
  const continueExam = featured?.exams.find((e) => e.id === lastExam)
    ?? featured?.exams.find((e) => e.status === "ready") ?? featured?.exams[0];

  return (
    <main className="page continue-classes">
      {deleting && <DeleteDialog title={`Delete this ${deleting.kind}?`}
        description={deleting.kind === "class" ? "This also removes its exams and study materials. This can't be undone." : "This removes the exam and its study materials. This can't be undone."}
        onClose={() => setDeleting(null)} onConfirm={async () => {
          const { error } = await supabase.from(deleting.kind === "class" ? "courses" : "exams").delete().eq("id", deleting.id);
          if (error) { toast.error("Couldn't delete it. Please try again."); return; }
          toast.success(deleting.kind === "class" ? "Class deleted." : "Exam deleted.");
          await refresh();
        }} />}
      <header className="classes-heading">
        <div><p className="eyebrow">StudyLamb</p><h1 className="page-title">Your classes</h1></div>
        {!adding && !picking && <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label="Class tools" title="Class tools"><MoreHorizontal /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setAdding(true)}><Plus /> New class</DropdownMenuItem>
            <DropdownMenuItem asChild><Link to="/scripts/new"><ScrollText /> New script</Link></DropdownMenuItem>
            {ownCourses.length > 0 && <DropdownMenuItem onSelect={() => setPicking(true)}><GraduationCap /> Final review</DropdownMenuItem>}
            <div className="px-2 py-1"><SyllabusUpload onDone={refresh} compact /></div>
          </DropdownMenuContent>
        </DropdownMenu>}
      </header>
      {featured && continueExam && !picking && !adding && <section className="continue-feature" aria-label="Continue studying">
        <p className="eyebrow">{lastExam === continueExam.id ? "Pick up where you left off" : "Ready when you are"}</p>
        <Button asChild variant="ghost" className="class-art feature-art">
          <Link to="/exam/$examId" params={{ examId: continueExam.id }} aria-label={`Continue ${featured.title}`}><ClassArtwork title={featured.title} sample={featured.is_sample} /></Link>
        </Button>
        <div className="continue-copy"><h2>{featured.title}</h2><p>{continueExam.title}</p>
          <Button asChild className="continue-link"><Link to="/exam/$examId" params={{ examId: continueExam.id }}>Continue <ChevronRight /></Link></Button>
        </div>
      </section>}
      <section className="class-library" aria-label="Your class library">
        <div className="classes-heading library-heading"><h2>{picking ? "Choose classes" : "All classes"}</h2>
          {!adding && !picking && <Button variant="ghost" size="icon" className="class-add" onClick={() => setAdding(true)} aria-label="New class" title="New class"><Plus /></Button>}
        </div>
        <div className="class-art-grid">
        {data.map((c) => (
          <div key={c.id} className="class-tile" data-selected={expanded === c.id || picked.has(c.id)}>
            <Button variant="ghost" className="class-art" aria-label={picking ? `Include ${c.title} in final review` : `Open ${c.title}`} aria-expanded={picking ? undefined : expanded === c.id}
              {...(picking ? { role: "checkbox", "aria-checked": picked.has(c.id) } : {})}
              disabled={picking && c.is_sample}
              onClick={() => picking ? togglePick(c.id) : setExpanded(expanded === c.id ? null : c.id)}>
              <ClassArtwork title={c.title} sample={c.is_sample} />
              {picking && picked.has(c.id) && <span className="class-picked"><Check size={20} /></span>}
            </Button>
            <h3>{c.title}</h3>
            <p>{c.is_sample ? "Sample class" : `${c.exams.length} exam${c.exams.length === 1 ? "" : "s"}`}</p>
          </div>
        ))}
        </div>
        {data.filter((c) => c.id === expanded && !picking).map((c) => <section className="class-expanded" key={c.id} aria-label={`${c.title} exams`}>
          <div className="classes-heading"><h2>{c.title}</h2>
            {!c.is_sample && <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Class actions for ${c.title}`} title="Class actions"><MoreHorizontal /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => renameCourse(c.id, c.title)}><Pencil /> Rename class</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => removeCourse(c.id)}><Trash2 /> Delete class</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>}
          </div>
          <ul className="class-exams">
            {c.exams.map((e) => <li key={e.id}>
              <Link to="/exam/$examId" params={{ examId: e.id }} className="class-exam-link"><span>{e.title}</span>
                {e.status === "processing" && <Loader2 size={18} className="animate-spin" />}
                {e.status === "failed" && <AlertCircle size={18} className="text-destructive" />}
                <ChevronRight size={18} />
              </Link>
              {!e.is_sample && <DropdownMenu>
                <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Exam actions for ${e.title}`} title="Exam actions"><MoreHorizontal /></Button></DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => renameExam(e.id, e.title)}><Pencil /> Rename exam</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => removeExam(e.id)}><Trash2 /> Delete exam</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>}
            </li>)}
          </ul>
          {!c.is_sample && <Button asChild variant="link"><Link to="/exams/new" search={{ courseId: c.id }}><Plus /> New exam</Link></Button>}
        </section>)}
      </section>
      <div className="class-form-area">
        {adding ? (
          <form onSubmit={create} className="class-create space-y-3 animate-pop">
            <input autoFocus className="gummy-input" aria-label="Class name" placeholder="Class name, e.g. Science or Math" value={title} onChange={(e) => setTitle(e.target.value)} />
            <div className="flex gap-2">
              {COLORS.map((k) => (
                <Button variant="ghost" size="icon" type="button" key={k} className="swatch" data-color={k} data-active={color === k} onClick={() => setColor(k)} aria-label={k} />
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Button variant="ghost" type="button" onClick={() => setAdding(false)}>
                Cancel
              </Button>
              <Button type="submit">
                Create
              </Button>
            </div>
          </form>
        ) : picking ? (
          <div className="space-y-3 animate-pop">
            <p className="text-sm font-bold">Pick the classes on your final ({picked.size} picked)</p>
            <div className="grid grid-cols-2 gap-3">
              <Button
                variant="ghost"
                onClick={() => {
                  setPicking(false);
                  setPicked(new Set());
                }}
              >
                Cancel
              </Button>
              <Button disabled={!picked.size || buildingFinal} onClick={makeFinal}>
                {buildingFinal ? <Loader2 className="animate-spin" size={18} /> : <GraduationCap size={18} />} Build final review
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </main>
  );
}

/** Upload a syllabus; AI reads it and creates the class with its major exams. */
function SyllabusUpload({ onDone, compact = false }: { onDone: () => Promise<unknown>; compact?: boolean }) {
  const spend = useSpendGuard();
  const run = useServerFn(processSyllabus);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  const handle = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    const ok = f.type === "application/pdf" || f.type.startsWith("image/") || f.name.endsWith(".docx") || f.type.startsWith("text/");
    if (!ok) return toast.error("Use a PDF, photo, Word (.docx) or text file.");
    if (f.size > 25 * 1024 * 1024) return toast.error("That file is over 25 MB.");
    const needsRead = !f.name.endsWith(".docx") && !f.type.startsWith("text/");
    if (!(await spend.confirmSpend(GEM_COST.parseBase + (needsRead ? filesCost([f.size]) : 0)))) return;
    setBusy(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("Please sign in to add your syllabus.");
      let text = "";
      let path: string | undefined;
      if (f.name.endsWith(".docx")) {
        const mammoth = await import("mammoth");
        text = (await mammoth.extractRawText({ arrayBuffer: await f.arrayBuffer() })).value;
      } else if (f.type.startsWith("text/")) {
        text = await f.text();
      } else {
        path = `${u.user.id}/syllabus/${crypto.randomUUID()}-${f.name.replace(/[^\w.-]/g, "_")}`;
        const { error } = await supabase.storage.from("materials").upload(path, f, { contentType: f.type || undefined });
        if (error) throw error;
      }
      const r = await run({ data: { name: f.name, mime: f.type || "text/plain", text: text || undefined, path } });
      toast.success(`Added ${r.created.length} class${r.created.length === 1 ? "" : "es"} with ${r.created.reduce((n, c) => n + c.exams, 0)} exams from your syllabus.`);
      await onDone();
    } catch (e) {
      actionError(e, "We couldn't read that syllabus. Try a clearer file.");
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  };

  return (
    <>
      {spend.dialog}
      <Button variant="outline" className={compact ? "gummy-chip" : "gummy-btn w-full"} onClick={() => ref.current?.click()} disabled={busy}>
        {busy ? <Loader2 className="animate-spin" size={18} /> : <FileUp size={18} />} Upload a syllabus
      </Button>
      <input ref={ref} type="file" hidden accept=".pdf,image/*,.docx,.txt,.md,text/plain" onChange={(e) => handle(e.target.files)} />
    </>
  );
}
