import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { actionError, useSpendGuard } from "@/lib/gems-client";
import { GEM_COST, filesCost } from "@/lib/gems";
import { FileUp } from "lucide-react";
import { TaskProgress } from "@/components/study/TaskProgress";
import { syllabusSeconds } from "@/lib/progress-estimate";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { processSyllabus } from "@/lib/study.functions";
import { prepareFile, prepareReading } from "@/lib/prepare-upload";
import { Button } from "@/components/ui/button";

/** Upload a syllabus; AI reads it and creates the class with its major exams. */
export function SyllabusUpload({ onDone, compact = false }: { onDone: () => Promise<unknown>; compact?: boolean }) {
  const spend = useSpendGuard();
  const run = useServerFn(processSyllabus);
  const [busy, setBusy] = useState<{ startedAt: number; est: number; cost: number } | null>(null);
  const ref = useRef<HTMLInputElement>(null);

  const handle = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    const ok = f.type === "application/pdf" || f.type.startsWith("image/") || f.name.endsWith(".docx") || f.type.startsWith("text/");
    if (!ok) return toast.error("Use a PDF, photo, Word (.docx) or text file.");
    if (f.size > 25 * 1024 * 1024) return toast.error("That file is over 25 MB.");
    const { file, hash } = await prepareFile(f);
    const reading = await prepareReading(file, hash);
    const scanType = file.type === "application/pdf" || file.type.startsWith("image/");
    const quoted = GEM_COST.parseBase + (scanType || reading.readFile ? filesCost([file.size]) : 0);
    if (!(await spend.confirmSpend(quoted))) return;
    setBusy({ startedAt: Date.now(), est: syllabusSeconds(f.size), cost: quoted });
    try {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("Please sign in to add your syllabus.");
      const text = reading.text;
      let path: string | undefined;
      if (reading.readFile) {
        path = `${u.user.id}/syllabus/${crypto.randomUUID()}-${f.name.replace(/[^\w.-]/g, "_")}`;
        const { error } = await supabase.storage.from("materials").upload(path, reading.readFile, { contentType: reading.readFile.type || undefined });
        if (error) throw error;
      }
      const r = await run({ data: { name: f.name, mime: f.type || "text/plain", text: text || undefined, path, pages: reading.pages, fileBytes: file.size } });
      toast.success(`Added ${r.created.length} class${r.created.length === 1 ? "" : "es"} with ${r.created.reduce((n, c) => n + c.exams, 0)} exams from your syllabus.`);
      await onDone();
    } catch (e) {
      actionError(e, "We couldn't read that syllabus. Try a clearer file.");
    } finally {
      setBusy(null);
      if (ref.current) ref.current.value = "";
    }
  };

  return (
    <>
      {spend.dialog}
      {busy ? (
        <TaskProgress compact label="Reading your syllabus" startedAt={busy.startedAt} estSeconds={busy.est} cost={busy.cost} />
      ) : (
        <Button variant={compact ? "ghost" : "outline"} className={compact ? "h-auto w-full justify-start gap-2 rounded-sm px-2 py-1.5 text-sm font-normal" : "gummy-btn w-full"} onClick={() => ref.current?.click()}>
          <FileUp size={compact ? 16 : 18} /> {compact ? "Upload syllabus" : "Upload a syllabus"}
        </Button>
      )}
      <input ref={ref} type="file" hidden accept=".pdf,image/*,.docx,.txt,.md,text/plain" onChange={(e) => handle(e.target.files)} />
    </>
  );
}
