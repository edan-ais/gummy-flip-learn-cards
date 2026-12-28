import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
const mocks = vi.hoisted(() => ({ admin: vi.fn(), ai: vi.fn() }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { rpc: mocks.admin } }));
vi.mock('./ai/gateway.server', () => ({ aiObject: mocks.ai }));
import { quoteBuild, runBuild } from './study-build.server';
const inputs = { materials: [{ id: 'new', name: 'New notes', mime: 'text/plain', extracted_text: 'Water evaporates.', storage_path: null }], notes: [], context: [] };
const fakeClient = (rpc: ReturnType<typeof vi.fn>) => ({ rpc }) as unknown as SupabaseClient<Database>;
beforeEach(() => { mocks.admin.mockReset(); mocks.ai.mockReset(); });
describe('incremental build safeguards', () => {
  it('does no paid work when nothing is pending', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { empty: true }, error: null });
    expect(await runBuild(fakeClient(rpc), 'exam')).toEqual({ ok: true });
    expect(mocks.ai).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledTimes(1);
  });
  it('does not charge or generate when another build holds the claim', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { busy: true }, error: null });
    expect((await runBuild(fakeClient(rpc), 'exam')).ok).toBe(false);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(mocks.ai).not.toHaveBeenCalled();
  });
  it('quotes all pending text, not just the latest upload, without an AI-read charge', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: inputs, error: null });
    expect(await quoteBuild(fakeClient(rpc), 'exam')).toMatchObject({ initial: 2, organizing: 4, unread: false });
  });
  it('charges the reading price for a PDF the device read, without marking it as an AI read', async () => {
    const pdf = { materials: [{ id: 'p', name: 'Chapter.pdf', mime: 'application/pdf', extracted_text: 'Water evaporates.', storage_path: 'u/chapter.pdf' }], notes: [], context: [] };
    const rpc = vi.fn().mockResolvedValue({ data: pdf, error: null });
    const client = { rpc, storage: { from: () => ({ info: async () => ({ data: { size: 12 * 1024 * 1024 }, error: null }) }) } } as unknown as SupabaseClient<Database>;
    expect(await quoteBuild(client, 'exam')).toEqual({ initial: 2 + 2 * 3, organizing: 4, unread: false, sizes: [] });
  });
  it('saves new content with one atomic append and never deletes old content', async () => {
    const rpc = vi.fn().mockResolvedValueOnce({ data: { id: 'build', inputs }, error: null }).mockResolvedValue({ error: null });
    const sections = [{ title: 'Water', summary: 'Water changes state.', cards: [{ q: 'What evaporates?', a: 'Water.' }], questions: [] }];
    mocks.ai.mockResolvedValue({ sections }); mocks.admin.mockResolvedValue({ error: null });
    expect(await runBuild(fakeClient(rpc), 'exam')).toEqual({ ok: true, added: 0 });
    expect(mocks.admin).toHaveBeenCalledWith('finish_study_build', { _build: 'build', _sections: sections, _texts: { new: 'Water evaporates.' } });
    expect(rpc.mock.calls.map(c => c[0])).toEqual(['claim_study_build']);
    expect(mocks.admin.mock.calls.map(c => c[0])).toEqual(['charge_study_build','charge_study_build','finish_study_build']);
  });
  it('refunds a failed save via the locked failure operation, preserving the existing set', async () => {
    const rpc = vi.fn().mockResolvedValueOnce({ data: { id: 'build', inputs }, error: null }).mockResolvedValue({ error: null });
    mocks.ai.mockResolvedValue({ sections: [{ title: 'Water', summary: '', cards: [], questions: [] }] });
    mocks.admin.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { message: 'Save failed' } }).mockResolvedValueOnce({ data: true, error: null });
    expect(await runBuild(fakeClient(rpc), 'exam')).toEqual({ ok: false, error: 'Save failed' });
    expect(mocks.admin).toHaveBeenLastCalledWith('fail_study_build', { _build: 'build', _error: 'Save failed' });
  });
  it('does not refund or duplicate a success whose response was lost', async () => {
    const rpc = vi.fn().mockResolvedValueOnce({ data: { id: 'build', inputs }, error: null }).mockResolvedValue({ error: null });
    mocks.ai.mockResolvedValue({ sections: [] });
    mocks.admin.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { message: 'Lost response' } }).mockResolvedValueOnce({ data: false, error: null });
    expect(await runBuild(fakeClient(rpc), 'exam')).toEqual({ ok: true });
  });
});

  it('quotes no charge when all files and personal notes are already organized', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { materials: [], notes: [], context: inputs.materials.map(m => ({ name: m.name, mime: m.mime, text: m.extracted_text })) }, error: null });
    expect(await quoteBuild(fakeClient(rpc), 'exam')).toEqual({ initial: 0, organizing: 0, unread: false, sizes: [] });
  });
