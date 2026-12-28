import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";

/**
 * Onboarding "first study session": four recall questions written from the student's own notes.
 * Runs before sign-up, so it is limited by IP (4 per hour), small inputs, and one file.
 */
const Input = z.object({
  name: z.string().max(200),
  mime: z.string().max(100),
  b64: z.string().max(5_000_000).optional(), // pdf or image, base64
  topic: z.string().max(120).optional(), // subject when no notes
  text: z.string().max(60_000).optional(), // docx or text already read in the browser
});

async function sha(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export const quickSession = createServerFn({ method: "POST" })
  .inputValidator((d) => Input.parse(d))
  .handler(async ({ data }) => {
    const none = { ok: false as const, questions: [] as { q: string; a: string[]; c: number; ok: string }[] };
    try {
      if (!data.b64 && !(data.text && data.text.trim().length > 80) && !data.topic?.trim()) return none;
      const req = getRequest();
      const ip = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const key = `qs:${await sha(ip)}`;
      const since = new Date(Date.now() - 3600_000).toISOString();
      const { count, error } = await supabaseAdmin.from("auth_mail_throttle").select("id", { count: "exact", head: true }).eq("key", key).gte("created_at", since);
      if (error || (count ?? 0) >= 4) return none;
      const ins = await supabaseAdmin.from("auth_mail_throttle").insert({ key });
      if (ins.error) return none;

      const { aiObject } = await import("./ai/gateway.server");
      const schema = z.object({
        questions: z.array(z.object({
          question: z.string(),
          options: z.array(z.string()).min(2).max(3),
          correctIndex: z.number().int().min(0).max(2),
          why: z.string(),
        })).min(3).max(4),
      });
      const part = data.b64
        ? data.mime === "application/pdf"
          ? { type: "file" as const, filename: data.name || "notes.pdf", data: data.b64, mediaType: "application/pdf" }
          : { type: "image" as const, image: new URL(`data:${data.mime};base64,${data.b64}`) }
        : data.text && data.text.trim().length > 80
          ? { type: "text" as const, text: data.text.slice(0, 40_000) }
          : { type: "text" as const, text: `No notes were uploaded. The student is studying: ${data.topic!.trim()}. Write 4 sensible, accurate, beginner-to-intermediate questions on core ideas every student in this subject must know. Each must have one clearly correct answer and plausible wrong options. No trick questions.` };
      const out = await aiObject(
          "You write quick recall questions for a student's first study session, using ONLY facts stated in the student's own material. Write 4 short multiple choice questions (2 or 3 options each, one correct). Keep each question under 110 characters and each option under 60. 'why' is one friendly sentence under 90 characters, in the voice of a kind study buddy, saying why the answer is right. Never invent facts that are not in the material.",
          [{ role: "user", content: [part, ...(data.b64 && data.text ? [{ type: "text" as const, text: `Additional pages read from the same original PDF:\n${data.text}` }] : []), { type: "text", text: "Write the questions." }] }],
          schema,
          data.b64 && data.mime === "application/pdf" ? "quickScan" : "quick",
        );
      const questions = out.questions
        .filter((q) => q.correctIndex < q.options.length)
        .slice(0, 4)
        .map((q) => {
          // Mix the choices so the right answer is not always in the same spot.
          const order = q.options.map((_, i) => i).sort(() => Math.random() - 0.5);
          return { q: q.question, a: order.map((i) => q.options[i]!), c: order.indexOf(q.correctIndex), ok: q.why };
        });
      return questions.length >= 3 ? { ok: true as const, questions } : none;
    } catch {
      return none;
    }
  });
