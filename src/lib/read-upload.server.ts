import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { z } from 'zod';
import { combinePdfPages } from './pdf-pages';

export async function readUpload(client: SupabaseClient<Database>, file: { name: string; mime: string; path: string; pages?: (string | null)[] | null }) {
  const { aiText, aiObject, toBase64 } = await import('./ai/gateway.server');
  const { data: blob, error } = await client.storage.from('materials').download(file.path);
  if (error || !blob) throw new Error(`Could not open ${file.name}.`);
  const b64 = toBase64(new Uint8Array(await blob.arrayBuffer()));
  const part = file.mime === 'application/pdf'
    ? { type: 'file' as const, filename: file.name, data: b64, mediaType: 'application/pdf' }
    : { type: 'image' as const, image: new URL(`data:${file.mime};base64,${b64}`) };
  const instruction = 'Transcribe this study material exactly as written, keeping headings, lists and paragraph breaks. For handwriting, transcribe faithfully. Do not summarize or add anything.';
  if (file.pages) {
    const schema = z.object({ pages: z.array(z.string()) });
    const result = await aiObject(instruction + ' Return one text entry for EACH PDF page, in order, including an empty string for blank pages. This PDF contains only the pages that need reading.', [{ role: 'user', content: [part, { type: 'text', text: 'Transcribe each page separately.' }] }], schema, 'transcribe');
    return combinePdfPages(file.pages, result.pages);
  }
  return aiText(instruction + ' Output plain text only.', [{ role: 'user', content: [part, { type: 'text', text: 'Transcribe this.' }] }], 'transcribe');
}
