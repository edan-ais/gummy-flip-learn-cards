import { queryOptions, useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ScrollText, ChevronDown, Mic, Square, Trash2, FileText, Loader2, ExternalLink, Upload, Camera, Keyboard } from "lucide-react";
import { toast } from "sonner";
import { actionError, useSpendGuard } from "@/lib/gems-client";

import { supabase } from "@/integrations/supabase/client";
import { type Material } from "@/lib/exam-data";
import { processExam, quoteStudyBuild, transcribeNote } from "@/lib/study.functions";
import { hashFile, prepareFile, prepareReading, saveReadingCopy } from "@/lib/prepare-upload";
import { ReadAloud } from "@/lib/read-aloud";
import { DeleteDialog } from "@/components/study/DeleteDialog";

const notesQuery = (examId: string) =>
  queryOptions({
    queryKey: ["notes", examId],
    queryFn: async () => {
      const { data } = await supabase.from("personal_notes").select("*").eq("exam_id", examId).order("created_at", { ascending: false });
      return data ?? [];
    },
  });

/** Uploaded materials + personal notes, shown on the exam home page. */
export function NotesPanel({ examId, courseId, materials }: { examId: string; courseId?: string; materials: Material[] }) {
  const [tab, setTab] = useState<"uploaded" | "mine">("uploaded");
  return (
    <section className="mt-6">
      <div className="seg mb-4 mt-3">
        <button data-active={tab === "uploaded"} onClick={() => setTab("uploaded")}>
          Uploaded
        </button>
        <button data-active={tab === "mine"} onClick={() => setTab("mine")}>
          My notes
        </button>
      </div>
      {tab === "uploaded" ? (
        <div className="space-y-3">
          <AddMaterials examId={examId} courseId={courseId} />
          {materials.length === 0 && <p className="text-sm text-muted-foreground">Nothing uploaded yet.</p>}
          {materials.map((m, i) => (
            <MaterialView key={m.id} m={m} open={i === 0} />
          ))}
        </div>
      ) : (
        <MyNotes examId={examId} />
      )}
    </section>
  );
}

/** Upload, photograph or type more material; appends to the study set. */
function AddMaterials({ examId, courseId }: { examId: string; courseId?: string | undefined }) {
  const qc = useQueryClient();
  const processFn = useServerFn(processExam);
  const quoteFn = useServerFn(quoteStudyBuild);
  const { mutateAsync: process } = useMutation({ mutationFn: processFn });
  const { mutateAsync: quote } = useMutation({ mutationFn: quoteFn });
  const { confirmSpend, dialog } = useSpendGuard();
  const [busy, setBusy] = useState(false);
  const [showType, setShowType] = useState(false);
  const [typed, setTyped] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);

  const addTyped = async () => {
    const text = typed.trim();
    if (!text) return;
    setBusy(true);
    try {
      const hash = await hashFile(new Blob([text]));
      const { data: same, error } = await supabase.from("materials").select("id").eq("exam_id", examId).eq("file_hash", hash).limit(1);
      if (error) throw error;
      let newId: string | null = null;
      if (!same.length) {
        const name = `Typed notes · ${new Date().toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`;
        const { data: row, error: e2 } = await supabase
          .from("materials")
          .insert({ exam_id: examId, name, mime: "text/plain", storage_path: null, extracted_text: text, file_hash: hash })
          .select("id")
          .single();
        if (e2) throw e2;
        newId = row.id;
      }
      const quoted = await quote({ data: { examId } });
      if (!quoted.initial) { toast("That's already in your study set."); setTyped(""); setShowType(false); return; }
      if (!(await confirmSpend(quoted.initial + (quoted.organizing ?? 0)))) {
        // Nothing was built: take it back out so an edited retry doesn't add it twice.
        if (newId) await supabase.from("materials").delete().eq("id", newId);
        return;
      }
      const r = await process({ data: { examId } });
      if (!r.ok) actionError(r.error, "We couldn't add what you typed.");
      else {
        toast.success("Building your new cards. You can keep studying.");
        setTyped("");
        setShowType(false);
      }
      await qc.invalidateQueries();
    } catch (e) {
      actionError(e, "That didn't go through. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const add = async (files: FileList | null) => {
    const list = Array.from(files ?? []).filter((f) => {
      const ok = f.type === "application/pdf" || f.type.startsWith("image/") || f.name.endsWith(".docx") || f.type.startsWith("text/");
      if (!ok) toast.error(`${f.name}: use PDF, photos, Word (.docx) or text files.`);
      else if (f.size > 25 * 1024 * 1024) toast.error(`${f.name} is over 25 MB.`);
      return ok && f.size <= 25 * 1024 * 1024;
    });
    if (!list.length) return;
    setBusy(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const known = new Set(
        ((await supabase.from("materials").select("file_hash").eq("exam_id", examId).not("file_hash", "is", null)).data ?? []).map(
          (m) => m.file_hash as string,
        ),
      );
      let added = 0;
      for (const raw of list) {
        const { file: f, hash } = await prepareFile(raw);
        if (known.has(hash)) {
          toast(`${f.name} is already uploaded — skipping the copy.`);
          continue;
        }
        const reading = await prepareReading(f, hash);
        const text = reading.text;
        const path = `${u.user!.id}/${examId}/${crypto.randomUUID()}-${f.name.replace(/[^\w.-]/g, "_")}`;
        const { error } = await supabase.storage.from("materials").upload(path, f, { contentType: f.type || undefined });
        if (error) throw error;
        const readPlan = await saveReadingCopy(reading, path);
        const { error: e2 } = await supabase
          .from("materials")
          .insert({ exam_id: examId, name: f.name, mime: f.type || "text/plain", storage_path: path, extracted_text: text, file_hash: hash, ...readPlan });
        if (e2) throw e2;
        known.add(hash);
        added++;

      }
      const quoted = await quote({ data: { examId } });
      if (!quoted.initial) { if (!added) toast("These materials are already in your study set."); return; }
      if (!(await confirmSpend(quoted.initial + (quoted.organizing ?? 0)))) return;
      const r = await process({ data: { examId } });
      if (!r.ok) actionError(r.error, "We couldn't add those pages.");
      else toast.success("Building your new cards. You can keep studying.");
      await qc.invalidateQueries();
    } catch (e) {
      actionError(e, "That upload didn't go through. Try again.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
      if (camRef.current) camRef.current.value = "";
    }
  };

  return (
    <div className="gummy-card p-3">
      {dialog}
      <div className="add-row grid grid-cols-3 gap-2">
        <button className="gummy-btn" data-variant="ghost" onClick={() => fileRef.current?.click()} disabled={busy}>
          <Upload size={18} /> {busy ? "Adding…" : "Upload"}
        </button>
        <button className="gummy-btn" data-variant="ghost" onClick={() => camRef.current?.click()} disabled={busy}>
          <Camera size={18} /> Camera
        </button>
        <button className="gummy-btn" data-variant="ghost" onClick={() => setShowType((v) => !v)} aria-expanded={showType} disabled={busy}>
          <Keyboard size={18} /> Type
        </button>
      </div>
      {showType && (
        <div className="mt-3 space-y-3 animate-pop">
          <textarea className="gummy-input min-h-40 w-full" aria-label="Type what to add" placeholder="Type what you want to study…" value={typed} onChange={(e) => setTyped(e.target.value)} disabled={busy} autoFocus />
          <button className="gummy-btn w-full" data-variant="primary" onClick={addTyped} disabled={busy || !typed.trim()}>
            {busy ? "Adding…" : "Add to my study set"}
          </button>
        </div>
      )}
      {courseId && (
        <Link to="/exams/new" search={{ courseId, kind: "memorize" }} className="gummy-btn mt-3 w-full" data-variant="ghost">
          <ScrollText size={18} /> Add words to memorize
        </Link>
      )}
      <input ref={fileRef} type="file" hidden multiple accept=".pdf,image/*,.docx,.txt,.md,text/plain" onChange={(e) => add(e.target.files)} />
      <input ref={camRef} type="file" hidden accept="image/*" capture="environment" onChange={(e) => add(e.target.files)} />
    </div>
  );
}

function MaterialView({ m, open: initial }: { m: Material; open: boolean }) {
  const [open, setOpen] = useState(initial);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (open && m.storage_path && !url)
      supabase.storage.from("materials").createSignedUrl(m.storage_path, 3600).then(({ data }) => setUrl(data?.signedUrl ?? null));
  }, [open]);
  return (
    <div className="gummy-card overflow-hidden p-0">
      <button className="flex w-full items-center gap-3 p-4 text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        <FileText size={18} className="shrink-0 text-primary" />
        <span className="min-w-0 flex-1 truncate font-bold">{m.name}</span>
        <ChevronDown size={18} className="chev" data-open={open} />
      </button>
      <div className="reveal" data-open={open}>
        <div>
          <div className="px-4 pb-4">
            {url && m.mime.startsWith("image/") && <img src={url} alt={m.name} className="mb-3 w-full rounded-2xl" />}
            {url && (
              <a href={url} target="_blank" rel="noopener noreferrer" className="gummy-chip mb-3">
                <ExternalLink size={14} /> Open original
              </a>
            )}
            <div className="flex justify-end">
              <ReadAloud text={m.extracted_text.slice(0, 2500)} />
            </div>
            <div className="uploaded-text">{m.extracted_text || "No text found in this file."}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function MyNotes({ examId }: { examId: string }) {
  const [deleting, setDeleting] = useState<string | null>(null);
  const { data: notes = [] } = useQuery(notesQuery(examId));
  const qc = useQueryClient();
  const transcribe = useServerFn(transcribeNote);
  const [body, setBody] = useState("");
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const [busy, setBusy] = useState(false);
  const chunks = useRef<Blob[]>([]);
  const source = useRef<"typed" | "voice">("typed");

  const save = async () => {
    if (!body.trim()) return;
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("personal_notes").insert({ user_id: u.user!.id, exam_id: examId, body: body.trim(), source: source.current });
    if (error) return toast.error(error.message);
    setBody("");
    source.current = "typed";
    qc.invalidateQueries({ queryKey: ["notes", examId] });
  };

  const record = async () => {
    if (rec) return rec.stop();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/mp4";
      const r = new MediaRecorder(stream, { mimeType: type });
      chunks.current = [];
      r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      r.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setRec(null);
        const blob = new Blob(chunks.current, { type });
        if (blob.size < 1000) return toast.error("That recording was too short.");
        setBusy(true);
        try {
          const b = new Uint8Array(await blob.arrayBuffer());
          let s = "";
          for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
          const { text } = await transcribe({ data: { audio: btoa(s), mime: type } });
          if (!text.trim()) toast("No words came through. Try again a little closer to the mic.");
          setBody((x) => (x ? x + "\n" : "") + text);
          source.current = "voice";
        } catch (e) {
          actionError(e, "Could not turn that into text.");
        } finally {
          setBusy(false);
        }
      };
      r.start();
      setRec(r);
    } catch {
      toast.error("Microphone access is needed to record a note.");
    }
  };

  return (
    <div>
      {deleting && <DeleteDialog title="Delete this note?" description="This removes your personal note. This can't be undone."
        onClose={() => setDeleting(null)} onConfirm={async () => {
          const { error } = await supabase.from("personal_notes").delete().eq("id", deleting);
          if (error) { toast.error("Couldn't delete your note. Please try again."); return; }
          await qc.invalidateQueries({ queryKey: ["notes", examId] });
          toast.success("Note deleted.");
        }} />}
      <div className="gummy-card space-y-3">
        <textarea className="gummy-input min-h-32" placeholder="Type a note, or tap the mic and say it" value={body} onChange={(e) => setBody(e.target.value)} />
        <div className="grid grid-cols-[auto_1fr] gap-3">
          <button className="gummy-icon lg" data-rec={!!rec} onClick={record} aria-label={rec ? "Stop recording" : "Record a note"} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : rec ? <Square fill="currentColor" size={18} /> : <Mic />}
          </button>
          <button className="gummy-btn" data-variant="primary" onClick={save} disabled={!body.trim()}>
            Save note
          </button>
        </div>
        {rec && <p className="text-sm font-bold text-primary">Listening… tap stop when you're done.</p>}
      </div>
      <ul className="mt-4 space-y-3">
        {notes.map((n) => (
          <li key={n.id} className="gummy-card p-4 animate-rise">
            <div className="flex items-center justify-between">
              <span className="eyebrow">
                {n.source === "voice" ? "Spoken" : "Typed"} · {new Date(n.created_at).toLocaleDateString()}
              </span>
              <div className="flex gap-2">
                <ReadAloud text={n.body} />
                <button
                  className="gummy-icon sm"
                  aria-label="Delete note"
                  onClick={() => setDeleting(n.id)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{n.body}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
