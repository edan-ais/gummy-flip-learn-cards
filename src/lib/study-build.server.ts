import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { z } from 'zod';
import { filesCost, GEM_COST, parseSteps } from './gems';
import { ParseSchema, organizeRequests, mergeSections, type BuildInputs } from './study-build';
import { expectedBuildSeconds } from './progress-estimate';
import { looksGarbled } from './pdf-pages';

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

const AI_READ_BYTES_PER_PAGE = 100_000;

/** Scanned or unreadable pages the AI still has to read; a rough page count when the file was never split. */
function pagesToRead(inputs: BuildInputs, sizes: number[]) {
  let at = 0;
  return inputs.materials.reduce((n, m) => {
    if (m.extracted_text || !m.storage_path) return n;
    const bytes = sizes[at++] ?? 0;
    if (m.pdf_pages) return n + (m.pdf_pages.some(looksGarbled) ? m.pdf_pages.length : m.pdf_pages.filter((p) => p === null).length);
    return n + (m.mime === 'application/pdf' ? Math.max(1, Math.round(bytes / AI_READ_BYTES_PER_PAGE)) : 1);
  }, 0);
}

/**
 * Claims the build for this student and hands it to the server. Returns right away:
 * the work carries on whether or not the app stays open.
 */
export async function startBuild(client: Client, examId: string) {
  const { data: claim, error: claimError } = await client.rpc('claim_study_build', { _exam: examId });
  if (claimError) return { ok: false as const, error: claimError.message };
  const state = z.object({ busy: z.boolean().optional(), empty: z.boolean().optional(), id: z.string().optional(), inputs: Inputs.optional() }).parse(claim);
  // Already building: the progress screen is the right place to be, not an error.
  if (state.busy || state.empty) return { ok: true as const };
  if (!state.id || !state.inputs) throw new Error('Could not start this study set.');
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  try {
    const { ai } = await readingSizes(client, state.inputs);
    const chars = state.inputs.materials.reduce((n, m) => n + m.extracted_text.length, 0) + state.inputs.notes.reduce((n, x) => n + x.body.length, 0);
    const { error: saved } = await supabaseAdmin.from('study_builds').update({ expected_seconds: expectedBuildSeconds(pagesToRead(state.inputs, ai), chars) }).eq('id', state.id);
    if (saved) throw new Error(saved.message);
    const { error } = await supabaseAdmin.rpc('dispatch_study_build', { _build: state.id });
    if (error) throw new Error(error.message);
    return { ok: true as const };
  } catch (e) {
    console.error('study build start failed', e);
    await supabaseAdmin.rpc('fail_study_build', { _build: state.id, _error: 'We could not start this study set. Tap Try again.' });
    return { ok: false as const, error: 'We could not start this study set. Tap Try again.' };
  }
}

/** The background work for one claimed build. Runs with server access, so every file path is checked against the owner. */
export async function runBuild(buildId: string) {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data: row, error: rowError } = await supabaseAdmin.from('study_builds').select('owner_id,status,inputs').eq('id', buildId).single();
  if (rowError || !row || row.status !== 'running') return;
  const phase = (p: string, expected?: number) =>
    supabaseAdmin.from('study_builds').update({ phase: p, ...(expected ? { expected_seconds: expected } : {}) }).eq('id', buildId);
  const started = Date.now();
  try {
    const inputs = Inputs.parse(row.inputs);
    for (const m of inputs.materials) {
      for (const path of [m.storage_path, m.read_path]) {
        if (path && (!path.startsWith(`${row.owner_id}/`) || path.includes('..'))) throw new Error('One of these files could not be opened.');
      }
    }
    const { aiObject } = await import('./ai/gateway.server');
    const { billed } = await readingSizes(supabaseAdmin, inputs);
    const { error: chargeError } = await supabaseAdmin.rpc('charge_study_build', { _build: buildId, _step: 'reading', _cost: GEM_COST.parseBase + filesCost(billed) });
    if (chargeError) throw new Error(chargeError.message);
    await phase('reading');
    // Read one file at a time: never retain every file's bytes in the Worker.
    for (const m of inputs.materials) {
      if (m.extracted_text || !m.storage_path) continue;
      const { readUpload } = await import('./read-upload.server');
      // Text the phone pulled from a PDF can come out scrambled (custom fonts): read the whole original instead.
      const scrambled = !!m.pdf_pages?.some(looksGarbled);
      m.extracted_text = await readUpload(supabaseAdmin, { name: m.name, mime: m.mime, path: scrambled ? m.storage_path : (m.read_path ?? m.storage_path), pages: scrambled ? null : m.pdf_pages });
    }
    const requests = organizeRequests(inputs);
    if (!inputs.materials.some(m => m.extracted_text.trim()) && !inputs.notes.some(n => n.body.trim())) throw new Error('No readable text found in the uploads.');
    const { error: organizeCharge } = await supabaseAdmin.rpc('charge_study_build', { _build: buildId, _step: 'organizing', _cost: organizePrice(requests) });
    if (organizeCharge) throw new Error(organizeCharge.message);
    // Now the real amount of text is known, so the time estimate can be corrected.
    const chars = requests.reduce((n, r) => n + r.content.length, 0);
    await phase('writing', Math.round((Date.now() - started) / 1000) + expectedBuildSeconds(0, chars));
    const sections: z.infer<typeof ParseSchema>['sections'] = [];
    // Wait for all started calls even when one fails, so retries cannot overlap paid work.
    for (let i = 0; i < requests.length; i += 4) {
      const results = await Promise.allSettled(requests.slice(i, i + 4).map(r => aiObject(r.instructions, [{ role: 'user', content: r.content }], ParseSchema)));
      const failure = results.find(r => r.status === 'rejected');
      if (failure?.status === 'rejected') throw failure.reason;
      for (const r of results) if (r.status === 'fulfilled') sections.push(...r.value.sections);
    }
    await phase('saving');
    const texts: Record<string, string> = Object.fromEntries(inputs.materials.map(m => [m.id, m.extracted_text]));
    const { data: added, error: saveError } = await supabaseAdmin.rpc('finish_study_build', { _build: buildId, _sections: mergeSections(sections), _texts: texts });
    if (saveError) throw new Error(saveError.message);
    await supabaseAdmin.from('study_builds').update({ finished_at: new Date().toISOString() }).eq('id', buildId);
    if (added) {
      await import('@/lib/push.server')
        .then(({ sendPushToUser }) => sendPushToUser(row.owner_id, 'StudyLamb', `Your notes just became ${added} flashcards. Take a look?`))
        .catch(() => undefined);
    }
  } catch (e) {
    console.error('study build failed', e);
    const message = e instanceof Error ? e.message : 'We could not add those materials.';
    // The failure RPC locks the build and never refunds a committed success, including a lost response.
    await supabaseAdmin.rpc('fail_study_build', { _build: buildId, _error: message.includes('NOT_ENOUGH_GEMS') ? 'NOT_ENOUGH_GEMS' : message });
  }
}
