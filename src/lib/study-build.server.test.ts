import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
const mocks = vi.hoisted(() => ({ admin: vi.fn(), ai: vi.fn(), row: vi.fn() }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: {
  rpc: mocks.admin,
  from: () => ({ select: () => ({ eq: () => ({ single: mocks.row }) }), update: () => ({ eq: async () => ({ error: null }) }) }),
} }));
vi.mock('./ai/gateway.server', () => ({ aiObject: mocks.ai }));
import { quoteBuild, runBuild, startBuild } from './study-build.server';
import { looksGarbled } from './pdf-pages';
const inputs = { materials: [{ id: 'new', name: 'New notes', mime: 'text/plain', extracted_text: 'Water evaporates.', storage_path: null }], notes: [], context: [] };
const fakeClient = (rpc: ReturnType<typeof vi.fn>) => ({ rpc }) as unknown as SupabaseClient<Database>;
beforeEach(() => { mocks.admin.mockReset(); mocks.ai.mockReset(); mocks.row.mockReset(); });
const claimed = (i: unknown = inputs) => mocks.row.mockResolvedValue({ data: { owner_id: 'u', status: 'running', inputs: i }, error: null });
const calls = () => mocks.admin.mock.calls.map(c => c[0]);
describe('incremental build safeguards', () => {
  it('does no paid work when nothing is pending', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { empty: true }, error: null });
    expect(await startBuild(fakeClient(rpc), 'exam')).toEqual({ ok: true });
    expect(mocks.admin).not.toHaveBeenCalled();
  });
  it('shows progress, not an error or a second charge, when a build is already running', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { busy: true }, error: null });
    expect(await startBuild(fakeClient(rpc), 'exam')).toEqual({ ok: true });
    expect(mocks.admin).not.toHaveBeenCalled();
  });
  it('hands a new build to the server and returns without doing the AI work', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { id: 'build', inputs }, error: null });
    mocks.admin.mockResolvedValue({ error: null });
    expect(await startBuild(fakeClient(rpc), 'exam')).toEqual({ ok: true });
    expect(calls()).toEqual(['dispatch_study_build']);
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
    claimed();
    const sections = [{ title: 'Water', summary: 'Water changes state.', cards: [{ q: 'What evaporates?', a: 'Water.' }], questions: [] }];
    mocks.ai.mockResolvedValue({ sections }); mocks.admin.mockResolvedValue({ error: null });
    await runBuild('build');
    expect(mocks.admin).toHaveBeenCalledWith('finish_study_build', { _build: 'build', _sections: sections, _texts: { new: 'Water evaporates.' } });
    expect(calls()).toEqual(['charge_study_build','charge_study_build','finish_study_build']);
  });
  it('refunds a failed save via the locked failure operation, preserving the existing set', async () => {
    claimed();
    mocks.ai.mockResolvedValue({ sections: [{ title: 'Water', summary: '', cards: [], questions: [] }] });
    mocks.admin.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { message: 'Save failed' } }).mockResolvedValueOnce({ data: true, error: null });
    await runBuild('build');
    expect(mocks.admin).toHaveBeenLastCalledWith('fail_study_build', { _build: 'build', _error: 'Save failed' });
  });
  it("refuses to open another student's file", async () => {
    claimed({ materials: [{ id: 'x', name: 'x.pdf', mime: 'application/pdf', extracted_text: '', storage_path: 'someone-else/x.pdf' }], notes: [], context: [] });
    mocks.admin.mockResolvedValue({ error: null });
    await runBuild('build');
    expect(calls()).toEqual(['fail_study_build']);
    expect(mocks.ai).not.toHaveBeenCalled();
  });
  it('does nothing for a build that is no longer running', async () => {
    mocks.row.mockResolvedValue({ data: { owner_id: 'u', status: 'failed', inputs }, error: null });
    await runBuild('build');
    expect(mocks.admin).not.toHaveBeenCalled();
  });
  it('spots scrambled PDF text so the AI rereads it', () => {
    expect(looksGarbled(',1752\u0003\u0003\u0003\u0003\u0003\u0003PDWWHU')).toBe(true);
    expect(looksGarbled('Introduction\n\tNo matter which exam you choose.')).toBe(false);
  });
});

  it('quotes no charge when all files and personal notes are already organized', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { materials: [], notes: [], context: inputs.materials.map(m => ({ name: m.name, mime: m.mime, text: m.extracted_text })) }, error: null });
    expect(await quoteBuild(fakeClient(rpc), 'exam')).toEqual({ initial: 0, organizing: 0, unread: false, sizes: [] });
  });
