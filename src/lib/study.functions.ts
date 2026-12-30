import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { GEM_COST, UNITS, choicesCost, extraEpisodeCost, filesCost, parseSteps, transcriptionCost } from "./gems";
import { SCRIPT_MIME } from "./scripts";

type Sb = { rpc: (fn: "spend_gems", args: { _cost: number; _reason: string }) => PromiseLike<{ error: { message: string } | null }> };

/** Charge gems up front; throws NOT_ENOUGH_GEMS when the wallet is short. */
async function charge(supabase: unknown, cost: number, reason: string) {
  if (cost <= 0) return;
  const { error } = await (supabase as Sb).rpc("spend_gems", { _cost: cost, _reason: reason });
  if (error) throw new Error(error.message.includes("NOT_ENOUGH_GEMS") ? "NOT_ENOUGH_GEMS" : error.message);
}

/**
 * Give gems back when an AI action we charged for didn't finish.
 * The RPC result is checked and retried: a failed refund is logged loudly and
 * reported to the caller instead of disappearing silently. `ref` makes retries
 * idempotent (gem_ledger.ref is unique), so a retried refund never double-credits.
 */
async function refund(userId: string, cost: number, reason: string, ref?: string) {
  if (cost <= 0) return true;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  let lastError = "unknown";
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const { error } = await supabaseAdmin.rpc("credit_gems", {
        _user: userId,
        _amount: cost,
        _reason: `Refund: ${reason}`,
        _ref: (ref ?? null) as unknown as string,
      });
      if (!error) return true;
      // A duplicate ref means an earlier attempt actually committed and only the
      // response was lost: the gems are already back, so treat it as done.
      if (/duplicate|gem_ledger_ref_uniq/i.test(error.message)) return true;
      lastError = error.message;
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
    }
    await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
  }
  console.error(`Refund failed after 3 attempts: user=${userId} amount=${cost} reason=${reason} ref=${ref ?? "none"}: ${lastError}`);
  return false;
}

/** Run work for each item with a few in flight at once, keeping result order. */
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  });
  const results = await Promise.allSettled(workers);
  const failure = results.find(r => r.status === "rejected");
  if (failure?.status === "rejected") throw failure.reason;
  return out;
}

export const quoteStudyBuild = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ examId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { quoteBuild } = await import("./study-build.server");
    return quoteBuild(context.supabase, data.examId);
  });

/** Starts the background build and returns right away. Progress lives in study_builds. */
export const processExam = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ examId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { startBuild } = await import("./study-build.server");
    return startBuild(context.supabase, data.examId);
  });

async function signed(paths: string[]) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.storage.from("audio").createSignedUrls(paths, 60 * 60 * 6);
  return (data ?? []).map((d) => d.signedUrl ?? "").filter(Boolean);
}

export const episodeAudio = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { podcastId: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: p } = await supabase.from("podcasts").select("*").eq("id", data.podcastId).single();
    if (!p) throw new Error("Episode not found");
    if (p.audio_urls.length) return { urls: p.audio_urls };
    if (p.storage_paths.length) return { urls: await signed(p.storage_paths) };

    const { data: exam } = await supabase.from("exams").select("owner_id").eq("id", p.exam_id).single();
    if (exam?.owner_id !== context.userId) throw new Error("Episode not ready");
    const { aiText, speech, chunkText } = await import("./ai/gateway.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (p.status === "generating") throw new Error("Professor Lamby is already making this episode. Try again shortly — no extra BrainBucks were used.");
    const { data: claimed, error: claimError } = await supabase.from("podcasts")
      .update({ status: "generating" }).eq("id", p.id).neq("status", "generating")
      .filter("storage_paths", "eq", "{}").filter("audio_urls", "eq", "{}").select("id").maybeSingle();
    if (claimError) throw claimError;
    if (!claimed) {
      const { data: current } = await supabase.from("podcasts").select("audio_urls,storage_paths").eq("id", p.id).single();
      if (current?.audio_urls.length) return { urls: current.audio_urls };
      if (current?.storage_paths.length) return { urls: await signed(current.storage_paths) };
      throw new Error("Professor Lamby is already making this episode. Try again shortly — no extra BrainBucks were used.");
    }
    let charged = false;
    let saved = false;
    let extra = 0;
    try {
      await charge(supabase, GEM_COST.episode, "Abstract episode");
      charged = true;
      if (!p.section_id) throw new Error("This episode needs a chapter first.");
      const { data: cards } = await supabase.from("cards").select("q,a").eq("section_id", p.section_id).order("position");
      const facts = (cards ?? []).map((c) => `Q: ${c.q}\nA: ${c.a}`).join("\n");
      const script = await aiText(
        `Write a short, fun, memorable audio lesson (about 500 words) that a narrator reads aloud. Teach the facts below in a vivid way: a story or scene, analogies, a mnemonic, and 2 quick "pause and recall" questions with the answers given after. Warm, friendly, simple words. Plain text only, no stage directions, no markdown. Use only these facts.`,
        [{ role: "user", content: `Topic: ${p.title}\n${p.detail}\n\n${facts}` }], "script",
      );
      const chunks = chunkText(script);
      extra = extraEpisodeCost(chunks.length);
      if (extra) await charge(supabase, extra, "Abstract episode (longer)");
      const paths = await mapLimit(chunks, 4, async (c, i) => {
        const wav = await speech(c);
        const path = `episodes/${p.exam_id}/${p.id}/${i}.wav`;
        const { error } = await supabaseAdmin.storage.from("audio").upload(path, wav, { contentType: "audio/wav", upsert: true });
        if (error) throw error;
        return path;
      });
      const { error: saveError } = await supabase.from("podcasts").update({ script, storage_paths: paths, status: "ready" }).eq("id", p.id);
      if (saveError) throw saveError;
      saved = true;
      // Push: episode ready. Inert until the APNs sender is configured.
      void import("@/lib/push.server").then(({ sendPushToUser }) =>
        sendPushToUser(context.userId, "StudyLamb", `${p.title ?? "Your episode"} is ready to listen. Good for a walk.`)).catch(() => undefined);
      return { urls: await signed(paths) };
    } catch (e) {
      if (!saved) {
        await supabase.from("podcasts").update({ status: "empty" }).eq("id", p.id);
        if (charged) await refund(context.userId, GEM_COST.episode + extra, "Abstract episode");
      }
      throw e;
    }
  });

async function sha(text: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Read text aloud. Audio is cached so repeat listens are free. */
export const speak = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { text: string; quoteOnly?: boolean }) => ({ text: String(d.text), quoteOnly: !!d.quoteOnly }))
  .handler(async ({ data, context }) => {
    const { speech, chunkText } = await import("./ai/gateway.server");
    const { voiceKey } = await import("./chunk-text");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const chunks = chunkText(data.text, 1200);
    const missing = new Set<string>();
    const paths = await mapLimit(chunks, 6, async (c) => {
      const name = `${await sha(voiceKey(c))}.wav`;
      const path = `tts/${name}`;
      const { data: hits, error } = await supabaseAdmin.storage.from("audio").list("tts", { search: name, limit: 1 });
      if (error) throw error;
      if (!hits?.some((hit) => hit.name === name)) missing.add(path);
      return path;
    });
    // Only new clips cost gems; anything already voiced is free to replay.
    const cost = missing.size * GEM_COST.speechClip;
    if (data.quoteOnly) return { urls: [] as string[], texts: chunks, cost };
    await charge(context.supabase, cost, "Read aloud");
    try {
      await mapLimit(chunks, 4, async (c, i) => {
        const path = paths[i];
        if (!missing.has(path)) return;
        const wav = await speech(c);
        const { error } = await supabaseAdmin.storage.from("audio").upload(path, wav, { contentType: "audio/wav", upsert: true });
        if (error) throw error;
      });
      return { urls: await signed(paths), texts: chunks, cost };
    } catch (e) {
      await refund(context.userId, cost, "Read aloud");
      throw e;
    }
  });

const SyllabusSchema = z.object({
  classes: z.array(
    z.object({
      title: z.string(),
      exams: z.array(z.object({ title: z.string(), date: z.string().nullable() })),
    }),
  ),
});

/** Read a syllabus and create the classes and major exams it lists. */
export const processSyllabus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ name: z.string(), mime: z.string(), text: z.string().optional(), path: z.string().optional(), pages: z.array(z.string().nullable()).nullable().optional(), fileBytes: z.number().int().nonnegative().optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { aiText, aiObject, toBase64 } = await import("./ai/gateway.server");
    const needsRead = !data.text && !!data.path;
    let blob: Blob | null = null;
    if (needsRead && data.path) {
      const r = await supabase.storage.from("materials").download(data.path);
      if (r.error || !r.data) throw new Error("Could not open that file.");
      blob = r.data;
    }
    // A PDF or photo pays the reading price even when its words were read on the device (at least one step).
    const scanType = data.mime === "application/pdf" || data.mime.startsWith("image/");
    const billedBytes = scanType ? Math.max(1, blob?.size ?? 0, data.fileBytes ?? 0) : (blob?.size ?? 0);
    const cost = GEM_COST.parseBase + GEM_COST.parsePer30k * Math.max(0, parseSteps((data.text ?? "").length) - 1) + (billedBytes ? filesCost([billedBytes]) : 0);
    await charge(supabase, cost, "Read syllabus");
    try {
      let text = data.text ?? "";
      if (blob && data.path) {
        const { readUpload } = await import('./read-upload.server');
        text = await readUpload(supabase, { name: data.name, mime: data.mime, path: data.path, pages: data.pages });
      }
      if (!text.trim()) throw new Error("No readable text found in that syllabus.");
      const parsed = await aiObject(
        `Read this school syllabus and list the class and its major exams (tests, quizzes, midterms, finals — not homework or readings). Return one class per syllabus. Exam titles short and clear, dates as YYYY-MM-DD when stated, else null.`,
        [{ role: "user", content: text }],
        SyllabusSchema,
        "syllabus",
      );
      const created: { courseId: string; exams: number }[] = [];
      for (const c of parsed.classes.slice(0, 8)) {
        const { data: course, error } = await supabase
          .from("courses")
          .insert({ title: c.title.slice(0, 80), owner_id: context.userId, color: "sky" })
          .select("id")
          .single();
        if (error || !course) throw error ?? new Error("save failed");
        let n = 0;
        for (const e of (c.exams ?? []).slice(0, 20)) {
          const { error: e2 } = await supabase.from("exams").insert({
            course_id: course.id,
            owner_id: context.userId,
            title: e.title.slice(0, 120),
            status: "ready",
            exam_date: e.date && /^\d{4}-\d{2}-\d{2}$/.test(e.date) ? e.date : null,
          });
          if (!e2) n++;
        }
        created.push({ courseId: course.id, exams: n });
      }
      if (!created.length) throw new Error("No classes found in that syllabus.");
      return { ok: true as const, created };
    } catch (e) {
      await refund(context.userId, cost, "Read syllabus");
      throw e;
    }
  });

/** Combine every exam from the chosen classes into one final-review exam. Free — no AI needed. */
export const buildFinalReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { courseIds: string[] }) => d)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    if (!data.courseIds.length) throw new Error("Pick at least one class.");
    const { data: courses } = await supabase.from("courses").select("id,title,owner_id").in("id", data.courseIds);
    const owned = (courses ?? []).filter((c) => c.owner_id === context.userId);
    if (!owned.length) throw new Error("Classes not found");
    const { data: exams } = await supabase.from("exams").select("id").in("course_id", owned.map((c) => c.id));
    const examIds = (exams ?? []).map((e) => e.id);
    const { data: course, error } = await supabase
      .from("courses")
      .insert({ title: "Final review", owner_id: context.userId, color: "grape" })
      .select("id")
      .single();
    if (error || !course) throw error ?? new Error("save failed");
    const { data: exam, error: e2 } = await supabase
      .from("exams")
      .insert({ course_id: course.id, owner_id: context.userId, title: `Final · ${owned.map((c) => c.title).join(" + ")}`.slice(0, 120), status: "ready" })
      .select("id")
      .single();
    if (e2 || !exam) throw e2 ?? new Error("save failed");
    if (examIds.length) {
      const { data: cards } = await supabase.from("cards").select("q,a,position").in("exam_id", examIds).order("position");
      const { data: questions } = await supabase.from("questions").select("q,a,position").in("exam_id", examIds).order("position");
      if (cards?.length)
        await supabase.from("cards").insert(cards.map((c, i) => ({ exam_id: exam.id, section_id: null, position: i, q: c.q, a: c.a })));
      if (questions?.length)
        await supabase.from("questions").insert(questions.map((q, i) => ({ exam_id: exam.id, section_id: null, position: i, q: q.q, a: q.a })));
    }
    return { examId: exam.id };
  });

export const transcribeNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { audio: string; mime: string }) => {
    return d;
  })
  .handler(async ({ data, context }) => {
    const { transcribe, fromBase64 } = await import("./ai/gateway.server");
    await charge(context.supabase, transcriptionCost(data.audio.length), "Spoken note");
    const text = await transcribe(fromBase64(data.audio), data.mime.split(";")[0] || "audio/webm");
    return { text };
  });

const ChoicesSchema = z.object({ items: z.array(z.object({ n: z.number(), wrong: z.array(z.string()) })) });
const CHOICES_PROMPT = `You write the wrong answer choices for a student's multiple-choice practice test.
For each numbered question you get the question and its correct answer. Write exactly 3 wrong answers for each.
Rules:
- Each wrong answer must be clearly incorrect to someone who knows the material, but tempting to someone who only half knows it: use nearby facts, common mix-ups, swapped terms, close numbers or dates.
- Match the correct answer's length, wording style, level of detail and format, so the correct one never stands out.
- Stay on the question's topic. Never write a paraphrase of the correct answer or an answer that is partly correct.
- Never use "all of the above", "none of the above", jokes or silly options.
- Use the same language as the question, in words a school student understands.
Return one item per question with its number n.`;

/** Wrong answer choices for multiple-choice Practice: written once per question, saved, then reused for free. */
export const practiceChoicesFor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ examId: z.string().uuid(), ids: z.array(z.string().uuid()).min(1).max(500) }).parse(d))
  .handler(async ({ data, context }) => {
    const { aiObject } = await import("./ai/gateway.server");
    const { cleanWrongAnswers } = await import("./practice");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Read as the student, so only questions they may see are ever written for.
    const { data: rows, error } = await context.supabase.from("questions").select("id,q,a,wrong_answers").eq("exam_id", data.examId).in("id", data.ids);
    if (error) throw new Error(error.message);
    const saved: Record<string, string[]> = {};
    const missing = (rows ?? []).filter((r) => {
      if (r.wrong_answers?.length) saved[r.id] = r.wrong_answers;
      return !r.wrong_answers?.length;
    });
    if (!missing.length) return { choices: saved, cost: 0 };
    const batches: (typeof missing)[] = [];
    for (let i = 0; i < missing.length; i += UNITS.choiceQuestions) batches.push(missing.slice(i, i + UNITS.choiceQuestions));
    const cost = choicesCost(missing.length);
    await charge(context.supabase, cost, "Practice answer choices");
    const done = await mapLimit(batches, 4, async (batch) => {
      try {
        const out = await aiObject(CHOICES_PROMPT, [{ role: "user", content: batch.map((r, i) => `${i + 1}. Question: ${r.q}\nCorrect answer: ${r.a}`).join("\n\n") }], ChoicesSchema, "choices");
        let kept = 0;
        for (const item of out.items) {
          const row = batch[item.n - 1];
          if (!row) continue;
          const wrong = cleanWrongAnswers(row.a, item.wrong);
          if (wrong.length < 3) continue;
          const { error: saveError } = await supabaseAdmin.from("questions").update({ wrong_answers: wrong }).eq("id", row.id);
          if (saveError) throw new Error(saveError.message);
          saved[row.id] = wrong;
          kept++;
        }
        return kept > 0;
      } catch (e) {
        console.error("Practice answer choices failed", e instanceof Error ? e.message : e);
        return false;
      }
    });
    // Work that didn't finish is never billed: give back each step that produced nothing.
    const failed = done.filter((ok) => !ok).length;
    const back = Math.min(cost, failed * GEM_COST.practiceChoices);
    if (back) await refund(context.userId, back, "Practice answer choices");
    return { choices: saved, cost: cost - back };
  });
