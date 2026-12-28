import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { FileText, Image as ImageIcon, ClipboardType, X, Upload, Camera, ChevronLeft, MessagesSquare, ScrollText } from "lucide-react";
import { coursesQuery } from "@/lib/courses";
import { ScriptEditor } from "@/components/study/ScriptEditor";
import { TaskProgress } from "@/components/study/TaskProgress";
import { studySetSeconds } from "@/lib/progress-estimate";
import { toast } from "sonner";
import { actionError, useSpendGuard } from "@/lib/gems-client";

import { supabase } from "@/integrations/supabase/client";
import { processExam, quoteStudyBuild } from "@/lib/study.functions";
import { restorePendingUpload, persistPendingUpload } from "@/lib/pending-upload";
import { Page } from "@/components/study/Shell";

type Search = { courseId?: string; examId?: string; pending?: boolean; course?: string; kind?: "memorize" };

export const Route = createFileRoute("/_authenticated/exams/new")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): Search => ({
    courseId: typeof s.courseId === "string" ? s.courseId : undefined,
    examId: typeof s.examId === "string" ? s.examId : undefined,
    pending: s.pending === "1" || s.pending === 1 || s.pending === true,
    course: typeof s.course === "string" ? s.course : undefined,
    kind: s.kind === "memorize" ? "memorize" : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Add materials · StudyLamb" },
      { name: "description", content: "Upload notes, chapters or photos and turn them into study materials." },
      { property: "og:title", content: "Add materials · StudyLamb" },
      { property: "og:description", content: "Upload study materials and build your exam prep." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NewExam,
});

import { hashFile, prepareFile, prepareReading, saveReadingCopy } from "@/lib/prepare-upload";

type Item = { id: string; file?: File; text?: string; name: string; kind: "pdf" | "image" | "doc" | "text"; hash?: string };

const kindOf = (f: File): Item["kind"] | null => {
  if (f.type === "application/pdf") return "pdf";
  if (f.type.startsWith("image/")) return "image";
  if (f.name.endsWith(".docx")) return "doc";
  if (f.type.startsWith("text/") || /\.(txt|md)$/i.test(f.name)) return "text";
  return null;
};

function NewExam() {
  const { courseId, examId, pending, course, kind } = Route.useSearch();
  const { data: classes = [] } = useQuery(coursesQuery);
  const own = classes.filter((c) => !c.is_sample);
  // Which class this goes into: the one we came from, one picked here, or a new one named here.
  const [cidPick, setCidPick] = useState<string | undefined>(courseId);
  const [mode, setMode] = useState<"qa" | "memorize">(kind === "memorize" ? "memorize" : "qa");
  const [scriptIds] = useState(() => ({ examId: crypto.randomUUID(), courseId: crypto.randomUUID() }));
  const { user } = Route.useRouteContext();
  const nav = useNavigate();
  const qc = useQueryClient();
  const processFn = useServerFn(processExam);
  const quoteFn = useServerFn(quoteStudyBuild);
  const { mutateAsync: process } = useMutation({ mutationFn: processFn });
  const { mutateAsync: quote } = useMutation({ mutationFn: quoteFn });
  const [title, setTitle] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [paste, setPaste] = useState("");
  const [showPaste, setShowPaste] = useState(false);
  const [courseName, setCourseName] = useState(course ?? "");
  const [busy, setBusy] = useState<{ label: string; startedAt: number; est: number; floor: number; cost?: number; unknownOrganizing?: boolean } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const { confirmSpend, dialog } = useSpendGuard();
  const existingHashes = useRef<Set<string> | null>(null);
  // Remember what this screen already saved so a retry never creates copies.
  const createdExam = useRef<string | null>(null);
  const createdCourse = useRef<string | null>(null);
  const savedItems = useRef<Set<string>>(new Set());
  // Files the AI still has to read (scans, photos), by item, with their size. Kept across retries.
  const aiReads = useRef<Map<string, number>>(new Map());
  const readChars = useRef<Map<string, number>>(new Map());
  const submitting = useRef(false);

  const knownHashes = async () => {
    if (!existingHashes.current) {
      existingHashes.current = new Set(
        examId
          ? ((await supabase.from("materials").select("file_hash").eq("exam_id", examId).not("file_hash", "is", null)).data ?? []).map(
              (m) => m.file_hash as string,
            )
          : [],
      );
    }
    return existingHashes.current;
  };

  const addFiles = async (files: FileList | null) => {
    const next: Item[] = [];
    const known = await knownHashes();
    const picked = Array.from(files ?? []);
    const prep = picked.some((x) => x.type.startsWith("image/")) ? toast.loading("Getting your photos ready…") : null;
    for (const raw of picked) {
      const { file: f, hash } = await prepareFile(raw);
      const k = kindOf(f);
      if (!k) {
        toast.error(`${f.name}: use PDF, photos, Word (.docx) or text files.`);
        continue;
      }
      if (f.size > 25 * 1024 * 1024) {
        toast.error(`${f.name} is over 25 MB.`);
        continue;
      }
      if (known.has(hash) || items.some((x) => x.hash === hash) || next.some((x) => x.hash === hash)) {
        toast(`${f.name} is already uploaded — skipping the copy.`);
        continue;
      }
      next.push({ id: crypto.randomUUID(), file: f, name: f.name, kind: k, hash });
    }
    if (prep) toast.dismiss(prep);
    setItems((x) => [...x, ...next]);
  };

  // Onboarding hands off picked files here after sign-in.
  useEffect(() => {
    if (!pending) return;
    let cancelled = false;
    void restorePendingUpload().then((p) => {
    if (cancelled) return;
    if (!p) return;
    if (p.courseName && !courseId) setCourseName(p.courseName);
    setItems((x) => [
      ...p.files
        .flatMap((f) => {
          const kind = kindOf(f);
          return kind ? [{ id: crypto.randomUUID(), file: f, name: f.name, kind, hash: undefined }] : [];
        }),
      ...(p.text ? [{ id: crypto.randomUUID(), text: p.text, name: "Pasted notes", kind: "text" as const }] : []),
      ...x,
    ]);
    }).catch(() => toast.error("Please select your notes again."));
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async () => {
    if (!examId && !title.trim()) return toast.error("Give it a name first.");
    if (!items.length) return toast.error("Add at least one study material.");
    if (submitting.current) return;
    submitting.current = true;
    try {
      let cid = cidPick ?? createdCourse.current ?? undefined;
      if (!cid && courseName.trim()) {
        const { data: c, error: cerr } = await supabase
          .from("courses")
          .insert({ title: courseName.trim(), color: "mint", owner_id: user.id })
          .select("id")
          .single();
        if (cerr) throw cerr;
        cid = c.id;
        createdCourse.current = c.id;
      }
      if (!cid) {
        setBusy(null);
        return toast.error("Pick a class first, then add your materials.");
      }
      const uploadTotal = items.length;
      const uploadEst = Math.max(4, Math.round(items.reduce((n, it) => n + (it.file?.size ?? 0), 0) / (1024 * 1024) * 2 + uploadTotal));
      const uploadStart = Date.now();
      let uploaded = 0;
      setBusy({ label: "Uploading your materials", startedAt: uploadStart, est: uploadEst, floor: 0 });
      let id = examId ?? createdExam.current ?? undefined;
      if (!id) {
        const { data, error } = await supabase
          .from("exams")
          .insert({ course_id: cid, owner_id: user.id, title: title.trim(), status: "processing" })
          .select("id")
          .single();
        if (error) throw error;
        id = data.id;
        createdExam.current = data.id;
      }
      for (const it of items) {
        if (savedItems.current.has(it.id)) continue;
        let text = it.text ?? "";
        let path: string | null = null;
        let mime = it.file?.type || "text/plain";
        // Files handed over from onboarding arrive without a fingerprint.
        const hash = it.file ? (it.hash ?? (await hashFile(it.file))) : null;
        const reading = it.file && hash ? await prepareReading(it.file, hash) : null;
        if (reading) text = reading.text;
        if (it.kind === "doc") mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        if (it.file && !text && (it.kind === "pdf" || it.kind === "image")) aiReads.current.set(it.id, it.file.size);
        readChars.current.set(it.id, text.length);
        if (it.file) {
          path = `${user.id}/${id}/${it.id}-${it.file.name.replace(/[^\w.-]/g, "_")}`;
          const { error } = await supabase.storage.from("materials").upload(path, it.file, { contentType: it.file.type || undefined });
          if (error) throw error;
        }
        const readPlan = reading && path ? await saveReadingCopy(reading, path) : { read_path: null, pdf_pages: null };
        const { error } = await supabase
          .from("materials")
          .insert({ exam_id: id, name: it.name, mime, storage_path: path, extracted_text: text, file_hash: hash, ...readPlan });
        if (error) throw error;
        savedItems.current.add(it.id);
        uploaded++;
        setBusy({ label: `Uploading your materials (${uploaded}/${uploadTotal})`, startedAt: uploadStart, est: uploadEst, floor: uploaded / uploadTotal });
      }
      setBusy(null);
      const quoted = await quote({ data: { examId: id } });
      if (quoted.initial && !(await confirmSpend(quoted.initial + (quoted.organizing ?? 0)))) return;
      const chars = items.reduce((n, it) => n + (readChars.current.get(it.id) ?? it.text?.length ?? 0), 0);
      setBusy({ label: "Reading and organizing", startedAt: Date.now(), est: studySetSeconds(quoted.sizes, chars), floor: 0, cost: quoted.initial + (quoted.organizing ?? 0), unknownOrganizing: quoted.unread });
      const r = await process({ data: { examId: id } });
      await qc.invalidateQueries();
      if (!r.ok) actionError(r.error, "We couldn't build this study set.");
      else {
        if (pending) await persistPendingUpload(null);
        toast.success("Your study set is ready. Next: start with Cards.");
      }
      nav({ to: "/exam/$examId", params: { examId: id } });
    } catch (e) {
      actionError(e, "That upload didn't go through. Try again.");
      setBusy(null);
    } finally {
      submitting.current = false;
    }
  };

  const Icon = { pdf: FileText, image: ImageIcon, doc: FileText, text: ClipboardType };

  if (busy)
    return (
      <Page title="Building your study set">
        <div className="gummy-card flex flex-col items-center gap-4 px-5 py-10 text-center animate-pop">
          <TaskProgress label={busy.label} startedAt={busy.startedAt} estSeconds={busy.est} floor={busy.floor} cost={busy.cost} unknownOrganizing={busy.unknownOrganizing} />
          <p className="text-sm text-muted-foreground">We're splitting it into sections, flashcards and practice questions.</p>
        </div>
      </Page>
    );

  return (
    <Page
      title={examId ? "Add more" : "Add materials"}
      action={
        <button className="gummy-icon" onClick={() => nav({ to: examId ? "/exam/$examId" : "/courses", params: examId ? { examId } : undefined })} aria-label="Back">
          <ChevronLeft />
        </button>
      }
    >
      {dialog}
      {!examId && !courseId && (
        <div className="mb-4">
          <p className="mb-2 font-bold">Which class?</p>
          {own.length > 0 && <div className="pill-row" role="radiogroup" aria-label="Class">
            {own.map((c) => (
              <button key={c.id} type="button" role="radio" aria-checked={cidPick === c.id} className="pill" data-active={cidPick === c.id} onClick={() => { setCidPick(c.id); setCourseName(""); }}>{c.title}</button>
            ))}
            <button type="button" role="radio" aria-checked={!cidPick} className="pill" data-active={!cidPick} onClick={() => setCidPick(undefined)}>New class</button>
          </div>}
          {!cidPick && <input className="gummy-input mt-3" aria-label="New class name" placeholder="Class name, e.g. Science or Math" value={courseName} onChange={(e) => setCourseName(e.target.value)} />}
        </div>
      )}
      {!examId && (
        <div className="mb-4">
          <div className="seg" role="tablist" aria-label="What kind of material">
            <button type="button" role="tab" aria-selected={mode === "qa"} data-active={mode === "qa"} onClick={() => setMode("qa")}><MessagesSquare size={15} /> Q&A</button>
            <button type="button" role="tab" aria-selected={mode === "memorize"} data-active={mode === "memorize"} onClick={() => setMode("memorize")}><ScrollText size={15} /> Memorization</button>
          </div>
          <p className="caption mt-2">{mode === "qa" ? "Lamby turns it into flashcards, practice questions and episodes." : "Learn it word for word. Nothing is reworded, and it costs no BrainBucks."}</p>
        </div>
      )}
      {!examId && mode === "memorize" ? (
        <ScriptEditor
          examId={scriptIds.examId}
          courseId={cidPick ?? scriptIds.courseId}
          courseTitle={courseName}
          {...(!cidPick && !courseName.trim() ? { blocked: "Pick a class first, or name a new one." } : {})}
          onSaved={async () => { await qc.invalidateQueries({ queryKey: ["courses"] }); await nav({ to: "/exam/$examId/memorize", params: { examId: scriptIds.examId } }); }}
        />
      ) : (<>
      {!examId && (
        <input className="gummy-input mb-4" aria-label="Name" placeholder="Name it, e.g. Unit 3 test" value={title} onChange={(e) => setTitle(e.target.value)} />
      )}
      <div className="grid grid-cols-3 gap-3">
        <button className="upload-tile" onClick={() => fileRef.current?.click()}>
          <Upload /> Files
        </button>
        <button className="upload-tile" onClick={() => camRef.current?.click()}>
          <Camera /> Photo
        </button>
        <button className="upload-tile" onClick={() => setShowPaste(true)}>
          <ClipboardType /> Paste
        </button>
      </div>
      <p className="caption mt-2 text-center">PDFs, photos of pages, Word (.docx) or text files. Up to 25 MB each.</p>
      <input ref={fileRef} type="file" hidden multiple accept=".pdf,image/*,.docx,.txt,.md,text/plain" onChange={(e) => addFiles(e.target.files)} />
      <input ref={camRef} type="file" hidden accept="image/*" capture="environment" onChange={(e) => addFiles(e.target.files)} />

      {showPaste && (
        <div className="gummy-card mt-4 space-y-3 animate-pop">
          <textarea className="gummy-input min-h-40" placeholder="Paste notes, a chapter, a study guide…" value={paste} onChange={(e) => setPaste(e.target.value)} />
          <button
            className="gummy-btn w-full"
            data-variant="ghost"
            onClick={() => {
              if (!paste.trim()) return;
              setItems((x) => [...x, { id: crypto.randomUUID(), text: paste, name: `Pasted notes ${x.length + 1}`, kind: "text" }]);
              setPaste("");
              setShowPaste(false);
            }}
          >
            Add pasted text
          </button>
        </div>
      )}

      <ul className="mt-4 space-y-2">
        {items.map((it) => {
          const I = Icon[it.kind];
          return (
            <li key={it.id} className="exam-row animate-pop">
              <I size={18} className="text-primary" />
              <span className="min-w-0 flex-1 truncate font-bold">{it.name}</span>
              <button onClick={() => setItems((x) => x.filter((y) => y.id !== it.id))} aria-label="Remove">
                <X size={18} />
              </button>
            </li>
          );
        })}
      </ul>
      <button className="gummy-btn mt-6 w-full" data-variant="primary" onClick={submit} disabled={!items.length}>
        Build my study set
      </button>
      </>)}
    </Page>
  );
}
