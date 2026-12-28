import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { z } from 'zod';
import { filesCost, GEM_COST, parseSteps } from './gems';
import { ParseSchema, organizeRequests, type BuildInputs } from './study-build';

const Inputs = z.object({
  materials: z.array(z.object({ id: z.string(), name: z.string(), mime: z.string(), extracted_text: z.string(), storage_path: z.string().nullable(), read_path: z.string().nullable().optional(), pdf_pages: z.array(z.string().nullable()).nullable().optional() })),
  notes: z.array(z.object({ id: z.string(), body: z.string() })),
  context: z.array(z.object({ name: z.string(), mime: z.string(), text: z.string() })),
});
type Client = SupabaseClient<Database>;

const isScanType = (mime: string) => mime === 'application/pdf' || mime.startsWith('image/');

/**
 * `ai`: bytes the AI reader still has to read. `billed`: original size of every pending PDF or photo.
 * A PDF or photo pays the reading price whether the device, an earlier read or the AI supplies its words.
 */
async function readingSizes(client: Client, inputs: BuildInputs) {
  const ai: number[] = [];
  const billed: number[] = [];
  const size = async (path: string, name: string) => {
    const { data, error } = await client.storage.from('materials').info(path);
    if (error || !data) throw new Error(`Could not open ${name}.`);
    if (typeof data.size !== "number") throw new Error(`Could not measure ${name}.`);
    return data.size;
  };
  for (const m of inputs.materials) {
    if (!m.storage_path) continue;
    const unread = !m.extracted_text;
    if (!unread && !isScanType(m.mime)) continue;
    const original = await size(m.storage_path, m.name);
    if (unread) ai.push(m.read_path ? await size(m.read_path, m.name) : original);
    if (unread || isScanType(m.mime)) billed.push(original);
  }
  return { ai, billed };
}

export async function quoteBuild(client: Client, examId: string) {
  const { data, error } = await client.rpc('study_build_inputs', { _exam: examId });
  if (error) throw new Error(error.message);
  const inputs = Inputs.parse(data);
  if (!inputs.materials.length && !inputs.notes.length) return { initial: 0, organizing: 0, unread: false, sizes: [] as number[] };
  const { ai: sizes, billed } = await readingSizes(client, inputs);
  const requests = organizeRequests(inputs);
  return { initial: GEM_COST.parseBase + filesCost(billed), organizing: sizes.length ? null : organizePrice(requests), unread: !!sizes.length, sizes };
}

export const organizePrice = (requests: { content: string }[]) => requests.reduce((n, r) => n + GEM_COST.parsePer30k * parseSteps(r.content.length), 0);

export async function runBuild(client: Client, examId: string) {
  const { data: claim, error: claimError } = await client.rpc('claim_study_build', { _exam: examId });
  if (claimError) return { ok: false as const, error: claimError.message };
  const state = z.object({ busy: z.boolean().optional(), empty: z.boolean().optional(), id: z.string().optional(), inputs: Inputs.optional() }).parse(claim);
  if (state.busy) return { ok: false as const, error: 'Professor Lamby is already adding these materials. No extra BrainBucks were used.' };
  if (state.empty) return { ok: true as const };
  if (!state.id || !state.inputs) throw new Error('Could not start this study set.');
  const buildId = state.id;
  const inputs = state.inputs;
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  try {
    const { aiObject } = await import('./ai/gateway.server');
    const { billed } = await readingSizes(client, inputs);
    const { error: chargeError } = await supabaseAdmin.rpc('charge_study_build', { _build: buildId, _step: 'reading', _cost: GEM_COST.parseBase + filesCost(billed) });
    if (chargeError) throw new Error(chargeError.message);
    // Read one file at a time: never retain every file's bytes in the Worker.
    for (const m of inputs.materials) {
      if (m.extracted_text || !m.storage_path) continue;
      const { readUpload } = await import('./read-upload.server');
      m.extracted_text = await readUpload(client, { name: m.name, mime: m.mime, path: m.read_path ?? m.storage_path, pages: m.pdf_pages });
    }
    const requests = organizeRequests(inputs);
    if (!inputs.materials.some(m => m.extracted_text.trim()) && !inputs.notes.some(n => n.body.trim())) throw new Error('No readable text found in the uploads.');
    const { error: organizeCharge } = await supabaseAdmin.rpc('charge_study_build', { _build: buildId, _step: 'organizing', _cost: organizePrice(requests) });
    if (organizeCharge) throw new Error(organizeCharge.message);
    const sections: z.infer<typeof ParseSchema>['sections'] = [];
    // Wait for all started calls even when one fails, so retries cannot overlap paid work.
    for (let i = 0; i < requests.length; i += 4) {
      const results = await Promise.allSettled(requests.slice(i, i + 4).map(r => aiObject(r.instructions, [{ role: 'user', content: r.content }], ParseSchema)));
      const failure = results.find(r => r.status === 'rejected');
      if (failure?.status === 'rejected') throw failure.reason;
      for (const r of results) if (r.status === 'fulfilled') sections.push(...r.value.sections);
    }
    const texts: Record<string, string> = Object.fromEntries(inputs.materials.map(m => [m.id, m.extracted_text]));
    const { data: added, error: saveError } = await supabaseAdmin.rpc('finish_study_build', { _build: buildId, _sections: sections, _texts: texts });
    if (saveError) throw new Error(saveError.message);
    return { ok: true as const, added: added ?? 0 };
  } catch (e) {
    const message = e instanceof Error ? e.message : 'We could not add those materials.';
    // The failure RPC locks the build and never refunds a committed success, including a lost response.
    const { data: failed, error } = await supabaseAdmin.rpc('fail_study_build', { _build: buildId, _error: message });
    if (!error && failed === false) return { ok: true as const };
    if (error) return { ok: false as const, error: 'We could not confirm this build’s outcome. Do not retry yet; your existing study content is safe.' };
    return { ok: false as const, error: message.includes('NOT_ENOUGH_GEMS') ? 'NOT_ENOUGH_GEMS' : message };
  }
}
