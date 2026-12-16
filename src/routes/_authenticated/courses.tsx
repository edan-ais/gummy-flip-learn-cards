import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { actionError } from "@/lib/gems-client";
import { Loader2, Check, GraduationCap, Play } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { ClassArtwork } from "@/components/study/ClassArtwork";
import { coursesQuery, pickContinueExam } from "@/lib/courses";
import { buildFinalReview } from "@/lib/study.functions";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/courses")({
  staticData: { sitemap: false },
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
  const [lastExam, setLastExam] = useState<string | null>(null);
  useEffect(() => {
    try { setLastExam(localStorage.getItem(`studylamb.continue.${user.id}`)); } catch { /* Storage can be disabled. */ }
  }, [user.id]);
  // The bottom bar's Add button asks this page to open "new class" or "final review".
  useEffect(() => {
    const run = (k: string | null) => { if (k === "class") { setPicking(false); setAdding(true); } else if (k === "final") { setAdding(false); setPicking(true); } };
    try { const k = sessionStorage.getItem("studylamb.add"); if (k) { sessionStorage.removeItem("studylamb.add"); run(k); } } catch { /* ignore */ }
    const on = (e: Event) => run((e as CustomEvent<string>).detail);
    window.addEventListener("studylamb:add", on);
    return () => window.removeEventListener("studylamb:add", on);
  }, []);
  const [title, setTitle] = useState("");
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [buildingFinal, setBuildingFinal] = useState(false);
  const buildFinal = useServerFn(buildFinalReview);

  const refresh = () => qc.invalidateQueries({ queryKey: ["courses"] });

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const { data: c, error } = await supabase.from("courses").insert({ title: title.trim(), color: "mint", owner_id: user.id }).select("id").single();
    if (error) return toast.error(error.message);
    setTitle("");
    setAdding(false);
    await refresh();
    nav({ to: "/exams/new", search: { courseId: c.id } });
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

  // One tap opens the class: its last-opened exam, else its first ready one. An empty class goes straight to adding an exam.
  const classLink = (c: (typeof data)[number]) => {
    const e = c.exams.find((x) => x.id === lastExam) ?? c.exams.find((x) => x.status === "ready") ?? c.exams[0];
    const art = <ClassArtwork title={c.title} sample={c.is_sample} />;
    return e
      ? <Link to="/exam/$examId" params={{ examId: e.id }} aria-label={`Open ${c.title}`}>{art}</Link>
      : <Link to="/exams/new" search={{ courseId: c.id }} aria-label={`Open ${c.title}`}>{art}</Link>;
  };

  const cont = pickContinueExam(data, lastExam);
  const featured = cont?.course;
  const continueExam = cont?.exam;

  return (
    <main className="page continue-classes">
      <header className="classes-heading">
        <h1 className="sr-only">Classes</h1>
      </header>
      {featured && continueExam && !picking && !adding && <section className="continue-feature" aria-label="Continue studying">
        <p className="eyebrow">{lastExam === continueExam.id ? "Pick up where you left off" : "Ready when you are"}</p>
        <Button asChild variant="ghost" className="class-art feature-art">
          <Link to="/exam/$examId" params={{ examId: continueExam.id }} aria-label={`Continue ${featured.title}`}><ClassArtwork title={featured.title} sample={featured.is_sample} /></Link>
        </Button>
        <div className="continue-copy"><h2>{featured.title}</h2><p>{continueExam.title}</p>
          <Button asChild className="continue-link jump-back"><Link to="/exam/$examId" params={{ examId: continueExam.id }}><span className="jump-play" aria-hidden><Play fill="currentColor" /></span>{lastExam === continueExam.id ? "Jump back in" : "Start studying"}</Link></Button>
        </div>
      </section>}
      <section className="class-library" aria-label="Your class library">
        <div className="classes-heading library-heading"><h2>{picking ? "Choose classes" : "All classes"}</h2>
        </div>
        <div className="class-art-grid">
        {data.map((c) => (
          <div key={c.id} className="class-tile" data-selected={picked.has(c.id)}>
            {picking ? <Button variant="ghost" className="class-art" aria-label={`Include ${c.title} in final review`}
              role="checkbox" aria-checked={picked.has(c.id)} disabled={c.is_sample} onClick={() => togglePick(c.id)}>
              <ClassArtwork title={c.title} sample={c.is_sample} />
              {picked.has(c.id) && <span className="class-picked"><Check size={20} /></span>}
            </Button> : <Button asChild variant="ghost" className="class-art">{classLink(c)}</Button>}
            <h3>{c.title}</h3>
            <p>{c.is_sample ? "Sample class" : `${c.exams.length} exam${c.exams.length === 1 ? "" : "s"}`}</p>
          </div>
        ))}
        </div>
      </section>
      <div className="class-form-area">
        {adding ? (
          <form onSubmit={create} className="class-create space-y-3 animate-pop">
            <input autoFocus className="gummy-input" aria-label="Class name" placeholder="Class name, e.g. Science or Math" value={title} onChange={(e) => setTitle(e.target.value)} />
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
