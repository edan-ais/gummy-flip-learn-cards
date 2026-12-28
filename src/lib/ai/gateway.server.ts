import { GatewayError, streamResponse } from "@lovable.dev/ai-gateway";
import { zodSchema } from "ai";
import type { z } from "zod";

const BASE = "https://ai.gateway.lovable.dev/v1";
const TTS_MODEL = "google/gemini-3.1-flash-tts-preview";
const STT_MODEL = "openai/gpt-transcribe";

/**
 * One setting per kind of text work, so a job can move to another model without touching the rest.
 * Paid jobs stay on the model they were tuned on until a side-by-side comparison is approved.
 */
export const TEXT_TASKS = {
  transcribe: "openai/gpt-6-astra", // copy a scan, photo or handwriting word for word
  organize: "openai/gpt-6-astra", // sections, flashcards and practice questions
  script: "openai/gpt-6-astra", // podcast episode script
  syllabus: "openai/gpt-6-astra", // classes and exam dates from a syllabus
  quickScan: "openai/gpt-6-astra", // free first quiz from a scanned PDF
  quick: "openai/gpt-6-luna", // free first quiz from text or a photo
} as const;
export type TextTask = keyof typeof TEXT_TASKS;

export type AiPart =
  | { type: "text"; text: string }
  | { type: "file"; filename: string; data: string; mediaType: string }
  | { type: "image"; image: URL };
export type AiMessage = { role: "user"; content: string | AiPart[] };

function key() {
  const k = process.env.LOVABLE_API_KEY;
  if (!k) throw new Error("AI is not configured.");
  return k;
}

export class AiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

function friendly(status: number, fallback: string) {
  if (status === 402) return "Out of AI credits. Add credits in Settings → Plans & credits, then try again.";
  if (status === 429) return "The AI is busy right now. Wait a minute and try again.";
  if (status === 403) return "AI access is blocked for this workspace.";
  return fallback;
}

function wrap(e: unknown): never {
  if (e instanceof AiError) throw e;
  const status = e instanceof GatewayError ? (e.httpStatus ?? 500) : 500;
  console.error("AI error", e);
  throw new AiError(friendly(status, "The AI could not finish this. Try again."), status);
}

type InPart =
  | { type: "input_text"; text: string }
  | { type: "input_file"; filename: string; file_data: string }
  | { type: "input_image"; image_url: string; detail: "auto" };

function toPart(p: AiPart): InPart {
  if (p.type === "text") return { type: "input_text", text: p.text };
  if (p.type === "file") return { type: "input_file", filename: p.filename, file_data: `data:${p.mediaType};base64,${p.data}` };
  return { type: "input_image", image_url: p.image.href, detail: "auto" };
}

const toInput = (messages: AiMessage[]): { role: "user"; content: InPart[] }[] =>
  messages.map((m) => ({
    role: m.role,
    content: typeof m.content === "string" ? [{ type: "input_text", text: m.content }] : m.content.map(toPart),
  }));

/**
 * The request fields shared by every text job. Prompts here are never repeated, so nothing is
 * saved for reuse: saving is billed at a higher rate than plain reading and was never read back.
 */
export function textRequest(instructions: string, messages: AiMessage[], schema?: z.ZodType<unknown>) {
  return {
    instructions,
    input: toInput(messages),
    prompt_cache_options: { mode: "explicit" as const },
    ...(schema
      ? { text: { format: { type: "json_schema" as const, name: "response", strict: true, schema: zodSchema(schema).jsonSchema as Record<string, unknown> } } }
      : {}),
  };
}

type TextEvent = { type: string; delta?: unknown; response?: { incomplete_details?: { reason?: string } | null } };

async function run(task: TextTask, instructions: string, messages: AiMessage[], schema?: z.ZodType<unknown>) {
  const body = textRequest(instructions, messages, schema);
  // Each model keeps its own literal name so its request fields are checked against that model.
  const stream: AsyncIterable<TextEvent> =
    TEXT_TASKS[task] === "openai/gpt-6-luna"
      ? await streamResponse({ ...body, model: "openai/gpt-6-luna", reasoning: { effort: "none" } })
      : await streamResponse({ ...body, model: "openai/gpt-6-astra", reasoning: { effort: "low" } });
  let text = "";
  let done = false;
  for await (const ev of stream) {
    if (ev.type === "response.output_text.delta" && typeof ev.delta === "string") text += ev.delta;
    else if (ev.type === "response.completed") done = true;
    else if (ev.type === "response.incomplete")
      throw new AiError(
        ev.response?.incomplete_details?.reason === "content_filter" ? "The AI could not read this material." : "The AI stopped before it finished. Try again.",
        422,
      );
  }
  if (!done) throw new AiError("The AI stopped before it finished. Try again.", 502);
  return text;
}

export async function aiText(instructions: string, messages: AiMessage[], task: TextTask = "organize") {
  try {
    const text = await run(task, instructions, messages);
    if (!text.trim()) throw new AiError("The AI returned nothing for this file.", 422);
    return text;
  } catch (e) {
    wrap(e);
  }
}

export async function aiObject<T>(instructions: string, messages: AiMessage[], schema: z.ZodType<T>, task: TextTask = "organize") {
  try {
    return schema.parse(JSON.parse(await run(task, instructions, messages, schema)));
  } catch (e) {
    wrap(e);
  }
}
/** Returns a complete WAV file for the text. */
export async function speech(text: string) {
  const res = await fetch(`${BASE}/audio/speech`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key()}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: TTS_MODEL,
      contents: [{ role: "user", parts: [{ text }] }],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } } },
      },
      stream_format: "audio",
    }),
    signal: AbortSignal.timeout(80_000),
  });
  if (!res.ok) {
    console.error("TTS", res.status, await res.text());
    throw new AiError(friendly(res.status, "Could not create audio. Try again."), res.status);
  }
  return new Uint8Array(await res.arrayBuffer());
}

export async function transcribe(bytes: Uint8Array, mime: string) {
  const fd = new FormData();
  const ext = mime.includes("mp4") ? "m4a" : mime.includes("wav") ? "wav" : "webm";
  fd.append("file", new Blob([bytes as Uint8Array<ArrayBuffer>], { type: mime }), `note.${ext}`);
  fd.append("model", STT_MODEL);
  const res = await fetch(`${BASE}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key()}` },
    body: fd,
  });
  if (!res.ok) {
    console.error("STT", res.status, await res.text());
    throw new AiError(friendly(res.status, "Could not understand the recording. Try again."), res.status);
  }
  const j = (await res.json()) as { text?: string };
  return j.text ?? "";
}

export function toBase64(bytes: Uint8Array) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function fromBase64(b64: string) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export { chunkText } from "../chunk-text";
